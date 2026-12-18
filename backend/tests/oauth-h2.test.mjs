import assert from 'node:assert/strict';
import http from 'node:http';
import { createRequire } from 'node:module';
import { randomUUID, createHash } from 'node:crypto';
import path from 'node:path';
import test, { after, before, beforeEach } from 'node:test';

// Tests run with backend/test/env.test, but OAuth/email settings are deliberately
// replaced with inert fixtures before loading any application modules.
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'oauth-h2-test-secret-000000000000000000000000';
process.env.GOOGLE_CLIENT_ID = 'oauth-h2-google-client';
process.env.GOOGLE_CLIENT_SECRET = 'oauth-h2-google-secret';
process.env.GITHUB_CLIENT_ID = 'oauth-h2-github-client';
process.env.GITHUB_CLIENT_SECRET = 'oauth-h2-github-secret';
process.env.PUBLIC_SITE_URL = 'http://127.0.0.1';
process.env.EMAIL_PROVIDER = 'resend';
process.env.RESEND_API_KEY = 'oauth-h2-resend-key';
process.env.EMAIL_FROM = 'OAuth H2 Test <oauth-h2@example.invalid>';

const backendRoot = path.resolve(import.meta.dirname, '..');
const require = createRequire(path.join(backendRoot, 'package.json'));
const express = require('express');
const providerProfiles = new Map();
const usedProviderCodes = new Set();
const confirmationTokens = new Map();
let providerRequests = 0;
let simulatedIdentityRace = null;
let concurrentIdentityAfterRollback = null;
// F-01 test instrumentation.
//
// tokenReadBarrier holds concurrent SELECTs on auth_tokens until `armed`
// callers have arrived. This reproduces the *actual* race window of the
// vulnerable implementation (read `used_at IS NULL`, then update by id): both
// requests read the unused row before either writes. The atomic
// UPDATE ... WHERE used_at IS NULL ... RETURNING fix never issues that SELECT,
// so this barrier must not be reachable from the fixed code path.
//
// tokenConsumeBarrier does the same for the atomic UPDATE itself, so the fixed
// implementation is also exercised with genuine concurrency.
let tokenReadBarrier = null;
let tokenConsumeBarrier = null;
let server;
let baseUrl;
let db;
let pool;
let authService;
let resolveOAuthUser;

const tables = {
  users: [],
  user_identities: [],
  auth_tokens: [],
  refresh_tokens: [],
  oauth_states: [],
  audit_log: [],
};

const nowIso = () => new Date().toISOString();
const sha256 = (value) => createHash('sha256').update(String(value)).digest('hex');
const copy = (value) => structuredClone(value);

