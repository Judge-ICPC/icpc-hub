/**
 * /api/features لازم يقول الحقيقة عن إعداد الإيميل، و emailProviderReady هي
 * المصدر الوحيد للحقيقة (كان في مكانين بيحسبوها بطريقتين مختلفتين).
 */
import test from 'node:test';
import assert from 'node:assert/strict';

process.env.NODE_ENV = 'test';
process.env.RATE_LIMIT_STORE = 'memory';
process.env.DATABASE_URL = 'postgres://test:test@127.0.0.1:5432/icpc_test';
process.env.JWT_SECRET = 'a'.repeat(40);
process.env.JUDGE_SERVICE_TOKEN = 'c'.repeat(32);
process.env.ALLOWED_ORIGINS = 'http://localhost:5199';
// مفيش مزوّد إيميل في الاختبارات — زي نشر المنظمة بالظبط.
delete process.env.RESEND_API_KEY;
delete process.env.EMAIL_FROM;

const { createApp } = await import('../src/app.js');
const { emailProviderReady, config } = await import('../src/config.js');

async function withServer(fn) {
  const app = createApp();
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  const { port } = server.address();
  try {
    return await fn(`http://127.0.0.1:${port}`);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

test('emailProviderReady: محتاج التلاتة مع بعض', () => {
  const base = { EMAIL_PROVIDER: 'resend', RESEND_API_KEY: 're_1234567890', EMAIL_FROM: 'hub@example.com' };
  assert.equal(emailProviderReady(base), true);
  // provider=none مع مفتاح قديم متسيّب في env: مش جاهز
  assert.equal(emailProviderReady({ ...base, EMAIL_PROVIDER: 'none' }), false);
  assert.equal(emailProviderReady({ ...base, RESEND_API_KEY: '' }), false);
  assert.equal(emailProviderReady({ ...base, EMAIL_FROM: '' }), false);
  assert.equal(emailProviderReady({ EMAIL_PROVIDER: 'none' }), false);
});

test('emailProviderReady بتقرا config الافتراضي لما مفيش وسيط', () => {
  assert.equal(emailProviderReady(), config.EMAIL_PROVIDER === 'resend' && Boolean(config.RESEND_API_KEY && config.EMAIL_FROM));
  assert.equal(emailProviderReady(), false);
});

test('/api/features بيعلن إن تأكيد الإيميل مش متاح على السيرفر ده', async () => {
  await withServer(async (base) => {
    const res = await fetch(`${base}/api/features`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.email_confirmation, false);
    // الأعلام القديمة لسه موجودة — مفيش كسر للواجهة
    assert.ok('judging_enabled' in body);
    assert.ok(Array.isArray(body.languages));
  });
});
