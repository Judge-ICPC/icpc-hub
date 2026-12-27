/**
 * بداية تدفق OAuth وحمايته من CSRF وإعادة الاستخدام.
 *
 * قبل ما المستخدم يوصل لأي حساب، الراوتر ده لازم يثبت إن الطلب اللي راجع من
 * Google/GitHub هو نفس الطلب اللي بدأ من عندنا. الحماية ثلاث طبقات:
 *   1. كوكي nonce: HttpOnly + SameSite=Lax + Path محدود + عمر ١٠ دقايق
 *      (وSecure في الإنتاج) — السكربت في الصفحة مايقدرش يقراه.
 *   2. state موقّع بـHMAC فيه نفس الـnonce + المزوّد + وقت الانتهاء.
 *   3. الـnonce بيتخزن في الداتابيز وبيتستهلك **مرة واحدة** — إعادة تشغيل
 *      نفس رابط الرجوع بتترفض.
 *
 * لو أي طبقة اتكسرت، حد يقدر يخلّي حسابك يتربط بحساب المهاجم (login CSRF).
 * الملف ده بيثبّت السلوك ده بالاختبارات.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import express from 'express';

process.env.NODE_ENV = 'test';
process.env.RATE_LIMIT_STORE = 'memory';
process.env.DATABASE_URL = 'postgres://test:test@127.0.0.1:5432/icpc_test';
process.env.JWT_SECRET = 'a'.repeat(40);
process.env.JUDGE_SERVICE_TOKEN = 'c'.repeat(32);
process.env.ALLOWED_ORIGINS = 'http://localhost:5199';
process.env.TRUST_PROXY = '0';
process.env.GOOGLE_CLIENT_ID = 'google-client-id';
process.env.GOOGLE_CLIENT_SECRET = 'google-client-secret';
process.env.PUBLIC_SITE_URL = 'https://icpc-hub.test';

let server;
let base;
let db;
let stateRows; // nonce_hash -> صف
let signOAuthState;
let OAUTH_COOKIE_NAME;

/** نداء SQL مزيّف لجداول oauth_states بس. */
async function fakeQuery(sql, params = []) {
  const text = String(sql);
  if (/DELETE FROM public\.oauth_states WHERE expires_at/i.test(text)) {
    stateRows.clear();
    return { rows: [] };
  }
  if (/INSERT INTO public\.oauth_states/i.test(text)) {
    const hash = params[1];
    stateRows.set(hash, { id: `state-${stateRows.size + 1}`, hash, expires: params[2] });
    return { rows: [] };
  }
  if (/DELETE FROM public\.oauth_states/i.test(text) && /RETURNING id/i.test(text)) {
    const hash = params[1];
    const row = stateRows.get(hash);
    if (!row) return { rows: [] };
    stateRows.delete(hash);
    return { rows: [{ id: row.id }] };
  }
  return { rows: [] };
}

async function req(path, { headers = {} } = {}) {
  const res = await fetch(`${base}${path}`, { redirect: 'manual', headers });
  const body = await res.text();
  return {
    status: res.status,
    location: res.headers.get('location'),
    cookie: res.headers.get('set-cookie'),
    body,
  };
}

const cookieNonce = (setCookie) => {
  const match = String(setCookie ?? '').match(new RegExp(`${OAUTH_COOKIE_NAME}=([^;]*)`));
  return match ? match[1] : null;
};
const stateFrom = (location) => new URL(String(location)).searchParams.get('state');

test.before(async () => {
  stateRows = new Map();
  ({ db } = await import('../src/lib/db.js'));
  db.query = fakeQuery;
  db.from = () => ({
    select() { return this; },
    eq() { return this; },
    maybeSingle() { return Promise.resolve({ data: null, error: null }); },
    then(resolve) { return Promise.resolve({ data: null, error: null }).then(resolve); },
  });
  ({ signOAuthState, OAUTH_COOKIE_NAME } = await import('../src/lib/oauth.js'));
  const { authRouter } = await import('../src/routes/auth.js');

  const app = express();
  app.use(express.json());
  app.use('/api/auth', authRouter);
  app.use((err, _req, res, _next) => {
    res.status(err.status || 500).json({ error: { code: err.code || 'internal_error', message: err.message } });
  });
  server = http.createServer(app);
  server.listen(0, '127.0.0.1');
  await new Promise((resolve, reject) => { server.once('listening', resolve); server.once('error', reject); });
  base = `http://127.0.0.1:${server.address().port}`;
});

test.after(async () => {
  if (server?.listening) await new Promise((r) => server.close(r));
});

test('بداية التدفق: 302 لمزوّد Google، والكوكي HttpOnly وSameSite=Lax ومحدود المسار', async () => {
  const res = await req('/api/auth/oauth/google');
  assert.equal(res.status, 302);
  const url = new URL(String(res.location));
  assert.equal(url.origin, 'https://accounts.google.com');
  assert.ok(url.searchParams.get('state'), 'state لازم يتبعت');
  assert.equal(url.searchParams.get('client_id'), 'google-client-id');

  const cookie = String(res.cookie);
  assert.match(cookie, new RegExp(`^${OAUTH_COOKIE_NAME}=`));
  assert.match(cookie, /HttpOnly/, 'الكوكي مايتقراش من الجافاسكربت');
  assert.match(cookie, /SameSite=Lax/, 'حماية من إرسالها مع طلبات من مواقع تانية');
  assert.match(cookie, /Path=\/api\/auth\/oauth/, 'محدودة على مسار OAuth بس');
  assert.match(cookie, /Max-Age=600/);
  assert.equal(stateRows.size, 1, 'الـnonce اتخزن في الداتابيز');
});

