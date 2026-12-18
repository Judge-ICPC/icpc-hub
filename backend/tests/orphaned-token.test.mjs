/**
 * توكن صحيح التوقيع وصاحبه مش موجود في users.
 *
 * ده اللي بيحصل بعد حذف الحساب أو إلغاء الجلسة. الرد لازم يكون 401 عشان
 * العميل يمسح الجلسة ويطلّع المستخدم للدخول — 403 «جرّب تاني» كانت بتسيب
 * العميل ماسك جلسة ميتة ويعرض واجهة فاضية من غير أي مخرج.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

process.env.NODE_ENV = 'test';
process.env.RATE_LIMIT_STORE = 'memory';
process.env.DATABASE_URL = 'postgres://test:test@127.0.0.1:5432/icpc_test';
process.env.JWT_SECRET = 'a'.repeat(40);
process.env.JUDGE_SERVICE_TOKEN = 'c'.repeat(32);
process.env.ALLOWED_ORIGINS = 'http://localhost:5199';

const { missingProfileError, PROFILE_GRACE_MS } = await import('../src/lib/auth.js');

const now = Date.UTC(2026, 11, 18, 12, 0, 0);
const iat = (msAgo) => Math.floor((now - msAgo) / 1000);

test('توكن قديم وصاحبه مش موجود: 401 مش 403', () => {
  const err = missingProfileError({ id: 'u1', iat: iat(10 * 60 * 1000) }, now);
  assert.equal(err.status, 401);
  assert.equal(err.code, 'unauthorized');
});

test('توكن من غير iat بيتعامل كجلسة منتهية', () => {
  const err = missingProfileError({ id: 'u1' }, now);
  assert.equal(err.status, 401);
});

test('توكن لسه طالع دلوقتي: 403 «جرّب تاني» (التريجر ممكن يكون لسه بيجهّز البروفايل)', () => {
  const err = missingProfileError({ id: 'u1', iat: iat(2_000) }, now);
  assert.equal(err.status, 403);
  assert.equal(err.code, 'forbidden');
});

test('الحد الفاصل نفسه: بعد الـgrace بيبقى 401', () => {
  const fresh = missingProfileError({ id: 'u1', iat: iat(PROFILE_GRACE_MS - 1_000) }, now);
  const stale = missingProfileError({ id: 'u1', iat: iat(PROFILE_GRACE_MS + 1_000) }, now);
  assert.equal(fresh.status, 403);
  assert.equal(stale.status, 401);
});
