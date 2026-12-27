/**
 * طبقة التخزين الدائم لقفل الدخول — العقد بين الكود والدوال في الداتابيز.
 *
 * ليه الاختبارات دي مهمة: قفل الدخول على الإنتاج كان مش بيثبت، والسبب إن
 * العدّادات مش مشتركة بين النسخ. العقود اللي هنا هي اللي بتحدد إذا كان
 * الفشل بيخفّف الحماية ولا بيفتحها:
 *
 *   • قراءة صحيحة للردود (hits / reset_at / locked / retry_after_ms).
 *   • أي فشل في الـRPC ⇒ null، والكولر بيرجع لعدّاد الذاكرة (مش «مسموح»).
 *   • DbLoginThrottle بيفضل يقفل بعد عدد المحاولات حتى لو الداتابيز واقعة.
 *
 * مفيش داتابيز هنا: `db.rpc` مزيّف بيرجّع ردود محددة أو خطأ.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

process.env.NODE_ENV = 'test';
process.env.RATE_LIMIT_STORE = 'db';
process.env.DATABASE_URL = 'postgres://test:test@127.0.0.1:5432/icpc_test';
process.env.JWT_SECRET = 'a'.repeat(40);
process.env.JUDGE_SERVICE_TOKEN = 'c'.repeat(32);
process.env.ALLOWED_ORIGINS = 'http://localhost:5199';

const { db } = await import('../src/lib/db.js');
const durable = await import('../src/lib/durableStore.js');
const { DbLoginThrottle, DbEmailThrottle, DbStore, LoginThrottle } = await import('../src/lib/rateLimit.js');

/** يركّب ردًا واحدًا (أو خطأ) على db.rpc ويسجّل الاستدعاءات. */
function stubRpc(responder) {
  const calls = [];
  db.rpc = async (name, args) => {
    calls.push({ name, args });
    const result = typeof responder === 'function' ? responder(name, args, calls.length) : responder;
    if (result instanceof Error) return { data: null, error: { message: result.message } };
    // الدوال اللي بترجّع void: PostgREST بيرجّع [] مش null، و`clear` بيعتمد على الفرق ده.
    if (result === null || result === undefined) return { data: [], error: null };
    return { data: result, error: null };
  };
  return calls;
}

const FAILING = new Error('function public.login_check(text) does not exist');

test('hit: بيقرأ hits وreset_at من صف واحد', async () => {
  const resetAt = '2026-12-27T10:00:00.000Z';
  const calls = stubRpc([{ hits: 3, reset_at: resetAt }]);
  const result = await durable.hit('submissions', 'u:1', 60_000);
  assert.equal(result.hits, 3);
  assert.equal(result.resetAt.toISOString(), resetAt);
  assert.equal(calls[0].name, 'rate_limit_hit');
  assert.deepEqual(calls[0].args, { p_bucket: 'submissions', p_key: 'u:1', p_window_ms: 60_000 });
});

test('hit: فشل الـRPC بيرجّع null (والكولر بيفشل مقفول مش مفتوح)', async () => {
  stubRpc(FAILING);
  assert.equal(await durable.hit('submissions', 'u:1', 60_000), null);
});

test('hit: صف من غير reset_at بياخد نافذة من دلوقتي', async () => {
  stubRpc([{ hits: '2' }]);
  const result = await durable.hit('b', 'k', 30_000);
  assert.equal(result.hits, 2);
  assert.ok(result.resetAt instanceof Date);
  assert.ok(result.resetAt.getTime() > Date.now());
});

test('peek: رقم مباشر أو أول عنصر، وnull على الفشل', async () => {
  stubRpc(5);
  assert.equal(await durable.peek('b', 'k', 1000), 5);

  stubRpc([7]);
  assert.equal(await durable.peek('b', 'k', 1000), 7);

  stubRpc(FAILING);
  assert.equal(await durable.peek('b', 'k', 1000), null);
});

test('clear: true لما ينجح، false لما الـRPC يفشل', async () => {
  stubRpc(null);
  assert.equal(await durable.clear('b', 'k'), true);

  stubRpc(FAILING);
  assert.equal(await durable.clear('b', 'k'), false);
});

test('loginCheck: بيقرأ حالة القفل، وnull على الفشل', async () => {
  const calls = stubRpc([{ locked: true, retry_after_ms: 180000 }]);
  assert.deepEqual(await durable.loginCheck('a@b.c|1.2.3.4'), { locked: true, retryAfterMs: 180000 });
  assert.equal(calls[0].name, 'login_check');
  assert.deepEqual(calls[0].args, { p_key: 'a@b.c|1.2.3.4' });

  stubRpc([{ locked: false, retry_after_ms: 0 }]);
  assert.deepEqual(await durable.loginCheck('k'), { locked: false, retryAfterMs: 0 });

  stubRpc(FAILING);
  assert.equal(await durable.loginCheck('k'), null);
});

test('loginAttempt: بيبعت الإعدادات صح ويقرأ النتيجة', async () => {
  const calls = stubRpc([{ locked: true, retry_after_ms: 90000 }]);
  const result = await durable.loginAttempt('k', { windowMs: 900000, maxAttempts: 5, lockoutMs: 180000 });
  assert.deepEqual(result, { locked: true, retryAfterMs: 90000 });
  assert.equal(calls[0].name, 'login_attempt');
  assert.deepEqual(calls[0].args, { p_key: 'k', p_window_ms: 900000, p_max: 5, p_lockout_ms: 180000 });
});

