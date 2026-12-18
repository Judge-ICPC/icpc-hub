/**
 * Level 3 — اختبار أمان Postgres حقيقي (اختياري، معطّل افتراضيًا).
 *
 * بيتحقق من ضمانتين على مستوى القاعدة نفسها مش الـmock:
 *   F-01: الاستهلاك الذري للتوكنات تحت أقفال صفوف Postgres الحقيقية —
 *         انفجار Promise.all بنفس التوكن بيطلّع فائز واحد بس.
 *   H2:   قيد التفرد على user_identities(provider, provider_user_id)
 *         بيرمي 23505 عند التكرار (أساس منع ربط OAuth المكرر).
 *
 * التشغيل (على فرع Neon test معزول أو Postgres محلي، بعد تطبيق
 * الـmigrations كلها 0001..0016 عليه):
 *   TEST_DATABASE_URL=postgres://... ALLOW_DESTRUCTIVE_PG_TEST=1 \
 *     npm --prefix backend test -- tests/level3-pg-security.test.mjs
 *
 * الرفض الصريح: لو TEST_DATABASE_URL شبه DATABASE_URL (نفس الـstring)
 * الاختبار بيرفض يشتغل ويرمي خطأ — عشان مستحيل نكتب على قاعدة التطبيق.
 */
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes, createHash } from 'node:crypto';
import pg from 'pg';

const TEST_URL = process.env.TEST_DATABASE_URL || '';
const ALLOW = process.env.ALLOW_DESTRUCTIVE_PG_TEST === '1';
const SAME_AS_APP_DB = Boolean(TEST_URL) && TEST_URL === (process.env.DATABASE_URL || '');
const RUN = ALLOW && Boolean(TEST_URL) && !SAME_AS_APP_DB;
const skipReason = SAME_AS_APP_DB
  ? 'TEST_DATABASE_URL === DATABASE_URL — refusing to run against the app database'
  : !ALLOW
    ? 'opt-in only: set ALLOW_DESTRUCTIVE_PG_TEST=1'
    : !TEST_URL
      ? 'opt-in only: set TEST_DATABASE_URL to an isolated test branch/local Postgres'
      : false;

const sha256 = (value) => createHash('sha256').update(String(value)).digest('hex');

let pool;
let testUserId;

before(async () => {
  // الرفض الصريح بيحصل حتى لو الـskip متفعّل: لو حد ظبط المتغيرين غلط
  // لازم الفشل يبقى صريح مش تخطي هادي.
  if (ALLOW && SAME_AS_APP_DB) {
    throw new Error(
      'Refusing to run Level 3 tests: TEST_DATABASE_URL equals DATABASE_URL. ' +
        'Point it at an isolated Neon test branch or a local Postgres.',
    );
  }
  if (!RUN) return;
  pool = new pg.Pool({ connectionString: TEST_URL, max: 4 });
  const suffix = randomBytes(6).toString('hex');
  const { rows } = await pool.query(
    `insert into public.users (email, handle, name)
     values ($1, $2, 'Level3 Test') returning id`,
    [`level3-${suffix}@example.invalid`, `lvl3${suffix}`.slice(0, 32)],
  );
  testUserId = rows[0].id;
});

after(async () => {
  if (!pool) return;
  try {
    await pool.query('delete from public.user_identities where user_id = $1', [testUserId]);
    await pool.query('delete from public.auth_tokens where user_id = $1', [testUserId]);
    await pool.query('delete from public.users where id = $1', [testUserId]);
  } finally {
    await pool.end();
  }
});

async function makeToken(purpose) {
  const raw = randomBytes(32).toString('base64url');
  await pool.query(
    `insert into public.auth_tokens (user_id, purpose, token_hash, expires_at)
     values ($1, $2, $3, now() + interval '10 minutes')`,
    [testUserId, purpose, sha256(raw)],
  );
  return raw;
}

/** نفس جملة الإنتاج في authService.consumeAuthToken بالحرف. */
async function consume(purpose, raw) {
  const { rows } = await pool.query(
    `UPDATE public.auth_tokens
     SET used_at = NOW()
     WHERE token_hash = $1 AND purpose = $2 AND used_at IS NULL AND expires_at > NOW()
     RETURNING id, user_id`,
    [sha256(raw), purpose],
  );
  return rows;
}

test('F-01/PG: concurrent consumption of one oauth_exchange token yields exactly one winner', { skip: skipReason || false }, async () => {
  const raw = await makeToken('oauth_exchange');
  const results = await Promise.all([
    consume('oauth_exchange', raw),
    consume('oauth_exchange', raw),
    consume('oauth_exchange', raw),
  ]);
  assert.deepEqual(results.map((r) => r.length).sort((x, y) => x - y), [0, 0, 1]);
});

test('F-01/PG: concurrent consumption of one confirm_email token yields exactly one winner', { skip: skipReason || false }, async () => {
  const raw = await makeToken('confirm_email');
  const results = await Promise.all([consume('confirm_email', raw), consume('confirm_email', raw)]);
  assert.deepEqual(results.map((r) => r.length).sort((x, y) => x - y), [0, 1]);
});

test('H2/PG: duplicate (provider, provider_user_id) identity is rejected with 23505', { skip: skipReason || false }, async () => {
  const providerUserId = `lvl3-sub-${randomBytes(8).toString('hex')}`;
  await pool.query(
    'insert into public.user_identities (user_id, provider, provider_user_id) values ($1, $2, $3)',
    [testUserId, 'google', providerUserId],
  );
  await assert.rejects(
    pool.query(
      'insert into public.user_identities (user_id, provider, provider_user_id) values ($1, $2, $3)',
      [testUserId, 'google', providerUserId],
    ),
    (err) => {
      assert.equal(err.code, '23505', `expected unique_violation, got ${err.code}: ${err.message}`);
      return true;
    },
  );
});
