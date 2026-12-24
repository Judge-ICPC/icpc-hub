import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import express from 'express';

process.env.NODE_ENV = 'test';
process.env.RATE_LIMIT_STORE = 'memory';
process.env.DATABASE_URL = 'postgres://test:test@127.0.0.1:5432/icpc_test';
process.env.JWT_SECRET = 's'.repeat(40);
process.env.JUDGE_SERVICE_TOKEN = 'j'.repeat(32);
process.env.ALLOWED_ORIGINS = 'http://localhost:5199';
process.env.TRUST_PROXY = '0';

const USER_ID = '10000000-0000-4000-8000-000000000001';

async function mount(t, prefix, router) {
  const { errorHandler } = await import('../src/lib/errors.js');
  const app = express();
  app.use(express.json());
  app.use(prefix, router);
  app.use(errorHandler);
  const server = http.createServer(app);
  server.listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  t.after(() => new Promise((r) => server.close(r)));
  return `http://127.0.0.1:${server.address().port}${prefix}`;
}

test('SEC-R2-1: auth-studio rejects oversized/array/object/proto/whitespace tricks without upstream call', async (t) => {
  const { createCodeforcesRouter } = await import('../src/routes/codeforces.js');
  let upstreamCalls = 0;
  const mockClient = {
    async runAuthenticatedStudio(args) {
      upstreamCalls += 1;
      return { action: args.action, ok: true };
    },
  };
  const authMiddleware = (req, _res, next) => {
    req.user = { id: USER_ID };
    next();
  };
  const base = await mount(
    t,
    '/api/cf',
    createCodeforcesRouter({ client: mockClient, authMiddleware }),
  );
  const url = `${base}/auth-studio`;
  const post = (body, raw = false) =>
    fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: raw ? body : JSON.stringify(body),
    });

  // Positive control: a well-formed request reaches upstream exactly once.
  const ok = await post({ apiKey: 'validKey123', apiSecret: 'validSecret123', action: 'friends' });
  assert.equal(ok.status, 200);
  assert.equal(upstreamCalls, 1);

  const attacks = [
    ['90KB secret', { apiKey: 'validKey123', apiSecret: 'A'.repeat(90_000), action: 'friends' }],
    ['apiKey as array', { apiKey: ['validKey123'], apiSecret: 'validSecret123', action: 'friends' }],
    ['apiSecret as object', { apiKey: 'validKey123', apiSecret: { $gt: '' }, action: 'friends' }],
    ['whitespace-only secret', { apiKey: 'validKey123', apiSecret: '        ', action: 'friends' }],
    ['NBSP inside secret', { apiKey: 'validKey123', apiSecret: 'abc\u00A0def12345', action: 'friends' }],
    ['unknown action', { apiKey: 'validKey123', apiSecret: 'validSecret123', action: 'delete_everything' }],
    ['contestId too long', { apiKey: 'validKey123', apiSecret: 'validSecret123', action: 'gym_contests', contestId: '1'.repeat(17) }],
    ['missing secret', { apiKey: 'validKey123', action: 'friends' }],
  ];
  for (const [name, body] of attacks) {
    const before = upstreamCalls;
    const res = await post(body);
    const text = await res.text();
    assert.equal(res.status, 400, `${name}: expected 400, got ${res.status} (${text.slice(0, 120)})`);
    assert.equal(upstreamCalls, before, `${name}: upstream must not be called`);
  }

  // __proto__ smuggling: rejected by strictObject and does not pollute Object.prototype.
  const before = upstreamCalls;
  const proto = await post(
    '{"apiKey":"validKey123","apiSecret":"validSecret123","action":"friends","__proto__":{"polluted":true}}',
    true,
  );
  assert.equal(proto.status, 400);
  assert.equal(upstreamCalls, before);
  assert.equal({}.polluted, undefined, 'Object.prototype must not be polluted');

  // constructor/prototype keys are extra fields under strictObject too.
  const ctor = await post(
    '{"apiKey":"validKey123","apiSecret":"validSecret123","action":"friends","constructor":{"prototype":{"polluted":true}}}',
    true,
  );
  assert.equal(ctor.status, 400);
  assert.equal({}.polluted, undefined);
});

test('SEC-R2-2: legacy /api/cf/verify/* rejects extra fields before any work', async (t) => {
  const { createCodeforcesRouter } = await import('../src/routes/codeforces.js');
  let challengeCalls = 0;
  const mockClient = {
    async getUserInfo() {
      challengeCalls += 1;
      return { handle: 'tourist' };
    },
  };
  const authMiddleware = (req, _res, next) => {
    req.user = { id: USER_ID };
    next();
  };
  const base = await mount(
    t,
    '/api/cf',
    createCodeforcesRouter({ client: mockClient, authMiddleware }),
  );

  const start = await fetch(`${base}/verify/start`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ handle: 'tourist', isAdmin: true }),
  });
  assert.equal(start.status, 400);

  const complete = await fetch(`${base}/verify/complete`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ challengeToken: 'x'.repeat(32), role: 'admin' }),
  });
  assert.equal(complete.status, 400);
  assert.equal(challengeCalls, 0, 'no CF upstream call on schema failure');
});

