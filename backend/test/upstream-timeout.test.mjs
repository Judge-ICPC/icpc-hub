/**
 * المهل الزمنية على النداءات الخارجة (الداتابيز).
 *
 * عطل ١٧ ديسمبر: الـAPI وقف يرد ٥:٤٤ لأن `/api/health` نفسه كان بيتعلّق على
 * نداء داتابيز من غير مهلة. القاعدة الجديدة: كل نداء بيرجع أو بيفشل في وقت
 * معروف، والفشل 503 `upstream_timeout` مش تعليق ولا 500.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

process.env.NODE_ENV = 'test';
process.env.RATE_LIMIT_STORE = 'memory';
process.env.DATABASE_URL = 'postgres://test:test@127.0.0.1:5432/icpc_test';
process.env.JWT_SECRET = 'a'.repeat(40);
process.env.JUDGE_SERVICE_TOKEN = 'c'.repeat(32);
process.env.ALLOWED_ORIGINS = 'http://localhost:5199';
process.env.HEALTH_DB_TIMEOUT_MS = '400';

const { withTimeout, isTimeoutError } = await import('../src/lib/upstreamTimeout.js');
const { classifyError } = await import('../src/lib/errors.js');
const { createApp } = await import('../src/app.js');
const { pool } = await import('../src/lib/db.js');

const abortError = () => Object.assign(new Error('The operation was aborted'), { name: 'AbortError' });

test('withTimeout بيرجّع بديل لما المهلة تخلص', async () => {
  const hanging = new Promise((resolve) => setTimeout(resolve, 5000));
  assert.equal(await withTimeout(hanging, 20, () => 'timeout'), 'timeout');
  assert.equal(await withTimeout(Promise.resolve('ok'), 50, () => 'timeout'), 'ok');
  assert.equal(await withTimeout(Promise.resolve(0), 50, () => 'timeout'), 0);
  // البديل الافتراضي null — عشان «مفيش نتيجة» تبقى واضحة
  assert.equal(await withTimeout(hanging, 10), null);
});

test('isTimeoutError بيميز أخطاء المهلة', () => {
  assert.equal(isTimeoutError(abortError()), true);
  assert.equal(isTimeoutError({ name: 'TimeoutError' }), true);
  assert.equal(isTimeoutError({ code: 'ETIMEDOUT' }), true);
  // statement_timeout بتاع Postgres
  assert.equal(isTimeoutError({ code: '57014', message: 'canceling statement due to statement timeout' }), true);
  // query_timeout بتاع pg
  assert.equal(isTimeoutError(new Error('Query read timeout')), true);
  assert.equal(isTimeoutError(new Error('timeout exceeded when trying to connect')), true);
  assert.equal(isTimeoutError(new Error('request timed out')), true);
  // مش مهل
  assert.equal(isTimeoutError(new Error('permission denied')), false);
  assert.equal(isTimeoutError({ code: '23505' }), false);
  assert.equal(isTimeoutError(null), false);
});

test('مهلة النداء الخارجي بترجع 503 upstream_timeout مش 500', () => {
  for (const err of [
    abortError(),
    { code: '57014', message: 'canceling statement due to statement timeout' },
    new Error('Query read timeout'),
  ]) {
    const out = classifyError(err);
    assert.equal(out.status, 503, `${err.name ?? err.code} لازم يبقى 503`);
    assert.equal(out.code, 'upstream_timeout');
    assert.ok(out.message.length > 0);
    assert.equal(out.details, undefined);
  }
});

test('البوول شايل مهل الاستعلام (مفيش استعلام مفتوح للأبد)', () => {
  assert.ok(pool.options.statement_timeout > 0, 'statement_timeout لازم يتظبط');
  assert.ok(pool.options.query_timeout > 0, 'query_timeout لازم يتظبط');
  assert.ok(pool.options.connectionTimeoutMillis > 0, 'مهلة الاتصال لازم تتظبط');
});

test('/healthz بيرد بسرعة وبيقوّل مش سليم لما الداتابيز مش متاحة', async () => {
  const app = createApp();
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  const { port } = server.address();
  try {
    const t0 = Date.now();
    const res = await fetch(`http://127.0.0.1:${port}/healthz`);
    const body = await res.json();
    const ms = Date.now() - t0;
    assert.equal(res.status, 503);
    assert.deepEqual(body, { ok: false }, 'الرد العام لسه {ok} بس');
    assert.ok(ms < 5000, `لازم يرد بسرعة، رد في ${ms}ms`);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('/healthz بيرجّع db_timed_out في التفاصيل المحمية بالتوكن', async () => {
  // التوكن جاي من test/env.test (قيمة وهمية) — config بيتقرا وقت الاستيراد.
  const app = createApp();
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  const { port } = server.address();
  try {
    const res = await fetch(`http://127.0.0.1:${port}/healthz`, {
      headers: { 'x-judge-status-token': 'd'.repeat(32) },
    });
    const body = await res.json();
    assert.equal(res.status, 503);
    assert.equal(body.db, false);
    assert.equal(typeof body.db_timed_out, 'boolean');
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