function responseJson(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

// Only mock provider and mailer URLs are accepted. No external fetch can leave
// this test process; the actual OAuth route and profile parsing still run.
globalThis.fetch = async (input, init = {}) => {
  const url = new URL(typeof input === 'string' ? input : input.url);
  if (url.hostname === 'api.resend.com' && url.pathname === '/emails') {
    const payload = JSON.parse(String(init.body || '{}'));
    const recipient = payload.to?.[0]?.toLowerCase();
    const token = String(payload.text || '').match(/token=([A-Za-z0-9_-]+)/)?.[1];
    if (recipient && token) confirmationTokens.set(recipient, token);
    return responseJson({ id: 'mock-email-id' });
  }
  if (url.hostname === 'oauth2.googleapis.com' && url.pathname === '/token') {
    providerRequests += 1;
    const code = new URLSearchParams(String(init.body || '')).get('code') || '';
    if (usedProviderCodes.has(code) || !providerProfiles.has(code)) {
      return responseJson({ error: 'invalid_grant' }, 400);
    }
    usedProviderCodes.add(code);
    return responseJson({ access_token: code });
  }
  if (url.hostname === 'openidconnect.googleapis.com' && url.pathname === '/v1/userinfo') {
    const code = String(init.headers?.authorization || '').replace(/^Bearer\s+/, '');
    const profile = providerProfiles.get(code);
    return profile ? responseJson(profile) : responseJson({ error: 'invalid_token' }, 401);
  }
  throw new Error(`blocked unexpected network request: ${url.hostname}${url.pathname}`);
};

function project(row, columns) {
  if (!row || !columns || columns === '*') return row ? { ...row } : row;
  return Object.fromEntries(String(columns).split(',').map((key) => key.trim()).map((key) => [key, row[key]]));
}

class MemoryQuery {
  constructor(table) {
    if (!tables[table]) throw new Error(`unexpected table ${table}`);
    this.table = table;
    this.action = 'select';
    this.columns = '*';
    this.returning = null;
    this.payload = null;
    this.filters = [];
    this.singleMode = null;
  }
  select(columns = '*') {
    if (this.action === 'select') this.columns = columns;
    else this.returning = columns;
    return this;
  }
  insert(payload) { this.action = 'insert'; this.payload = payload; return this; }
  update(payload) { this.action = 'update'; this.payload = payload; return this; }
  delete() { this.action = 'delete'; return this; }
  eq(column, value) { this.filters.push((row) => row[column] === value); return this; }
  is(column, value) { this.filters.push((row) => row[column] === value); return this; }
  maybeSingle() { this.singleMode = 'maybe'; return this; }
  single() { this.singleMode = 'single'; return this; }
  then(resolve, reject) { return this.run().then(resolve, reject); }

  async run() {
    const rows = tables[this.table];
    const matches = (row) => this.filters.every((filter) => filter(row));
    if (this.action === 'select') {
      // F-01: widen the read window so two concurrent readers both observe the
      // unused token. Only the pre-fix read-then-update helper issues this
      // SELECT on auth_tokens.
      if (this.table === 'auth_tokens' && tokenReadBarrier) await tokenReadBarrier.arrive();
      const found = rows.filter(matches).map((row) => project(row, this.columns));
      if (this.singleMode === 'maybe') return { data: found[0] ?? null, error: null };
      if (this.singleMode === 'single') return found.length === 1
        ? { data: found[0], error: null }
        : { data: null, error: { code: 'PGRST116' } };
      return { data: found, error: null };
    }
    if (this.action === 'insert') {
      const inserted = [];
      for (const item of Array.isArray(this.payload) ? this.payload : [this.payload]) {
        if (this.table === 'user_identities' && simulatedIdentityRace) {
          const pending = simulatedIdentityRace;
          if (pending.provider === item.provider && pending.provider_user_id === item.provider_user_id) {
            simulatedIdentityRace = null;
            concurrentIdentityAfterRollback = pending;
            return { data: null, error: { code: '23505', constraint: 'user_identities_provider_uid_key' } };
          }
        }
        if (this.table === 'user_identities' && rows.some((row) => row.provider === item.provider && row.provider_user_id === item.provider_user_id)) {
          return { data: null, error: { code: '23505', constraint: 'user_identities_provider_uid_key' } };
        }
        if (this.table === 'users' && rows.some((row) => row.email?.toLowerCase() === item.email?.toLowerCase())) {
          return { data: null, error: { code: '23505', constraint: 'users_email_key' } };
        }
        const row = {
          id: randomUUID(),
          created_at: nowIso(),
          ...(this.table === 'auth_tokens' ? { used_at: null } : {}),
          ...item,
        };
        rows.push(row);
        inserted.push(row);
      }
      const selected = this.returning ? inserted.map((row) => project(row, this.returning)) : null;
      return this.singleMode === 'single'
        ? { data: selected?.[0] ?? null, error: null }
        : { data: selected, error: null };
    }
    const found = rows.filter(matches);
    if (this.action === 'update') {
      for (const row of found) Object.assign(row, this.payload);
      const selected = this.returning ? found.map((row) => project(row, this.returning)) : null;
      return this.singleMode === 'maybe'
        ? { data: selected?.[0] ?? null, error: null }
        : { data: selected, error: null };
    }
    if (this.action === 'delete') {
      const kept = rows.filter((row) => !matches(row));
      rows.splice(0, rows.length, ...kept);
      return { data: null, error: null };
    }
    throw new Error(`unexpected memory db operation ${this.action}`);
  }
}

function restoreTables(snapshot) {
  for (const [name, rows] of Object.entries(snapshot)) tables[name].splice(0, tables[name].length, ...rows);
}

async function rawQuery(sql, params = []) {
  const normalized = String(sql).replace(/\s+/g, ' ').trim().toLowerCase();
  // F-01: atomic one-time token consumption. The UPDATE ... WHERE used_at IS
  // NULL ... RETURNING shape is the whole race fix, so the mock must decide a
  // single winner exactly like Postgres row locking does.
  if (/^update public\.auth_tokens set used_at = now\(\)/.test(normalized)) {
    const [tokenHash, purpose] = params;
    if (tokenConsumeBarrier) await tokenConsumeBarrier.arrive();
    const row = tables.auth_tokens.find(
      (item) =>
        item.token_hash === tokenHash &&
        item.purpose === purpose &&
        item.used_at === null &&
        new Date(item.expires_at) > new Date(),
    );
    if (!row) return { rows: [] };
    row.used_at = nowIso();
    return { rows: [{ id: row.id, user_id: row.user_id }] };
  }
  if (/^update public\.users\s+set password_hash = null, email_confirmed_at = now\(\)/.test(normalized)) {
    const user = tables.users.find((row) => row.id === params[0] && row.email_confirmed_at === null);
    if (!user) return { rows: [] };
    user.password_hash = null;
    user.email_confirmed_at = nowIso();
    return { rows: [{ id: user.id }] };
  }
  if (/^select .* from public\.users where lower\(email\) = lower\(\$1\)/.test(normalized)) {
    const email = String(params[0] || '').toLowerCase();
    const user = tables.users.find((row) => row.email?.toLowerCase() === email);
    return { rows: user ? [{ ...user }] : [] };
  }
  if (/^delete from public\.oauth_states where expires_at <= now\(\)/.test(normalized)) {
    const expired = tables.oauth_states.filter((row) => new Date(row.expires_at) <= new Date());
    tables.oauth_states.splice(0, tables.oauth_states.length, ...tables.oauth_states.filter((row) => !expired.includes(row)));
    return { rows: expired };
  }
  if (/^insert into public\.oauth_states/.test(normalized)) {
    const [provider, nonceHash, expiresAt] = params;
    tables.oauth_states.push({ id: randomUUID(), provider, nonce_hash: nonceHash, expires_at: expiresAt, created_at: nowIso() });
    return { rows: [] };
  }
  if (/^delete from public\.oauth_states/.test(normalized) && normalized.includes('returning')) {
    const [provider, nonceHash] = params;
    const row = tables.oauth_states.find((item) => item.provider === provider && item.nonce_hash === nonceHash && new Date(item.expires_at) > new Date());
    if (!row) return { rows: [] };
    tables.oauth_states.splice(tables.oauth_states.indexOf(row), 1);
    return { rows: [{ id: row.id }] };
  }
  throw new Error(`unexpected raw SQL in OAuth H2 test: ${normalized.slice(0, 80)}`);
}

before(async () => {
  ({ db, pool } = await import('../src/lib/db.js'));
  authService = await import('../src/lib/authService.js');
  ({ resolveOAuthUser } = await import('../src/lib/oauth.js'));
  const { authRouter } = await import('../src/routes/auth.js');

  db.from = (table) => new MemoryQuery(table);
  db.query = rawQuery;
  db.rpc = async () => { throw new Error('unexpected RPC in OAuth H2 tests'); };
  db.transaction = async (callback) => {
    const snapshot = copy(tables);
    try {
      const tx = { from: db.from, query: db.query, rpc: db.rpc };
      return await callback(tx);
    } catch (error) {
      restoreTables(snapshot);
      if (concurrentIdentityAfterRollback) {
        tables.user_identities.push({ id: randomUUID(), created_at: nowIso(), ...concurrentIdentityAfterRollback });
        concurrentIdentityAfterRollback = null;
      }
      throw error;
    }
  };
  pool.query = async () => { throw new Error('direct PostgreSQL access is disabled in OAuth H2 tests'); };

  const app = express();
  app.use(express.json());
  app.use('/api/auth', authRouter);
  app.use((error, _req, res, _next) => {
    res.status(error.status || 500).json({ error: { code: error.code || 'internal_error' } });
  });
  server = http.createServer(app);
  server.listen(0, '127.0.0.1');
  await new Promise((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (server?.listening) await new Promise((resolve) => server.close(resolve));
  await pool?.end().catch(() => {});
});

beforeEach(() => {
  for (const rows of Object.values(tables)) rows.splice(0, rows.length);
  providerProfiles.clear();
  usedProviderCodes.clear();
  confirmationTokens.clear();
  providerRequests = 0;
  simulatedIdentityRace = null;
  concurrentIdentityAfterRollback = null;
});

function request(method, pathname, { body, headers = {} } = {}) {
  return new Promise((resolve, reject) => {
    const payload = body === undefined ? null : JSON.stringify(body);
    const req = http.request({
      hostname: '127.0.0.1',
      port: new URL(baseUrl).port,
      method,
      path: pathname,
      headers: { ...(payload ? { 'content-type': 'application/json', 'content-length': Buffer.byteLength(payload) } : {}), ...headers },
    }, (res) => {
      const chunks = [];
      res.on('data', (chunk) => chunks.push(chunk));
      res.on('end', () => {
        const text = Buffer.concat(chunks).toString('utf8');
        let json = null;
        try { json = text ? JSON.parse(text) : null; } catch {}
        resolve({ status: res.statusCode, headers: res.headers, text, json });
      });
    });
    req.on('error', reject);
    if (payload) req.write(payload);
    req.end();
  });
}

async function register(email, password = 'attacker-password-123') {
  const result = await request('POST', '/api/auth/register', {
    body: { email, password, name: 'OAuth H2 Test' },
  });
  assert.equal(result.status, 202);
  return tables.users.find((row) => row.email === email.toLowerCase());
}

async function confirmEmail(email) {
  const token = confirmationTokens.get(email.toLowerCase());
  assert.ok(token, 'mock mailer captured a confirmation token');
  const result = await request('POST', '/api/auth/confirm-email', { body: { token } });
  assert.equal(result.status, 200);
}

async function beginOAuth() {
  const result = await request('GET', '/api/auth/oauth/google');
  assert.equal(result.status, 302);
  const location = new URL(result.headers.location);
  const cookieHeader = result.headers['set-cookie']?.[0] || '';
  return { state: location.searchParams.get('state'), cookie: cookieHeader.split(';')[0] };
}

async function callback(flow, code, overrides = {}) {
  const query = new URLSearchParams({ code, state: overrides.state ?? flow.state });
  return request('GET', `/api/auth/oauth/google/callback?${query}`, {
    headers: overrides.cookie === '' ? {} : { cookie: overrides.cookie ?? flow.cookie },
  });
}

async function exchangeCallback(result) {
  const location = new URL(result.headers.location);
  const code = location.searchParams.get('oauth_code');
  assert.ok(code, 'OAuth callback returned an exchange code');
  return request('POST', '/api/auth/oauth/exchange', { body: { code } });
}

function addGoogle(code, { sub, email, email_verified = true }) {
  providerProfiles.set(code, { sub, email, email_verified });
}

function findUser(email) {
  return tables.users.find((row) => row.email === email.toLowerCase());
}

test('verified OAuth wipes an unconfirmed attacker password and rejects it with 401', async () => {
  const email = 'victim-unconfirmed@example.invalid';
  const password = 'attacker-password-123';
  const attacker = await register(email, password);
  assert.equal(attacker.email_confirmed_at, null);
  assert.equal(await authService.verifyPassword(password, attacker.password_hash), true);
  assert.ok(tables.auth_tokens.some((row) => row.user_id === attacker.id && row.purpose === 'confirm_email' && !row.used_at));

  addGoogle('verified-unconfirmed', { sub: 'google-victim-unconfirmed', email: 'Victim-Unconfirmed@Example.invalid' });
  const flow = await beginOAuth();
  const callbackResult = await callback(flow, 'verified-unconfirmed');
  const exchange = await exchangeCallback(callbackResult);

  assert.equal(exchange.status, 200);
  assert.equal(exchange.json.user.id, attacker.id);
  assert.equal(attacker.password_hash, null);
  assert.ok(attacker.email_confirmed_at);
  assert.equal(tables.auth_tokens.filter((row) => row.user_id === attacker.id && !row.used_at).length, 0);
  const passwordLogin = await request('POST', '/api/auth/login', { body: { email, password } });
  assert.equal(passwordLogin.status, 401);
  assert.equal(passwordLogin.json.error.code, 'unauthorized');
});

test('confirmed password account refuses silent OAuth linking and redirects with account_exists_password', async () => {
  const email = 'victim-confirmed@example.invalid';
  const password = 'existing-password-456';
  const user = await register(email, password);
  await confirmEmail(email);
  const originalHash = user.password_hash;

  addGoogle('confirmed-account', { sub: 'google-victim-confirmed', email });
  const flow = await beginOAuth();
  const callbackResult = await callback(flow, 'confirmed-account');

  assert.equal(new URL(callbackResult.headers.location).searchParams.get('oauth_error'), 'account_exists_password');
  assert.equal(tables.user_identities.length, 0);
  assert.equal(user.password_hash, originalHash);
  const passwordLogin = await request('POST', '/api/auth/login', { body: { email, password } });
  assert.equal(passwordLogin.status, 200);
  assert.equal(passwordLogin.json.user.id, user.id);
});

test('OAuth linking revokes all refresh tokens issued before the link', async () => {
  const email = 'victim-sessions@example.invalid';
  const password = 'attacker-password-789';
  const user = await register(email, password);
  const priorSession = await authService.issueSession(user);
  const priorRow = tables.refresh_tokens.find((row) => row.token_hash === sha256(priorSession.refresh_token));
  assert.ok(priorRow);
  assert.equal(priorRow.revoked_at, undefined);

  addGoogle('revoke-prior-session', { sub: 'google-victim-sessions', email });
  const flow = await beginOAuth();
  const callbackResult = await callback(flow, 'revoke-prior-session');

  assert.ok(new URL(callbackResult.headers.location).searchParams.get('oauth_code'));
  assert.ok(priorRow.revoked_at);
});

test('a consumed state and nonce cookie cannot be replayed with a fresh provider code', async () => {
  addGoogle('state-first-code', { sub: 'google-state-replay', email: 'state-replay@example.invalid' });
  addGoogle('state-fresh-code', { sub: 'google-state-replay', email: 'state-replay@example.invalid' });
  const flow = await beginOAuth();
  assert.equal(tables.oauth_states.length, 1);
  assert.ok(tables.oauth_states[0].nonce_hash);
  assert.equal(tables.oauth_states[0].nonce, undefined, 'raw nonce is never persisted');

  const firstCallback = await callback(flow, 'state-first-code');
  assert.ok(new URL(firstCallback.headers.location).searchParams.get('oauth_code'));
  const requestsAfterFirstCallback = providerRequests;
  assert.equal(tables.oauth_states.length, 0, 'valid callback atomically consumes persisted state');
  const tokensAfterFirstCallback = tables.auth_tokens.length;

  const replay = await callback(flow, 'state-fresh-code');
  assert.equal(new URL(replay.headers.location).searchParams.get('oauth_error'), 'invalid_state');
  assert.equal(providerRequests, requestsAfterFirstCallback, 'replay is rejected before contacting OAuth provider');
  assert.equal(tables.auth_tokens.length, tokensAfterFirstCallback);
});

test('a provider identity unique race is re-fetched and remains bound to its original user', async () => {
  const email = 'race-target@example.invalid';
  const attacker = await register(email);
  const boundUser = {
    id: randomUUID(), email: 'original-owner@example.invalid', role: 'student',
    email_confirmed_at: nowIso(), password_hash: null, handle: `owner_${randomUUID().slice(0, 8)}`,
  };
  tables.users.push(boundUser);
  simulatedIdentityRace = {
    user_id: boundUser.id, provider: 'google', provider_user_id: 'google-race-subject',
    email: 'original-owner@example.invalid',
  };

  const resolved = await resolveOAuthUser({
    provider: 'google', providerUserId: 'google-race-subject', email,
    name: 'Race User', handleHint: 'raceuser', avatarUrl: null,
  });

  assert.equal(resolved.id, boundUser.id);
  const unchangedAttacker = findUser(email);
  assert.notEqual(unchangedAttacker.password_hash, null, 'losing email match was not modified');
  assert.equal(unchangedAttacker.email_confirmed_at, null);
  assert.equal(tables.user_identities.length, 1);
  assert.equal(tables.user_identities[0].user_id, boundUser.id);
});

// --- F-01: atomic one-time token consumption ---------------------------------

/**
 * Releases `armed` concurrent callers at the same moment. Without it the two
 * HTTP requests would still serialize on the event loop, and the test would
 * prove nothing about the UPDATE's single-winner guarantee.
 */
function makeBarrier(armed, timeoutMs = 100) {
  let arrived = 0;
  let release;
  const gate = new Promise((resolve) => { release = resolve; });
  // لو مفيش `armed` طلبات وصلت (مثلًا الكود المُصلَح مابيقراش الصف أصلًا)،
  // البوابة بتفتح بعد مهلة قصيرة — الاختبار مايتعلّقش.
  const timer = setTimeout(release, timeoutMs);
  if (typeof timer.unref === 'function') timer.unref();
  return {
    arrive() {
      arrived += 1;
      if (arrived >= armed) {
        clearTimeout(timer);
        release();
      }
      return gate;
    },
  };
}

test('F-01: two concurrent oauth_exchange requests cannot both issue a session', async () => {
  const email = 'exchange-race@example.invalid';
  addGoogle('exchange-race-code', { sub: 'google-exchange-race', email });
  const flow = await beginOAuth();
  const callbackResult = await callback(flow, 'exchange-race-code');
  const code = new URL(callbackResult.headers.location).searchParams.get('oauth_code');
  assert.ok(code, 'OAuth callback issued an exchange code');

  tokenReadBarrier = makeBarrier(2);
  tokenConsumeBarrier = makeBarrier(2);
  const [first, second] = await Promise.all([
    request('POST', '/api/auth/oauth/exchange', { body: { code } }),
    request('POST', '/api/auth/oauth/exchange', { body: { code } }),
  ]);
  tokenReadBarrier = null;
  tokenConsumeBarrier = null;

  const statuses = [first.status, second.status].sort((a, b) => a - b);
  assert.deepEqual(statuses, [200, 401], 'exactly one exchange may win');
  const winner = [first, second].find((result) => result.status === 200);
  assert.ok(winner.json.session?.access_token, 'the winner got a session');
  const loser = [first, second].find((result) => result.status === 401);
  assert.equal(loser.json.error.code, 'unauthorized');

  const row = tables.auth_tokens.find((item) => item.purpose === 'oauth_exchange');
  assert.ok(row.used_at, 'the exchange token was consumed once');
});

test('F-01: a second sequential oauth_exchange with the same code is rejected', async () => {
  const email = 'exchange-replay@example.invalid';
  addGoogle('exchange-replay-code', { sub: 'google-exchange-replay', email });
  const flow = await beginOAuth();
  const callbackResult = await callback(flow, 'exchange-replay-code');
  const code = new URL(callbackResult.headers.location).searchParams.get('oauth_code');

  assert.equal((await request('POST', '/api/auth/oauth/exchange', { body: { code } })).status, 200);
  const replay = await request('POST', '/api/auth/oauth/exchange', { body: { code } });
  assert.equal(replay.status, 401, 'used one-time code must not mint a second session');
});

test('F-01: consumeAuthToken is atomic for all three purposes and rejects mismatches', async () => {
  const user = {
    id: randomUUID(), email: 'token-purposes@example.invalid', role: 'student',
    email_confirmed_at: nowIso(), password_hash: null, handle: 'token_purposes',
  };
  tables.users.push(user);

  for (const purpose of ['confirm_email', 'reset_password', 'oauth_exchange']) {
    const raw = await authService.createAuthToken(user.id, purpose, 60_000);
    tokenConsumeBarrier = makeBarrier(2);
    const [a, b] = await Promise.all([
      authService.consumeAuthToken(raw, purpose),
      authService.consumeAuthToken(raw, purpose),
    ]);
    tokenConsumeBarrier = null;
    const winners = [a, b].filter((id) => id === user.id);
    assert.equal(winners.length, 1, `${purpose}: exactly one concurrent consumer wins`);

    // Already consumed → null, and the wrong purpose can never consume it.
    assert.equal(await authService.consumeAuthToken(raw, purpose), null);
    assert.equal(await authService.consumeAuthToken(raw, 'confirm_email'), null);
  }

  const expired = await authService.createAuthToken(user.id, 'reset_password', -1000);
  assert.equal(await authService.consumeAuthToken(expired, 'reset_password'), null, 'expired tokens are rejected');
  assert.equal(await authService.consumeAuthToken('', 'reset_password'), null);
  assert.equal(await authService.consumeAuthToken('unknown-token', 'reset_password'), null);
});

test('F-01: concurrent email confirmation succeeds once and the token is spent', async () => {
  const email = 'confirm-race@example.invalid';
  const user = await register(email, 'confirm-race-password-1');
  const token = confirmationTokens.get(email.toLowerCase());
  assert.ok(token);

  tokenReadBarrier = makeBarrier(2);
  tokenConsumeBarrier = makeBarrier(2);
  const [first, second] = await Promise.all([
    request('POST', '/api/auth/confirm-email', { body: { token } }),
    request('POST', '/api/auth/confirm-email', { body: { token } }),
  ]);
  tokenReadBarrier = null;
  tokenConsumeBarrier = null;

  const statuses = [first.status, second.status].sort((a, b) => a - b);
  assert.deepEqual(statuses, [200, 400], 'a concurrent confirmation is idempotent-but-single-use');
  assert.ok(findUser(email).email_confirmed_at);
});

test('F-01 route burst: four simultaneous confirm-email calls with one token yield exactly one 200', async () => {
  const email = 'burst-confirm@example.invalid';
  await register(email, 'burst-password-123');
  const token = confirmationTokens.get(email.toLowerCase());
  assert.ok(token);

  const results = await Promise.all(
    Array.from({ length: 4 }, () =>
      request('POST', '/api/auth/confirm-email', { body: { token } }),
    ),
  );
  assert.equal(results.filter((r) => r.status === 200).length, 1);
  assert.equal(results.filter((r) => r.status === 400).length, 3);
  assert.ok(findUser(email).email_confirmed_at);
});