test('SEC-R2-3: public profile never leaks email/password/role even if the row has them', async (t) => {
  const { db } = await import('../src/lib/db.js');
  const { usersRouter } = await import('../src/routes/users.js');
  const { clearMicroCache } = await import('../src/lib/microCache.js');
  clearMicroCache();

  const victim = {
    id: '10000000-0000-4000-8000-0000000000aa',
    handle: 'victim1',
    name: 'Victim One',
    university: 'BATU',
    faculty: 'IT',
    avatar_url: null,
    created_at: '2026-01-01T00:00:00.000Z',
    // Sensitive columns a careless select might return:
    email: 'victim-secret@example.test',
    password_hash: 'HASHLEAKVALUE',
    role: 'admin',
    refresh_token_hash: 'REFRESHLEAK',
  };

  const origFrom = db.from;
  t.after(() => {
    db.from = origFrom;
    clearMicroCache();
  });
  db.from = (table) => {
    const chain = {
      select() { return chain; },
      ilike() { return chain; },
      eq() { return chain; },
      limit() { return chain; },
      then(resolve, reject) {
        const rows = table === 'users' ? [victim] : [];
        return Promise.resolve({ data: rows, error: null }).then(resolve, reject);
      },
    };
    return chain;
  };

  const base = await mount(t, '/api/users', usersRouter);
  const res = await fetch(`${base}/victim1`);
  assert.equal(res.status, 200);
  const text = await res.text();
  assert.ok(!text.includes('victim-secret@example.test'), 'email must not leak');
  assert.ok(!text.includes('HASHLEAKVALUE'), 'password hash must not leak');
  assert.ok(!text.includes('REFRESHLEAK'), 'refresh hash must not leak');
  assert.ok(!text.includes('"role"'), 'role must not leak');

  const body = JSON.parse(text);
  assert.equal(body.user.handle, 'victim1');
  assert.deepEqual(
    Object.keys(body.user).sort(),
    ['avatar_url', 'faculty', 'handle', 'id', 'joined_at', 'name', 'university'],
    'profile user payload is an explicit whitelist',
  );
});

test('SEC-R2-4: Express 5 auth-studio returns 400 on missing body and 415 on non-JSON content-type (never 500)', async (t) => {
  const { createCodeforcesRouter } = await import('../src/routes/codeforces.js');
  const { createApp } = await import('../src/app.js');

  let upstreamCalls = 0;
  const mockClient = {
    async runAuthenticatedStudio() {
      upstreamCalls += 1;
      return { ok: true };
    },
  };
  const authMiddleware = (req, _res, next) => {
    req.user = { id: USER_ID };
    next();
  };

  // Router mount: verifies req.body === undefined under Express 5 / body-parser 2 -> 400, not 500.
  const routerBase = await mount(
    t,
    '/api/cf',
    createCodeforcesRouter({ client: mockClient, authMiddleware }),
  );
  const noBodyJson = await fetch(`${routerBase}/auth-studio`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
  });
  assert.equal(noBodyJson.status, 400, 'missing body with application/json must return 400');

  const noBodyNoHeader = await fetch(`${routerBase}/auth-studio`, {
    method: 'POST',
  });
  assert.equal(noBodyNoHeader.status, 400, 'missing body with no content-type header must return 400');

  const wrongTypeOnRouter = await fetch(`${routerBase}/auth-studio`, {
    method: 'POST',
    headers: { 'content-type': 'text/plain' },
    body: 'not json',
  });
  assert.equal(wrongTypeOnRouter.status, 400, 'unparsed text/plain body on router must return 400 (req.body undefined)');
  assert.equal(upstreamCalls, 0, 'upstream must never be called on missing/unparsed body');

  // Full createApp(): app-level JSON gate intentionally rejects non-JSON POST with 415 before the route.
  const app = createApp();
  const server = http.createServer(app);
  server.listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  t.after(() => new Promise((r) => server.close(r)));
  const fullUrl = `http://127.0.0.1:${server.address().port}/api/cf/auth-studio`;

  const wrongTypeFullApp = await fetch(fullUrl, {
    method: 'POST',
    headers: { 'content-type': 'text/plain' },
    body: 'not json',
  });
  assert.equal(wrongTypeFullApp.status, 415, 'full app rejects non-JSON content-type with 415 unsupported_media_type');
  const errBody = await wrongTypeFullApp.json();
  assert.equal(errBody?.error?.code, 'unsupported_media_type');
});
