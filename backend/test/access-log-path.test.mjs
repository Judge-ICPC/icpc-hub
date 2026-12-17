/**
 * access log لازم يقول المسار الكامل اللي العميل طلبه.
 *
 * الباج اللي الاختبار ده بيحرسه: الـ log بيتملى في `res.on('finish')`، ولو
 * الرد اتبعت من جوّه router مركّب، Express بيكون شال البادئة من `req.url`،
 * فالسطر بيطلع `/login` بدل `/api/auth/login`. الطلبات اللي بتفشل كانت
 * بتتسجل صح (الرد بيطلع من error handler برّه الراوتر) — يعني نفس المسار
 * كان بيتسجل بشكلين حسب النتيجة.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

process.env.NODE_ENV = 'test';
process.env.RATE_LIMIT_STORE = 'memory';
process.env.DATABASE_URL = 'postgres://test:test@127.0.0.1:5432/icpc_test';
process.env.JWT_SECRET = 'a'.repeat(40);
process.env.JUDGE_SERVICE_TOKEN = 'c'.repeat(32);
process.env.ALLOWED_ORIGINS = 'http://localhost:5199';

const { createApp } = await import('../src/app.js');
const { requestPath } = await import('../src/lib/requestPath.js');

const fakeVerify = async (email) => ({
  ok: true,
  user: { id: 'u-1', email, role: 'student', email_confirmed_at: '2026-01-01T00:00:00.000Z' },
});
const fakeIssueSession = async () => ({ access_token: 'tok', refresh_token: 'ref', expires_at: 0 });

/** بيشغّل الـ app ويجمع سطور الـ log اللي بتتكتب على console.log. */
async function withLogs(fn) {
  const app = createApp({ verifyCredentials: fakeVerify, issueSession: fakeIssueSession });
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  const { port } = server.address();
  const lines = [];
  const original = console.log;
  console.log = (...args) => {
    const text = args.map(String).join(' ');
    try {
      lines.push(JSON.parse(text));
    } catch {
      lines.push({ event: 'raw', text });
    }
  };
  try {
    await fn(`http://127.0.0.1:${port}`, lines);
  } finally {
    console.log = original;
    await new Promise((resolve) => server.close(resolve));
  }
}

const accessLines = (lines) => lines.filter((line) => line.event === 'http.request');

test('طلب ناجح من جوّه راوتر بيتسجل بمساره الكامل', async () => {
  await withLogs(async (base, lines) => {
    const res = await fetch(`${base}/api/auth/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'path@icpc.test', password: 'whatever-1' }),
    });
    assert.equal(res.status, 200);
    const [line] = accessLines(lines).filter((l) => l.status === 200);
    assert.ok(line, 'مفيش سطر access log للطلب الناجح');
    assert.equal(line.path, '/api/auth/login', 'المسار لازم يبقى كامل مش /login');
  });
});

test('query string مابيدخلش في المسار المسجّل', async () => {
  await withLogs(async (base, lines) => {
    const res = await fetch(`${base}/api/features?x=1&y=2`);
    assert.equal(res.status, 200);
    const [line] = accessLines(lines).filter((l) => l.status === 200);
    assert.equal(line.path, '/api/features');
  });
});

test('مسار مش موجود بيتسجل زي ما العميل طلبه', async () => {
  await withLogs(async (base, lines) => {
    const res = await fetch(`${base}/api/nope/deep?q=1`);
    assert.equal(res.status, 404);
    const [line] = accessLines(lines).filter((l) => l.status === 404);
    assert.equal(line.path, '/api/nope/deep');
  });
});

test('requestPath بيقرا originalUrl حتى لو url اتغيّر', () => {
  assert.equal(requestPath({ originalUrl: '/api/teams/t-1?force=1', url: '/t-1' }), '/api/teams/t-1');
  assert.equal(requestPath({ originalUrl: '/api/auth/login', url: '/login' }), '/api/auth/login');
  assert.equal(requestPath({ url: '/healthz' }), '/healthz');
  assert.equal(requestPath({}), '');
  assert.equal(requestPath(undefined), '');
});