test('مزوّد مش مفعّل أو مش مدعوم = 400 مش تحويل', async () => {
  const github = await req('/api/auth/oauth/github');
  assert.equal(github.status, 400);
  const weird = await req('/api/auth/oauth/myspace');
  assert.equal(weird.status, 400);
});

test('رجوع من غير state أو من غير كوكي = invalid_state والكوكي بتتمسح', async () => {
  const noParams = await req('/api/auth/oauth/google/callback');
  assert.equal(noParams.status, 302);
  assert.match(String(noParams.location), /oauth_error=invalid_state/);
  assert.match(String(noParams.cookie), /Max-Age=0/, 'الكوكي لازم تتمسح');

  const state = signOAuthState({ provider: 'google', nonce: 'nonce-1' });
  const noCookie = await req(`/api/auth/oauth/google/callback?code=abc&state=${encodeURIComponent(state)}`);
  assert.equal(noCookie.status, 302);
  assert.match(String(noCookie.location), /oauth_error=invalid_state/);
});

test('state بتاع مزوّد تاني = مرفوض (مش بنقبل state من GitHub في Google)', async () => {
  const state = signOAuthState({ provider: 'github', nonce: 'nonce-2' });
  const res = await req(
    `/api/auth/oauth/google/callback?code=abc&state=${encodeURIComponent(state)}`,
    { headers: { cookie: `${OAUTH_COOKIE_NAME}=nonce-2` } },
  );
  assert.equal(res.status, 302);
  assert.match(String(res.location), /oauth_error=invalid_state/);
});

test('state منتهي الصلاحية = مرفوض', async () => {
  const state = signOAuthState({ provider: 'google', nonce: 'nonce-3', ttlSeconds: -10 });
  const res = await req(
    `/api/auth/oauth/google/callback?code=abc&state=${encodeURIComponent(state)}`,
    { headers: { cookie: `${OAUTH_COOKIE_NAME}=nonce-3` } },
  );
  assert.equal(res.status, 302);
  assert.match(String(res.location), /oauth_error=invalid_state/);
});

test('state متلاعب بيه = مرفوض', async () => {
  const state = signOAuthState({ provider: 'google', nonce: 'nonce-4' });
  const tampered = `${state.slice(0, -1)}${state.endsWith('A') ? 'B' : 'A'}`;
  const res = await req(
    `/api/auth/oauth/google/callback?code=abc&state=${encodeURIComponent(tampered)}`,
    { headers: { cookie: `${OAUTH_COOKIE_NAME}=nonce-4` } },
  );
  assert.equal(res.status, 302);
  assert.match(String(res.location), /oauth_error=invalid_state/);
});

test('nonce مش موجود في الداتابيز (إعادة استخدام) = مرفوض', async () => {
  const state = signOAuthState({ provider: 'google', nonce: 'nonce-5' });
  const res = await req(
    `/api/auth/oauth/google/callback?code=abc&state=${encodeURIComponent(state)}`,
    { headers: { cookie: `${OAUTH_COOKIE_NAME}=nonce-5` } },
  );
  assert.equal(res.status, 302);
  assert.match(String(res.location), /oauth_error=invalid_state/);
});

test('نفس رابط الرجوع بيتقبل مرة واحدة بس — التاني invalid_state', async () => {
  const start = await req('/api/auth/oauth/google');
  const nonce = cookieNonce(start.cookie);
  const state = stateFrom(start.location);
  assert.ok(nonce && state);

  const first = await req(
    `/api/auth/oauth/google/callback?state=${encodeURIComponent(state)}`,
    { headers: { cookie: `${OAUTH_COOKIE_NAME}=${nonce}` } },
  );
  // مفيش code، فالنتيجة النهائية failed — لكن الـnonce اتستهلك هنا.
  assert.equal(first.status, 302);
  assert.match(String(first.location), /oauth_error=failed/);

  const replay = await req(
    `/api/auth/oauth/google/callback?state=${encodeURIComponent(state)}`,
    { headers: { cookie: `${OAUTH_COOKIE_NAME}=${nonce}` } },
  );
  assert.match(String(replay.location), /oauth_error=invalid_state/, 'إعادة التشغيل مرفوضة');
});

test('المستخدم رفض الإذن عند المزوّد = cancelled مش خطأ', async () => {
  const start = await req('/api/auth/oauth/google');
  const nonce = cookieNonce(start.cookie);
  const state = stateFrom(start.location);
  const res = await req(
    `/api/auth/oauth/google/callback?error=access_denied&state=${encodeURIComponent(state)}`,
    { headers: { cookie: `${OAUTH_COOKIE_NAME}=${nonce}` } },
  );
  assert.equal(res.status, 302);
  assert.match(String(res.location), /oauth_error=cancelled/);
});

test('رجوع لمزوّد مش مفعّل = unavailable', async () => {
  const res = await req('/api/auth/oauth/github/callback?code=abc&state=x');
  assert.equal(res.status, 302);
  assert.match(String(res.location), /oauth_error=unavailable/);
});
