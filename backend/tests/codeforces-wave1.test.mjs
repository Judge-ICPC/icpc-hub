/**
 * Wave 1 — Codeforces الرسمي: تحقق بالتسليم + مزامنة تراكمية.
 *
 * الـdb mock جوّه الملف (نفس نمط scoreboard-route): بيطبق نفس دلالات
 * الـbuilder الحقيقي، بما فيه upsert بالتعارض، وUPDATE الاستهلاك الذري
 * لـcf_verifications بينفذ بنفس شرط used_at/consumed_at IS NULL — فالفائز
 * الواحد تحت التزامن مضمون بنفس منطق الإنتاج (ويُثبت على Postgres حقيقي
 * في level3-pg-security.test.mjs). عميل CF وهمي بالكامل: صفر شبكة خارجية.
 */
import test, { after, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import express from 'express';
import { randomBytes, randomUUID } from 'node:crypto';

process.env.NODE_ENV = 'test';
process.env.RATE_LIMIT_STORE = 'memory';
process.env.DATABASE_URL = 'postgres://test:test@127.0.0.1:5432/icpc_test';
process.env.JWT_SECRET = 'a'.repeat(40);
process.env.ALLOWED_ORIGINS = 'http://localhost:5199';
process.env.TRUST_PROXY = '0';

const ID_A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const ID_B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

const tables = {
  users: [
    { id: ID_A, email: 'a@icpc.test', handle: 'user_a', name: 'User A', role: 'student', created_at: '2026-01-01T00:00:00.000Z' },
    { id: ID_B, email: 'b@icpc.test', handle: 'user_b', name: 'User B', role: 'student', created_at: '2026-01-01T00:00:00.000Z' },
  ],
  cf_accounts: [],
  cf_verifications: [],
  cf_submissions: [],
  audit_log: [],
};

function project(row, columns) {
  if (!row) return row;
  if (!columns || columns === '*') return { ...row };
  const cols = String(columns).split(',').map((c) => c.trim()).filter(Boolean);
  const out = {};
  for (const c of cols) {
    const name = c.split(/[:( ]/)[0].trim();
    if (name in row) out[name] = row[name];
  }
  return out;
}

class MemoryQuery {
  constructor(table) {
    this.table = table;
    this.op = 'select';
    this.columns = '*';
    this.payload = null;
    this.returning = null;
    this.filters = [];
    this.orderBy = [];
    this.limitN = null;
    this.singleMode = null;
    this.onConflictCols = [];
  }
  select(columns = '*') {
    if (this.op === 'select') this.columns = columns;
    else this.returning = columns;
    return this;
  }
  insert(p) { this.op = 'insert'; this.payload = p; return this; }
  update(p) { this.op = 'update'; this.payload = p; return this; }
  delete() { this.op = 'delete'; return this; }
  upsert(p, options = {}) {
    this.op = 'upsert';
    this.payload = p;
    this.onConflictCols = String(options?.onConflict || '').split(',').map((s) => s.trim()).filter(Boolean);
    return this;
  }
  eq(c, v) { this.filters.push((r) => r[c] === v); return this; }
  neq(c, v) { this.filters.push((r) => r[c] !== v); return this; }
  is(c, v) { this.filters.push((r) => (r[c] ?? null) === v); return this; }
  in(c, vals) { const s = new Set(vals ?? []); this.filters.push((r) => s.has(r[c])); return this; }
  order(c, o = {}) { this.orderBy.push({ col: c, asc: o.ascending !== false }); return this; }
  limit(n) { this.limitN = n; return this; }
  single() { this.singleMode = 'single'; return this; }
  maybeSingle() { this.singleMode = 'maybe'; return this; }
  then(res, rej) { return this.run().then(res, rej); }
  rows() { return tables[this.table] ?? []; }
  matched() {
    let rows = this.rows().filter((r) => this.filters.every((f) => f(r)));
    if (this.orderBy.length) {
      rows = [...rows].sort((a, b) => {
        for (const { col, asc } of this.orderBy) {
          if (String(a[col]) < String(b[col])) return asc ? -1 : 1;
          if (String(a[col]) > String(b[col])) return asc ? 1 : -1;
        }
        return 0;
      });
    }
    if (this.limitN !== null) rows = rows.slice(0, this.limitN);
    return rows;
  }
  finish(rows) {
    const cols = this.op === 'select' ? this.columns : this.returning || '*';
    const data = rows.map((r) => project(r, cols));
    if (this.singleMode === 'single') {
      return data.length === 1
        ? { data: data[0], error: null }
        : { data: null, error: { code: 'PGRST116', message: 'no rows' } };
    }
    if (this.singleMode === 'maybe') return { data: data[0] ?? null, error: null };
    return { data, error: null };
  }
  async run() {
    if (this.op === 'select') return this.finish(this.matched());
    if (this.op === 'insert') {
      const items = Array.isArray(this.payload) ? this.payload : [this.payload];
      const inserted = items.map((item) => {
        const row = { id: item.id ?? randomUUID(), ...item };
        this.rows().push(row);
        return row;
      });
      return this.finish(inserted);
    }
    if (this.op === 'upsert') {
      if (this.table === 'cf_accounts' && accountUpsertError) {
        return { data: null, error: accountUpsertError };
      }
      const items = Array.isArray(this.payload) ? this.payload : [this.payload];
      const keys = this.onConflictCols.length ? this.onConflictCols : [Object.keys(items[0] || {})[0]];
      const merged = items.map((item) => {
        const existing = this.rows().find((r) => keys.every((k) => r[k] === item[k]));
        if (existing) {
          Object.assign(existing, item);
          return existing;
        }
        const row = { id: item.id ?? randomUUID(), ...item };
        this.rows().push(row);
        return row;
      });
      return this.finish(merged);
    }
    if (this.op === 'update') {
      const found = this.rows().filter((r) => this.filters.every((f) => f(r)));
      for (const row of found) Object.assign(row, this.payload);
      return this.finish(found);
    }
    if (this.op === 'delete') {
      const found = this.rows().filter((r) => this.filters.every((f) => f(r)));
      const set = new Set(found);
      tables[this.table] = this.rows().filter((r) => !set.has(r));
      return this.finish(found);
    }
    throw new Error(`unexpected op ${this.op}`);
  }
}

let server;
let base;
let fakeClient;
let statusList;
let accountUpsertError;

function cfSub(id, { contestId = 4, index = 'A', verdict = 'COMPILATION_ERROR', agoSec = 5 } = {}) {
  return {
    id,
    problem: { contestId, index, name: 'Watermelon', rating: 800, tags: ['math'] },
    verdict,
    passedTestCount: 0,
    programmingLanguage: 'GNU G++17 7.3.0',
    timeConsumedMillis: 123,
    memoryConsumedBytes: 4096,
    participantType: 'CONTESTANT',
    creationTimeSeconds: Math.floor(Date.now() / 1000) - agoSec,
  };
}

test.before(async () => {
  const { db } = await import('../src/lib/db.js');
  db.from = (table) => new MemoryQuery(table);
  db.query = async (sql, params = []) => {
    const normalized = String(sql).toLowerCase().replace(/\s+/g, ' ');
    // نفس جملة الاستهلاك الذري في الراوتر — فحص+تعيين في خطوة متزامنة واحدة
    if (normalized.startsWith('update public.cf_verifications set consumed_at')) {
      const [id, userId] = params;
      const row = tables.cf_verifications.find(
        (r) => r.id === id && r.user_id === userId && r.consumed_at == null,
      );
      if (!row) return { rows: [] };
      row.consumed_at = new Date().toISOString();
      return { rows: [{ id: row.id }] };
    }
    return { rows: [] };
  };
  db.rpc = async () => ({ data: null, error: { message: 'rpc disabled in test' } });
  db.transaction = async (cb) => cb({ from: db.from, query: db.query, rpc: db.rpc });

  const { signAccessToken } = await import('../src/lib/authService.js');
  globalThis.__sign = signAccessToken;

  const cfProfile = {
    handle: 'Tourist',
    rating: 3900,
    maxRating: 4000,
    rank: 'legendary grandmaster',
    maxRank: 'legendary grandmaster',
    titlePhoto: 'https://avatars.example/t.jpg',
  };
  fakeClient = {
    calls: [],
    async getUserInfo(handle) {
      this.calls.push(['info', handle]);
      if (String(handle).toLowerCase() === 'ghost_cf') {
        const err = new Error('handle not found');
        err.code = 'cf_handle_not_found';
        throw err;
      }
      return { ...cfProfile, handle };
    },
    async getUserStatus(handle, { from = 1, count = 200 } = {}) {
      this.calls.push(['status', handle, from, count]);
      return statusList.slice(from - 1, from - 1 + count);
    },
    async getUserRating() { return []; },
    async getContestStandings() { return { contest: {}, rows: [] }; },
  };

  const { createCodeforcesOfficialRouter } = await import('../src/routes/codeforces.js');
  const app = express();
  app.use(express.json());
  app.use('/api/codeforces', createCodeforcesOfficialRouter({ client: fakeClient, dbClient: db }));
  app.use((err, _req, res, _next) => {
    const body = { error: { code: err.code || 'internal_error', message: err.message } };
    if (err.details) body.error.details = err.details;
    res.status(err.status || 500).json(body);
  });
  server = http.createServer(app);
  server.listen(0, '127.0.0.1');
  await new Promise((resolve, reject) => { server.once('listening', resolve); server.once('error', reject); });
  base = `http://127.0.0.1:${server.address().port}`;
});

test.after(async () => {
  if (server?.listening) await new Promise((r) => server.close(r));
});

test.beforeEach(() => {
  tables.cf_accounts.length = 0;
  tables.cf_verifications.length = 0;
  tables.cf_submissions.length = 0;
  statusList = [];
  accountUpsertError = null;
  fakeClient.calls = [];
});

const tokenFor = (user) => globalThis.__sign({ id: user.id, email: user.email }).token;
const userA = tables.users[0];
const userB = tables.users[1];

async function req(path, { method = 'GET', token = null, body = null } = {}) {
  const headers = { 'content-type': 'application/json' };
  if (token) headers.authorization = `Bearer ${token}`;
  const res = await fetch(`${base}${path}`, { method, headers, body: body ? JSON.stringify(body) : undefined });
  let json = null;
  try { json = await res.json(); } catch { json = null; }
  return { status: res.status, json };
}

async function startChallenge(token, handle = 'Tourist') {
  const res = await req('/api/codeforces/verify/start', { method: 'POST', token, body: { handle } });
  assert.equal(res.status, 200, `start failed: ${res.status} ${JSON.stringify(res.json)}`);
  return res.json;
}

// ---- العميل الرسمي (طابور + حدود + أخطاء) ----

test('client: handle validator rejects bad handles before any fetch', async () => {
  const { validateCfHandle } = await import('../src/lib/codeforcesClient.js');
  assert.throws(() => validateCfHandle('bad handle!'), /3 لـ 24/);
  assert.throws(() => validateCfHandle('ab'));
  assert.equal(validateCfHandle('good_handle-1.2'), 'good_handle-1.2');
});

test('client: base URL is locked to codeforces.com (SSRF guard)', async () => {
  const { createCodeforcesClient } = await import('../src/lib/codeforcesClient.js');
  assert.throws(() => createCodeforcesClient({ baseUrl: 'https://evil.example/api/' }), /locked/);
});

test('client: serialized queue enforces minimum spacing between requests', async () => {
  const { createCodeforcesClient } = await import('../src/lib/codeforcesClient.js');
  const stamps = [];
  const client = createCodeforcesClient({
    minIntervalMs: 60,
    fetchImpl: async () => {
      stamps.push(Date.now());
      return {
        ok: true,
        status: 200,
        text: async () => JSON.stringify({ status: 'OK', result: [{ handle: 'tourist' }] }),
      };
    },
  });
  await Promise.all([client.getUserInfo('tourist'), client.getUserInfo('tourist'), client.getUserInfo('tourist')]);
  assert.equal(stamps.length, 3);
  assert.ok(stamps[1] - stamps[0] >= 55, `gap1 too small: ${stamps[1] - stamps[0]}ms`);
  assert.ok(stamps[2] - stamps[1] >= 55, `gap2 too small: ${stamps[2] - stamps[1]}ms`);
});

test('client: bounded queue rejects overflow with cf_busy', async () => {
  const { createCodeforcesClient } = await import('../src/lib/codeforcesClient.js');
  const slowFetch = () =>
    new Promise((resolve) =>
      setTimeout(
        () =>
          resolve({
            ok: true,
            status: 200,
            text: async () => JSON.stringify({ status: 'OK', result: [{ handle: 'tourist' }] }),
          }),
        60,
      ),
    );
  const client = createCodeforcesClient({ fetchImpl: slowFetch, minIntervalMs: 200, maxQueue: 2, timeoutMs: 5000 });
  const settled = await Promise.allSettled(
    Array.from({ length: 5 }, () => client.getUserInfo('tourist')),
  );
  const busy = settled.filter((s) => s.status === 'rejected' && s.reason?.code === 'cf_busy');
  assert.ok(busy.length >= 1, `expected cf_busy rejections, got ${JSON.stringify(settled.map((s) => s.status))}`);
});

test('client: timeout and oversized body map to cf_upstream_error', async () => {
  const { createCodeforcesClient } = await import('../src/lib/codeforcesClient.js');
  const hanging = createCodeforcesClient({
    fetchImpl: (_url, opts) =>
      new Promise((_resolve, reject) => {
        opts.signal.addEventListener('abort', () => {
          const e = new Error('timed out');
          e.name = 'TimeoutError';
          reject(e);
        });
      }),
    timeoutMs: 80,
  });
  await assert.rejects(hanging.getUserInfo('tourist'), (e) => e.code === 'cf_upstream_error');

  const chunked = (n, size) => ({
    body: {
      getReader: () => {
        let sent = 0;
        return {
          read: async () => {
            if (sent >= n) return { done: true, value: undefined };
            sent += size;
            return { done: false, value: new Uint8Array(size) };
          },
          cancel: async () => {},
        };
      },
    },
  });
  const fat = createCodeforcesClient({
    fetchImpl: async () => ({ ok: true, status: 200, ...chunked(4, 600) }),
    maxBytes: 1024,
  });
  await assert.rejects(fat.getUserInfo('tourist'), (e) => e.code === 'cf_upstream_error');
});

// ---- الراوتر ----

test('route: bad handle format and unknown fields are rejected 400', async () => {
  const token = tokenFor(userA);
  const badFmt = await req('/api/codeforces/verify/start', { method: 'POST', token, body: { handle: 'bad handle!' } });
  assert.equal(badFmt.status, 400);
  const extra = await req('/api/codeforces/verify/start', {
    method: 'POST',
    token,
    body: { handle: 'tourist', is_admin: true },
  });
  assert.equal(extra.status, 400);
  const anon = await req('/api/codeforces/verify/start', { method: 'POST', body: { handle: 'tourist' } });
  assert.equal(anon.status, 401);
});

test('route: full verification happy path links the handle', async () => {
  const token = tokenFor(userA);
  const started = await startChallenge(token);
  assert.equal(started.problemUrl, 'https://codeforces.com/problemset/problem/4/A');
  assert.ok(started.challengeId);

  statusList = [cfSub(9001)];
  const done = await req('/api/codeforces/verify/complete', {
    method: 'POST',
    token,
    body: { challengeId: started.challengeId },
  });
  assert.equal(done.status, 200, JSON.stringify(done.json));
  assert.equal(done.json.verified, true);
  assert.equal(done.json.account.handle_lower, 'tourist');

  const me = await req('/api/codeforces/me', { token });
  assert.equal(me.json.linked, true);
  assert.equal(me.json.rating, 3900);
});

test('route: wrong verdict does not consume the challenge', async () => {
  const token = tokenFor(userA);
  const started = await startChallenge(token);
  statusList = [cfSub(9002, { verdict: 'OK' })];
  const res = await req('/api/codeforces/verify/complete', {
    method: 'POST',
    token,
    body: { challengeId: started.challengeId },
  });
  assert.equal(res.status, 400);
  const row = tables.cf_verifications.find((r) => r.id === started.challengeId);
  assert.ok(!row.consumed_at, 'failed attempt must not consume the challenge');
});

test('route: expired challenge is rejected', async () => {
  const token = tokenFor(userA);
  const started = await startChallenge(token);
  statusList = [cfSub(9003)];
  tables.cf_verifications.find((r) => r.id === started.challengeId).expires_at =
    new Date(Date.now() - 1000).toISOString();
  const res = await req('/api/codeforces/verify/complete', {
    method: 'POST',
    token,
    body: { challengeId: started.challengeId },
  });
  assert.equal(res.status, 400);
});

test('route: double-complete race yields exactly one 200', async () => {
  const token = tokenFor(userA);
  const started = await startChallenge(token);
  statusList = [cfSub(9004)];
  const [a, b] = await Promise.all([
    req('/api/codeforces/verify/complete', { method: 'POST', token, body: { challengeId: started.challengeId } }),
    req('/api/codeforces/verify/complete', { method: 'POST', token, body: { challengeId: started.challengeId } }),
  ]);
  const statuses = [a.status, b.status].sort((x, y) => x - y);
  assert.equal(statuses[0], 200);
  assert.ok(statuses[1] === 409 || statuses[1] === 404, `loser must be rejected, got ${statuses[1]}`);
});

test('route: claiming a handle verified by another user conflicts 409 at start', async () => {
  const tokenA = tokenFor(userA);
  const started = await startChallenge(tokenA);
  statusList = [cfSub(9005)];
  const done = await req('/api/codeforces/verify/complete', {
    method: 'POST',
    token: tokenA,
    body: { challengeId: started.challengeId },
  });
  assert.equal(done.status, 200);

  const conflict = await req('/api/codeforces/verify/start', {
    method: 'POST',
    token: tokenFor(userB),
    body: { handle: 'TOURIST' },
  });
  assert.equal(conflict.status, 409);
});

test('route: a concurrent handle uniqueness conflict at completion returns 409', async () => {
  const token = tokenFor(userA);
  const started = await startChallenge(token);
  statusList = [cfSub(9007)];
  accountUpsertError = { code: '23505', constraint: 'cf_accounts_handle_lower_key' };
  const result = await req('/api/codeforces/verify/complete', {
    method: 'POST', token, body: { challengeId: started.challengeId },
  });
  assert.equal(result.status, 409);
  assert.equal(result.json.error.code, 'conflict');
  assert.equal(tables.cf_accounts.length, 0);
});

test('route: sync deduplicates incrementally and enforces 5-minute cooldown', async () => {
  const token = tokenFor(userA);
  const started = await startChallenge(token);
  statusList = [cfSub(9006)];
  const done = await req('/api/codeforces/verify/complete', {
    method: 'POST',
    token,
    body: { challengeId: started.challengeId },
  });
  assert.equal(done.status, 200);

  statusList = [cfSub(105), cfSub(104), cfSub(103, { contestId: 9, index: 'B', verdict: 'OK' }), cfSub(102), cfSub(101)];
  const first = await req('/api/codeforces/sync', { method: 'POST', token, body: {} });
  assert.equal(first.status, 200, JSON.stringify(first.json));
  assert.equal(first.json.synced, 5);
  assert.equal(tables.cf_submissions.length, 5);

  const tooSoon = await req('/api/codeforces/sync', { method: 'POST', token, body: {} });
  assert.equal(tooSoon.status, 429);
  assert.ok(tooSoon.json.error.details.retry_after_seconds > 0);

  // بعد الكولداون: واحد جديد بس (106) والباقي معروف فبيقف عند حد المعروف
  tables.cf_accounts[0].last_synced_at = new Date(Date.now() - 6 * 60 * 1000).toISOString();
  statusList = [cfSub(106), ...statusList];
  const second = await req('/api/codeforces/sync', { method: 'POST', token, body: {} });
  assert.equal(second.status, 200, JSON.stringify(second.json));
  assert.equal(second.json.synced, 1);
  assert.equal(tables.cf_submissions.length, 6, 'dedupe: no duplicate rows');

  const me = await req('/api/codeforces/me', { token });
  assert.equal(me.json.summary.submissions, 6);
  assert.equal(me.json.summary.solved, 1);

  const unlinked = await req('/api/codeforces/me', { method: 'DELETE', token });
  assert.equal(unlinked.status, 200);
  const after = await req('/api/codeforces/me', { token });
  assert.equal(after.json.linked, false);
  assert.equal(tables.cf_submissions.length, 0);
});

test('route: sync retries missing and TESTING verdicts before advancing its cursor', async () => {
  tables.cf_accounts.push({ user_id: ID_A, handle: 'Tourist', last_submission_id: 100 });
  const missing = cfSub(104);
  delete missing.verdict;
  statusList = [cfSub(106, { verdict: 'OK' }), cfSub(105, { verdict: 'TESTING' }), missing,
    cfSub(103), cfSub(102), cfSub(100)];
  const token = tokenFor(userA);
  const first = await req('/api/codeforces/sync', { method: 'POST', token, body: {} });
  assert.equal(first.status, 200, JSON.stringify(first.json));
  assert.equal(first.json.lastSubmissionId, 103);
  assert.deepEqual(tables.cf_submissions.map((s) => s.cf_submission_id), [106, 103, 102]);
  assert.ok(tables.cf_submissions.every((s) => s.verdict && s.verdict !== 'TESTING'));

  tables.cf_accounts[0].last_synced_at = new Date(Date.now() - 6 * 60 * 1000).toISOString();
  statusList = [cfSub(106, { verdict: 'OK' }), cfSub(105, { verdict: 'OK' }),
    cfSub(104, { verdict: 'WRONG_ANSWER' }), cfSub(103), cfSub(102)];
  const second = await req('/api/codeforces/sync', { method: 'POST', token, body: {} });
  assert.equal(second.status, 200, JSON.stringify(second.json));
  assert.equal(second.json.lastSubmissionId, 106);
  assert.equal(tables.cf_submissions.length, 5);
  assert.equal(tables.cf_submissions.find((s) => s.cf_submission_id === 104).verdict, 'WRONG_ANSWER');
  assert.equal(tables.cf_submissions.find((s) => s.cf_submission_id === 105).verdict, 'OK');
});

test('route: a truncated sync window cannot advance past unseen pending submissions', async () => {
  tables.cf_accounts.push({ user_id: ID_A, handle: 'Tourist', last_submission_id: 100 });
  statusList = Array.from({ length: 2000 }, (_, i) => cfSub(2101 - i));
  statusList.push(cfSub(101, { verdict: 'TESTING' }));
  const result = await req('/api/codeforces/sync', { method: 'POST', token: tokenFor(userA), body: {} });
  assert.equal(result.status, 200);
  assert.equal(result.json.truncated, true);
  assert.equal(result.json.lastSubmissionId, 100);
  assert.equal(tables.cf_accounts[0].last_submission_id, 100);
  assert.equal(tables.cf_submissions.length, 2000);
});

test('route: sync with unknown body fields is rejected 400 (strict)', async () => {
  const res = await req('/api/codeforces/sync', {
    method: 'POST',
    token: tokenFor(userA),
    body: { force: true },
  });
  assert.equal(res.status, 400);
});
