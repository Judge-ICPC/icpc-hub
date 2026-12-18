/**
 * قفل الدخول — الحماية من التخمين من غير تعطيل صاحب الحساب.
 *
 * اللي بيتم اختباره:
 *   • 5 محاولات غلط من نفس الـIP بتقفل الزوج (إيميل + IP) وبترجع 429.
 *   • القفل شغال والباسورد الصح بيعدي (ده الإصلاح: قبل كده كان 429 للصح كمان).
 *   • قفل إيميل من IP مايقفلش نفس الإيميل من IP تاني.
 *   • مدة القفل الافتراضية 3 دقايق مش 15.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

// إعدادات وهمية قبل استيراد الـ app (config.js بيقرأ البيئة وقت الاستيراد)
process.env.NODE_ENV = 'test';
process.env.RATE_LIMIT_STORE = 'memory';
process.env.DATABASE_URL = 'postgres://test:test@127.0.0.1:5432/icpc_test';
process.env.JWT_SECRET = 'a'.repeat(40);
process.env.JUDGE_SERVICE_TOKEN = 'c'.repeat(32);
process.env.ALLOWED_ORIGINS = 'http://localhost:5199';
// خلف proxy واحد: عشان نقدر نمثّل IPs مختلفة بالـ x-forwarded-for
process.env.TRUST_PROXY = '1';
process.env.LOGIN_MAX_ATTEMPTS = '5';
process.env.LOGIN_LOCKOUT_MS = '180000';
process.env.LOGIN_LOCKED_VERIFY_DELAY_MS = '5';
process.env.LOGIN_EMAIL_MAX_DELAY_MS = '0';

const { createApp } = await import('../src/app.js');
const { config } = await import('../src/config.js');
const { LoginThrottle } = await import('../src/lib/rateLimit.js');
const { preCheckDelayMs, failureStatus, LOCKED_MESSAGE } = await import('../src/lib/loginPolicy.js');

const RIGHT = 'correct-horse-1';
const fakeVerify = async (email, password) =>
  password === RIGHT
    ? { ok: true, user: { id: 'u-1', email, role: 'student', email_confirmed_at: '2026-01-01T00:00:00.000Z' } }
    : { ok: false, user: null };
const fakeIssueSession = async (user) => ({
  access_token: `tok-${user.id}`,
  refresh_token: 'ref',
  expires_at: 0,
});

async function withServer(fn) {
  const app = createApp({ verifyCredentials: fakeVerify, issueSession: fakeIssueSession });
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  const { port } = server.address();
  try {
    return await fn(`http://127.0.0.1:${port}`);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

async function login(base, ip, email, password) {
  const res = await fetch(`${base}/api/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-forwarded-for': ip },
    body: JSON.stringify({ email, password }),
  });
  let body = null;
  try {
    body = await res.json();
  } catch {
    body = null;
  }
  return { status: res.status, body };
}

test('5 محاولات غلط من نفس الـIP بتقفل الزوج (إيميل+IP) بـ 429', async () => {
  const email = 'lock.me@icpc.test';
  const ip = '203.0.113.10';
  await withServer(async (base) => {
    // أول 4 محاولات 401 عادي، والخامسة بتقفل الزوج فبترجع 429 هي كمان.
    for (let i = 0; i < 4; i += 1) {
      const r = await login(base, ip, email, `wrong-${i}`);
      assert.equal(r.status, 401, `المحاولة ${i + 1} المفروض 401`);
    }
    const locked = await login(base, ip, email, 'wrong-5');
    assert.equal(locked.status, 429);
    assert.equal(locked.body.error.code, 'too_many_requests');
    assert.ok(locked.body.error.details.retry_after_ms > 0);
    assert.equal(locked.body.error.message, LOCKED_MESSAGE);
  });
});

test('الباسورد الصح بيعدي والقفل شغال (الإصلاح)', async () => {
  const email = 'owner.still.in@icpc.test';
  const ip = '203.0.113.11';
  await withServer(async (base) => {
    for (let i = 0; i < 5; i += 1) await login(base, ip, email, `wrong-${i}`);
    const blocked = await login(base, ip, email, 'wrong-again');
    assert.equal(blocked.status, 429, 'لازم يكون مقفول قبل الاختبار');

    const ok = await login(base, ip, email, RIGHT);
    assert.equal(ok.status, 200, 'صاحب الحساب لازم يقدر يدخل بالباسورد الصح وهو مقفول');
    assert.ok(ok.body.session?.access_token);

    // القفل اتفك بالدخول الصح: غلط تاني بيرجع 401 مش 429
    const after = await login(base, ip, email, 'wrong-after');
    assert.equal(after.status, 401);
  });
});

test('قفل الإيميل من IP مايقفلش نفس الإيميل من IP تاني', async () => {
  const email = 'shared.nat@icpc.test';
  const attacker = '198.51.100.50';
  const owner = '198.51.100.77';
  await withServer(async (base) => {
    for (let i = 0; i < 5; i += 1) await login(base, attacker, email, `wrong-${i}`);
    assert.equal((await login(base, attacker, email, 'wrong-again')).status, 429);

    const ok = await login(base, owner, email, RIGHT);
    assert.equal(ok.status, 200, 'IP تاني مايتقفلش بفشل حد على IP مختلف');
  });
});

test('مدة القفل الافتراضية 3 دقايق، والزوج بيتقفل لوحده', () => {
  assert.equal(config.LOGIN_LOCKOUT_MS, 180000);
  let t = 1_000_000;
  const throttle = new LoginThrottle({ now: () => t, maxAttempts: 5, lockoutMs: 180000 });
  for (let i = 0; i < 5; i += 1) throttle.fail('a@icpc.test', '10.0.0.1');
  assert.equal(throttle.check('a@icpc.test', '10.0.0.1').locked, true);
  assert.equal(throttle.check('a@icpc.test', '10.0.0.2').locked, false, 'IP تاني مش مقفول');
  assert.equal(throttle.check('b@icpc.test', '10.0.0.1').locked, false, 'إيميل تاني مش مقفول');
  t += 180001;
  assert.equal(throttle.check('a@icpc.test', '10.0.0.1').locked, false, 'القفل بيفك بعد المدة');
});

test('تأخير ما قبل التحقق محدود، وحالة الفشل 429/401 صح', () => {
  const cap = config.LOGIN_LOCKED_VERIFY_DELAY_MS;
  assert.equal(preCheckDelayMs({ lock: { locked: false, retryAfterMs: 0 }, emailDelayMs: 250 }), 250);
  assert.equal(
    preCheckDelayMs({ lock: { locked: true, retryAfterMs: 180000 }, maxLockedDelayMs: 2000 }),
    2000,
    'تأخير القفل مايتعداش السقف',
  );
  assert.equal(preCheckDelayMs({ lock: { locked: true, retryAfterMs: 40 }, maxLockedDelayMs: 2000 }), 40);
  assert.equal(cap, 5, 'قيمة الاختبار للسقف');
  assert.equal(failureStatus({ wasLocked: false, nowLocked: false }), 401);
  assert.equal(failureStatus({ wasLocked: false, nowLocked: true }), 429);
  assert.equal(failureStatus({ wasLocked: true, nowLocked: true }), 429);
  assert.equal(failureStatus({ wasLocked: true, nowLocked: false }), 429);
});

// --- F-02: سقف الحساب عبر IPs مختلفة ---------------------------------------

test('F-02: محاولات فاشلة لنفس الحساب من IPs مختلفة بتوصل لسقف الحساب (429)', async () => {
  // الـ IP بيتغير في كل محاولة، فقفل (إيميل+IP) عمره ما بيشتغل. اللي لازم
  // يوقف التخمين هو عدّاد الحساب نفسه.
  const email = 'distributed.target@icpc.test';
  await withServer(async (base) => {
    const limit = config.LOGIN_EMAIL_RATE_LIMIT;
    let firstBlockedAt = null;
    for (let i = 1; i <= limit + 5; i += 1) {
      const res = await login(base, `203.0.113.${100 + i}`, email, `wrong-${i}`);
      if (res.status === 429) {
        firstBlockedAt = i;
        break;
      }
      assert.equal(res.status, 401, `المحاولة ${i} على ${limit}: المفروض 401 قبل السقف`);
    }
    assert.equal(firstBlockedAt, limit, 'التخمين لازم يقف عند سقف الحساب مهما بدّل الـ IP');
  });
});

test('F-02: صاحب الحساب بيدخل بالباسورد الصح حتى لو الحساب وصل السقف', async () => {
  // مهم: السقف مايخليش أي حد يعرف إيميل الضحية يقفلها (تعطيل حساب).
  const email = 'reachable.owner@icpc.test';
  await withServer(async (base) => {
    const limit = config.LOGIN_EMAIL_RATE_LIMIT;
    for (let i = 0; i < limit; i += 1) {
      await login(base, `198.51.100.${10 + i}`, email, `wrong-${i}`);
    }
    const blocked = await login(base, '198.51.100.250', email, 'wrong-after-limit');
    assert.equal(blocked.status, 429, 'الحساب وصل السقف');

    const ok = await login(base, '198.51.100.251', email, RIGHT);
    assert.equal(ok.status, 200, 'الباسورد الصح بيعدي دايمًا');
    assert.ok(ok.body.session?.access_token, 'وبيطلع جلسة فعلية');

    // الدخول الناجح صفّر العدّاد: الفشل اللي بعده 401 مش 429.
    const after = await login(base, '198.51.100.252', email, 'wrong-after-reset');
    assert.equal(after.status, 401, 'الدخول الناجح صفّر عدّاد الحساب');
  });
});