test('loginReset: true لما ينجح وfalse على الفشل', async () => {
  stubRpc(null);
  assert.equal(await durable.loginReset('k'), true);
  stubRpc(FAILING);
  assert.equal(await durable.loginReset('k'), false);
});

test('DbLoginThrottle: بيفضل يقفل بعد maxAttempts لما الداتابيز واقعة', async () => {
  stubRpc(FAILING);
  const throttle = new DbLoginThrottle({ maxAttempts: 3, windowMs: 60_000, lockoutMs: 60_000 });

  assert.deepEqual(await throttle.check('victim@icpc.test', '10.0.0.1'), { locked: false, retryAfterMs: 0 });

  const first = await throttle.fail('victim@icpc.test', '10.0.0.1');
  const second = await throttle.fail('victim@icpc.test', '10.0.0.1');
  const third = await throttle.fail('victim@icpc.test', '10.0.0.1');
  assert.equal(first.locked, false);
  assert.equal(second.locked, false);
  assert.equal(third.locked, true, 'المحاولة اللي وصلت السقف بتقفل');

  const after = await throttle.check('victim@icpc.test', '10.0.0.1');
  assert.equal(after.locked, true, 'القفل بيثبت بعد كده');

  await throttle.reset('victim@icpc.test', '10.0.0.1');
  assert.deepEqual(await throttle.check('victim@icpc.test', '10.0.0.1'), { locked: false, retryAfterMs: 0 });
});

test('DbLoginThrottle: مفتاح مختلف لكل إيميل/IP، ومحاولات IP تاني مش بتقفل حد', async () => {
  stubRpc(FAILING);
  const throttle = new DbLoginThrottle({ maxAttempts: 2, windowMs: 60_000, lockoutMs: 60_000 });
  await throttle.fail('a@icpc.test', '10.0.0.1');
  await throttle.fail('a@icpc.test', '10.0.0.1');
  assert.equal((await throttle.check('a@icpc.test', '10.0.0.1')).locked, true);
  assert.equal((await throttle.check('a@icpc.test', '10.0.0.2')).locked, false, 'IP تاني مش مقفول');
  assert.equal((await throttle.check('b@icpc.test', '10.0.0.1')).locked, false, 'إيميل تاني مش مقفول');
});

test('DbLoginThrottle: نتيجة الداتابيز بتتاخد زي ما هي (القفل المشترك)', async () => {
  stubRpc((name) => {
    if (name === 'login_check') return [{ locked: true, retry_after_ms: 42000 }];
    return [{ locked: true, retry_after_ms: 180000 }];
  });
  const throttle = new DbLoginThrottle({ maxAttempts: 5 });
  assert.deepEqual(await throttle.check('x@icpc.test', '1.1.1.1'), { locked: true, retryAfterMs: 42000 });
  assert.deepEqual(await throttle.fail('x@icpc.test', '1.1.1.1'), { locked: true, retryAfterMs: 180000 });
});

test('DbEmailThrottle: التأخير بيتحسب من عدّاد الداتابيز، ويرجع للذاكرة لو فشل', async () => {
  stubRpc((name) => (name === 'rate_limit_peek' ? 3 : [{ hits: 3, reset_at: '2026-12-27T10:05:00.000Z' }]));
  const throttle = new DbEmailThrottle({ softLimit: 3, baseDelayMs: 250, maxDelayMs: 5000, windowMs: 900_000 });
  assert.equal((await throttle.check('a@icpc.test')).delayMs, 250);
  assert.equal((await throttle.fail('a@icpc.test')).delayMs, 250);

  stubRpc(FAILING);
  const offline = new DbEmailThrottle({ softLimit: 2, baseDelayMs: 250, maxDelayMs: 5000, windowMs: 900_000 });
  assert.equal((await offline.check('a@icpc.test')).delayMs, 0);
  await offline.fail('a@icpc.test');
  await offline.fail('a@icpc.test');
  assert.ok((await offline.fail('a@icpc.test')).delayMs > 0, 'التأخير شغال من الذاكرة');
});

test('DbStore: نتيجة الداتابيز بتتاخد، والفشل بيرجع لعدّاد الذاكرة', async () => {
  stubRpc([{ hits: 11, reset_at: '2026-12-27T10:10:00.000Z' }]);
  const shared = new DbStore('global');
  shared.init({ windowMs: 60_000 });
  const fromDb = await shared.increment('ip:1.2.3.4');
  assert.equal(fromDb.totalHits, 11);

  stubRpc(FAILING);
  const offline = new DbStore('global');
  offline.init({ windowMs: 60_000 });
  assert.equal((await offline.increment('ip:1.2.3.4')).totalHits, 1);
  assert.equal((await offline.increment('ip:1.2.3.4')).totalHits, 2);
  await offline.resetKey('ip:1.2.3.4');
  assert.equal((await offline.increment('ip:1.2.3.4')).totalHits, 1);
});

test('LoginThrottle (الذاكرة) مشترك في نفس القواعد: نفس السقف ونفس التصفير', async () => {
  const throttle = new LoginThrottle({ maxAttempts: 2, windowMs: 60_000, lockoutMs: 60_000 });
  assert.equal((await throttle.fail('a@b.c', '1.1.1.1')).locked, false);
  assert.equal((await throttle.fail('a@b.c', '1.1.1.1')).locked, true);
  throttle.reset('a@b.c', '1.1.1.1');
  assert.equal((await throttle.check('a@b.c', '1.1.1.1')).locked, false);
});
