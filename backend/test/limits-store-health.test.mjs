/**
 * حدود المعدل لما التخزين الدائم يفشل، وحالة التخزين في /healthz.
 *
 * القاعدة: عطل في قاعدة البيانات يخفّف الحد، ما بيفتحوش. قبل كده `DbStore`
 * كان بيرجّع `totalHits: 1` لكل طلب لما الـRPC يفشل، يعني الحد بيتلغي
 * بالكامل وأي حد يقدر يبعت بلا حدود. الاختبارات هنا بتثبت إن العدّاد بيفضل
 * شغال (في الذاكرة) وإن الحالة بتبان في /healthz ورا التوكن.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

// إعدادات وهمية قبل استيراد أي موديول بيقرا البيئة (config.js بيقرأ وقت الاستيراد).
process.env.NODE_ENV = 'test';
process.env.RATE_LIMIT_STORE = 'memory';
process.env.DATABASE_URL = 'postgres://test:test@127.0.0.1:5432/icpc_test';
process.env.JWT_SECRET = 'a'.repeat(40);
process.env.JUDGE_SERVICE_TOKEN = 'c'.repeat(32);
process.env.ALLOWED_ORIGINS = 'http://localhost:5199';
process.env.JUDGE_STATUS_TOKEN = 'd'.repeat(32);
process.env.HEALTH_DB_TIMEOUT_MS = '400';

import express from 'express';
import rateLimit from 'express-rate-limit';

const { DbStore } = await import('../src/lib/rateLimit.js');
const { durableStoreStatus } = await import('../src/lib/durableStore.js');
const { createApp } = await import('../src/app.js');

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

test('العدّاد بيفضل شغال لما الـRPC يفشل (مش بيرجع 1 كل مرة)', async () => {
  const store = new DbStore('test-fallback');
  store.init({ windowMs: 60_000 });
  const first = await store.increment('k1');
  const second = await store.increment('k1');
  const third = await store.increment('k1');
  assert.equal(first.totalHits, 1);
  assert.equal(second.totalHits, 2);
  assert.equal(third.totalHits, 3);
  assert.ok(first.resetTime instanceof Date);
  assert.ok(first.resetTime.getTime() > Date.now() - 1000);
});

test('كل مفتاح ليه عدّاده، والتصفير بيرجّعه من الأول', async () => {
  const store = new DbStore('test-fallback-keys');
  store.init({ windowMs: 60_000 });
  await store.increment('a');
  await store.increment('a');
  await store.increment('b');
  assert.equal((await store.increment('a')).totalHits, 3);
  assert.equal((await store.increment('b')).totalHits, 2);
  await store.resetKey('a');
  assert.equal((await store.increment('a')).totalHits, 1);
});

test('المسار الحقيقي بيرد 429 لما الـRPC يفشل (الحد مش بيتلغي)', async () => {
  const app = express();
  app.use(
    rateLimit({
      windowMs: 60_000,
      limit: 2,
      store: new DbStore('test-integration'),
      standardHeaders: 'draft-7',
      legacyHeaders: false,
      handler: (_req, res) => res.status(429).json({ blocked: true }),
    }),
  );
  app.get('/x', (_req, res) => res.json({ ok: true }));

  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  const { port } = server.address();
  try {
    const codes = [];
    for (let i = 0; i < 3; i += 1) {
      const res = await fetch(`http://127.0.0.1:${port}/x`);
      codes.push(res.status);
    }
    assert.deepEqual(codes, [200, 200, 429]);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('حالة التخزين بتقول memory لما التخزين الدائم مطفي', () => {
  const status = durableStoreStatus();
  assert.equal(status.mode, 'memory');
  assert.ok('last_ok_at' in status);
  assert.ok('last_error_at' in status);
});

test('/healthz من غير توكن مابيسرّبش حالة التخزين', async () => {
  await withServer(async (base) => {
    const res = await fetch(`${base}/healthz`);
    const body = await res.json();
    assert.deepEqual(Object.keys(body), ['ok']);
  });
});

test('/healthz ورا التوكن بيوضّح فين العدّادات بتتخزن', async () => {
  await withServer(async (base) => {
    const res = await fetch(`${base}/healthz`, {
      headers: { 'x-judge-status-token': process.env.JUDGE_STATUS_TOKEN },
    });
    const body = await res.json();
    assert.equal(body.limits.mode, 'memory');
    assert.ok('last_ok_at' in body.limits);
    assert.ok('last_error_at' in body.limits);
  });
});
