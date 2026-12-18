/**
 * Regression: the contest scoreboard 500s for signed-in viewers.
 *
 * dfbc9f7 moved `myTeamId` inside the `remember(...)` callback (it needs the
 * `members` rows the callback loads) but the `me` decoration after the cache
 * still reads it. `const` is block-scoped, so with a session the outer
 * reference throws ReferenceError -> 500.
 *
 * Guests never reach it: `req.user && (...)` short-circuits first, which is
 * why the existing guest-only route tests never saw this.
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

const ID_TEAM = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const ID_MEMBER = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const ID_SOLO = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const CONTEST = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const PROBLEM = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';

const past = new Date(Date.now() - 3600 * 1000).toISOString();
const future = new Date(Date.now() + 3600 * 1000).toISOString();

const tables = {
  users: [
    { id: ID_MEMBER, email: 'member@icpc.test', handle: 'member', name: 'Member', role: 'student', created_at: '2026-01-01T00:00:00.000Z' },
    { id: ID_SOLO, email: 'solo@icpc.test', handle: 'solo', name: 'Solo', role: 'student', created_at: '2026-01-01T00:00:00.000Z' },
  ],
  contests: [
    { id: CONTEST, slug: 'c1', name: 'Contest 1', start_time: past, end_time: future, freeze_minutes: 0, is_public: true, created_by: null, team_id: null },
  ],
  contest_problems: [{ contest_id: CONTEST, problem_id: PROBLEM, code: 'A', ordinal: 1 }],
  teams: [{ id: ID_TEAM, name: 'Team One', university: null, coach_id: ID_MEMBER, created_at: '2026-01-01T00:00:00.000Z' }],
  team_members: [{ team_id: ID_TEAM, user_id: ID_MEMBER, role: 'captain' }],
  submissions: [
    { id: 's1', user_id: ID_MEMBER, problem_id: PROBLEM, contest_id: CONTEST, verdict: 'accepted', created_at: past, points: 100 },
    { id: 's2', user_id: ID_SOLO, problem_id: PROBLEM, contest_id: CONTEST, verdict: 'wrong_answer', created_at: past, points: 0 },
  ],
  problems: [{ id: PROBLEM, slug: 'p1', title: 'P1', topic: 'math', difficulty: 'easy', points: 100 }],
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
    this.rangeFrom = null;
    this.rangeTo = null;
    this.singleMode = null;
    this.countHead = false;
    this.wantCount = null;
  }
  select(columns = '*', options = {}) {
    if (this.op === 'select') {
      this.columns = columns;
      if (options?.head) this.countHead = true;
      if (options?.count) this.wantCount = options.count;
    } else this.returning = columns;
    return this;
  }
  insert(p) { this.op = 'insert'; this.payload = p; return this; }
  update(p) { this.op = 'update'; this.payload = p; return this; }
  delete() { this.op = 'delete'; return this; }
  upsert(p) { this.op = 'upsert'; this.payload = p; return this; }
  eq(c, v) { this.filters.push((r) => r[c] === v); return this; }
  neq(c, v) { this.filters.push((r) => r[c] !== v); return this; }
  gt(c, v) { this.filters.push((r) => r[c] > v); return this; }
  gte(c, v) { this.filters.push((r) => r[c] >= v); return this; }
  lt(c, v) { this.filters.push((r) => r[c] < v); return this; }
  lte(c, v) { this.filters.push((r) => r[c] <= v); return this; }
  is(c, v) { this.filters.push((r) => (r[c] ?? null) === v); return this; }
  not(c, _o, v) { this.filters.push((r) => r[c] !== v); return this; }
  in(c, vals) { const s = new Set(vals ?? []); this.filters.push((r) => s.has(r[c])); return this; }
  ilike(c, v) {
    const re = new RegExp(`^${String(v).replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/%/g, '.*').replace(/_/g, '.')}$`, 'i');
    this.filters.push((r) => re.test(String(r[c] ?? '')));
    return this;
  }
  like(c, v) {
    const re = new RegExp(`^${String(v).replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/%/g, '.*').replace(/_/g, '.')}$`);
    this.filters.push((r) => re.test(String(r[c] ?? '')));
    return this;
  }
  or(expr) {
    const parts = String(expr).split(',').map((p) => p.trim()).filter(Boolean).map((p) => {
      const m = p.match(/^(\w+)\.eq\.(.+)$/);
      return m ? (r) => String(r[m[1]]) === m[2] : null;
    }).filter(Boolean);
    if (parts.length) this.filters.push((r) => parts.some((f) => f(r)));
    return this;
  }
  order(c, o = {}) { this.orderBy.push({ col: c, asc: o.ascending !== false }); return this; }
  limit(n) { this.limitN = n; return this; }
  range(f, t) { this.rangeFrom = f; this.rangeTo = t; return this; }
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
    if (this.rangeFrom !== null) rows = rows.slice(this.rangeFrom, this.rangeTo + 1);
    if (this.limitN !== null) rows = rows.slice(0, this.limitN);
    return rows;
  }
  async run() {
    if (this.op === 'select') {
      const found = this.matched();
      if (this.countHead) return { data: null, count: found.length, error: null };
      if (this.singleMode === 'maybe') return { data: found[0] ? project(found[0], this.columns) : null, error: null };
      if (this.singleMode === 'single') return found.length === 1
        ? { data: project(found[0], this.columns), error: null }
        : { data: null, error: { code: 'PGRST116', message: 'no rows' } };
      const data = found.map((r) => project(r, this.columns));
      const out = { data, error: null };
      if (this.wantCount === 'exact') out.count = found.length;
      return out;
    }
    if (this.op === 'insert') {
      const items = Array.isArray(this.payload) ? this.payload : [this.payload];
      const inserted = items.map((item) => {
        const row = { id: item.id ?? `row-${Math.random().toString(36).slice(2, 10)}`, ...item };
        this.rows().push(row);
        return row;
      });
      return { data: inserted, error: null };
    }
    if (this.op === 'update') {
      const found = this.rows().filter((r) => this.filters.every((f) => f(r)));
      for (const row of found) Object.assign(row, this.payload);
      return { data: found, error: null };
    }
    if (this.op === 'delete') {
      const found = this.rows().filter((r) => this.filters.every((f) => f(r)));
      const set = new Set(found);
      tables[this.table] = this.rows().filter((r) => !set.has(r));
      return { data: found, error: null };
    }
    throw new Error(`unexpected op ${this.op}`);
  }
}

let server;
let base;

test.before(async () => {
  const { db } = await import('../src/lib/db.js');
  db.from = (table) => new MemoryQuery(table);
  db.query = async () => ({ rows: [] });
  db.rpc = async () => ({ data: null, error: { message: 'rpc disabled in test' } });
  db.transaction = async (cb) => cb({ from: db.from, query: db.query, rpc: db.rpc });

  const { signAccessToken } = await import('../src/lib/authService.js');
  const { contestsRouter } = await import('../src/routes/contests.js');
  globalThis.__sign = signAccessToken;

  const app = express();
  app.use(express.json());
  app.use('/api/contests', contestsRouter);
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

async function req(path, { method = 'GET', token = null } = {}) {
  const headers = { 'content-type': 'application/json' };
  if (token) headers.authorization = `Bearer ${token}`;
  const res = await fetch(`${base}${path}`, { method, headers });
  let json = null;
  try { json = await res.json(); } catch { json = null; }
  return { status: res.status, json };
}

const tokenFor = (user) => globalThis.__sign({ id: user.id, email: user.email }).token;

test('guest scoreboard still works (positive control for the route itself)', async () => {
  const { clearMicroCache } = await import('../src/lib/microCache.js');
  clearMicroCache();
  const res = await req('/api/contests/c1/scoreboard');
  assert.equal(res.status, 200, `guest should get the table, got ${res.status} ${JSON.stringify(res.json)}`);
  assert.ok(Array.isArray(res.json?.rows), 'rows present');
});

test('signed-in scoreboard marks the viewer row instead of 500ing', async () => {
  const { clearMicroCache } = await import('../src/lib/microCache.js');
  clearMicroCache();
  const token = tokenFor(tables.users[0]);
  const res = await req('/api/contests/c1/scoreboard', { token });
  assert.equal(res.status, 200, `signed-in viewer got ${res.status}: ${JSON.stringify(res.json?.error ?? res.json)}`);
  const rows = res.json?.rows ?? [];
  const mine = rows.filter((r) => r.me === true);
  assert.equal(mine.length, 1, `expected exactly one me row, got ${mine.length}`);
});

test('signed-in solo participant gets their row marked too', async () => {
  const { clearMicroCache } = await import('../src/lib/microCache.js');
  clearMicroCache();
  const token = tokenFor(tables.users[1]);
  const res = await req('/api/contests/c1/scoreboard', { token });
  assert.equal(res.status, 200, `solo viewer got ${res.status}: ${JSON.stringify(res.json?.error ?? res.json)}`);
  const rows = res.json?.rows ?? [];
  const mine = rows.filter((r) => r.me === true);
  assert.equal(mine.length, 1, `expected exactly one me row for the solo, got ${mine.length}`);
});

test('security: guest scoreboard rows carry no team_id/key identifiers', async () => {
  const { clearMicroCache } = await import('../src/lib/microCache.js');
  clearMicroCache();
  const res = await req('/api/contests/c1/scoreboard');
  assert.equal(res.status, 200);
  for (const row of res.json.rows ?? []) {
    assert.ok(!('team_id' in row), 'guest row leaked team_id');
    assert.ok(!('key' in row), 'guest row leaked key');
  }
});

test('security: scoreboard response contains no emails or password hashes', async () => {
  const { clearMicroCache } = await import('../src/lib/microCache.js');
  clearMicroCache();
  const token = tokenFor(tables.users[0]);
  const res = await req('/api/contests/c1/scoreboard', { token });
  assert.equal(res.status, 200);
  const text = JSON.stringify(res.json);
  assert.ok(!text.includes('@icpc.test'), 'email leaked in scoreboard response');
  assert.ok(!text.includes('password_hash'), 'password_hash leaked in scoreboard response');
});

test('security: private contest scoreboard is 404 for guest and non-member, 200 for creator', async () => {
  const { clearMicroCache } = await import('../src/lib/microCache.js');
  clearMicroCache();
  const PRIV_ID = 'ffffffff-ffff-4fff-8fff-ffffffffffff';
  tables.contests.push({
    id: PRIV_ID, slug: 'priv1', name: 'Private 1', start_time: past, end_time: future,
    freeze_minutes: 0, is_public: false, created_by: ID_MEMBER, team_id: null,
  });
  tables.contest_problems.push({ contest_id: PRIV_ID, problem_id: PROBLEM, code: 'A', ordinal: 1 });
  try {
    const guest = await req('/api/contests/priv1/scoreboard');
    assert.equal(guest.status, 404, `guest got ${guest.status} on private scoreboard`);
    const outsider = await req('/api/contests/priv1/scoreboard', { token: tokenFor(tables.users[1]) });
    assert.equal(outsider.status, 404, `non-member got ${outsider.status} on private scoreboard`);
    const creator = await req('/api/contests/priv1/scoreboard', { token: tokenFor(tables.users[0]) });
    assert.equal(creator.status, 200, `creator got ${creator.status} on own private scoreboard`);
    const detailOutsider = await req('/api/contests/priv1', { token: tokenFor(tables.users[1]) });
    assert.equal(detailOutsider.status, 404, `non-member got ${detailOutsider.status} on private contest detail`);
  } finally {
    tables.contests = tables.contests.filter((c) => c.slug !== 'priv1');
    tables.contest_problems = tables.contest_problems.filter((l) => l.contest_id !== PRIV_ID);
  }
});
