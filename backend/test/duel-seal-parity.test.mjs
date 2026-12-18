/**
 * Parity check for the contest seal on the duel creation path.
 *
 * contestSeal.js states the rule: a problem tied to a contest that has not
 * started is sealed for anyone except admins, "on every route that reaches it
 * (bank, problem page, contest page, hints, samples, and any other route that
 * reads the problem)". Team contests are the exception — sealed only for that
 * team's members (sealedProblemIdsForViewer).
 *
 * `loadSealedProblemIds(db)` needs `userId` to know the viewer's teams. The
 * duel creation call site omitted it, so the viewer-team set was always empty
 * and the `!contest.team_id || teams.has(...)` filter dropped every team
 * contest — the seal silently never applied there.
 *
 * This mounts the real duels router over an in-memory database.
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

const ID_MEMBER = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const ID_COACH = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const TEAM = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const PROBLEM = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const GLOBAL_CONTEST = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
const GLOBAL_PROBLEM = 'ffffffff-ffff-4fff-8fff-ffffffffffff';
const TEAM_CONTEST = '12121212-1212-4121-8121-121212121212';

const future = new Date(Date.now() + 3600 * 1000).toISOString();

const tables = {
  users: [
    { id: ID_MEMBER, email: 'member@icpc.test', handle: 'member', name: 'Member', role: 'student', created_at: '2026-01-01T00:00:00.000Z' },
    { id: ID_COACH, email: 'coach@icpc.test', handle: 'coach', name: 'Coach', role: 'coach', created_at: '2026-01-01T00:00:00.000Z' },
  ],
  teams: [{ id: TEAM, name: 'Team One', coach_id: ID_COACH, created_at: '2026-01-01T00:00:00.000Z' }],
  team_members: [{ team_id: TEAM, user_id: ID_MEMBER, role: 'member' }],
  problems: [
    { id: PROBLEM, slug: 'team-future', title: 'Team Future Problem', difficulty: 'easy', points: 100, is_published: true },
    { id: GLOBAL_PROBLEM, slug: 'global-future', title: 'Global Future Problem', difficulty: 'easy', points: 100, is_published: true },
  ],
  contests: [
    // A team contest that has not started: sealed for that team's members only.
    { id: TEAM_CONTEST, slug: 'team-1', name: 'Team Contest', start_time: future, end_time: future, team_id: TEAM, is_public: false, created_by: ID_COACH },
    // A platform-wide contest that has not started: sealed for everyone.
    { id: GLOBAL_CONTEST, slug: 'global-1', name: 'Global Contest', start_time: future, end_time: future, team_id: null, is_public: false, created_by: ID_COACH },
  ],
  contest_problems: [
    { contest_id: TEAM_CONTEST, problem_id: PROBLEM, code: 'A', ordinal: 1 },
    { contest_id: GLOBAL_CONTEST, problem_id: GLOBAL_PROBLEM, code: 'A', ordinal: 1 },
  ],
  submissions: [],
  duels: [],
  posts: [],
  audit_log: [],
};

const clone = (v) => (v === undefined ? v : JSON.parse(JSON.stringify(v)));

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
    this.orderBy = null;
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
  order(c, o = {}) { this.orderBy = { col: c, asc: o.ascending !== false }; return this; }
  limit(n) { this.limitN = n; return this; }
  range(f, t) { this.rangeFrom = f; this.rangeTo = t; return this; }
  single() { this.singleMode = 'single'; return this; }
  maybeSingle() { this.singleMode = 'maybe'; return this; }
  then(res, rej) { return this.run().then(res, rej); }
  rows() { return tables[this.table] ?? []; }
  matched() {
    let rows = this.rows().filter((r) => this.filters.every((f) => f(r)));
    if (this.orderBy) {
      const { col, asc } = this.orderBy;
      rows = [...rows].sort((a, b) => (String(a[col]) < String(b[col]) ? -1 : String(a[col]) > String(b[col]) ? 1 : 0) * (asc ? 1 : -1));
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
        const row = { id: item.id ?? `${this.table}-${Math.random().toString(36).slice(2, 10)}`, created_at: item.created_at ?? new Date().toISOString(), ...item };
        this.rows().push(row);
        return row;
      });
      const selected = this.returning ? inserted.map((r) => project(r, this.returning)) : null;
      if (this.singleMode === 'single') return { data: selected?.[0] ?? inserted[0], error: null };
      return { data: selected ?? inserted, error: null };
    }
    if (this.op === 'update') {
      const found = this.rows().filter((r) => this.filters.every((f) => f(r)));
      for (const row of found) Object.assign(row, this.payload);
      const selected = this.returning ? found.map((r) => project(r, this.returning)) : null;
      return { data: selected ?? found, error: null };
    }
    if (this.op === 'delete') {
      const found = this.rows().filter((r) => this.filters.every((f) => f(r)));
      const ids = new Set(found);
      tables[this.table] = this.rows().filter((r) => !ids.has(r));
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
  const { duelsRouter } = await import('../src/routes/duels.js');
  globalThis.__sign = signAccessToken;

  const app = express();
  app.use(express.json());
  app.use('/api/duels', duelsRouter);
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

async function req(path, { method = 'GET', token = null, body = null } = {}) {
  const headers = { 'content-type': 'application/json' };
  if (token) headers.authorization = `Bearer ${token}`;
  const res = await fetch(`${base}${path}`, { method, headers, body: body ? JSON.stringify(body) : undefined });
  let json = null;
  try { json = await res.json(); } catch { json = null; }
  return { status: res.status, json };
}

const tokenFor = (user) => globalThis.__sign({ id: user.id, email: user.email }).token;

test('duel creation is refused on a team-contest problem sealed for that member', async () => {
  const token = tokenFor(tables.users[0]);
  const res = await req('/api/duels', { method: 'POST', token, body: { problem_id: PROBLEM } });
  assert.equal(res.status, 403, `expected the seal to block duel creation, got ${res.status} ${JSON.stringify(res.json)}`);
  assert.equal(tables.duels.length, 0, 'no duel row created on a sealed problem');
});

test('duel creation is refused on a platform contest problem sealed for everyone', async () => {
  const token = tokenFor(tables.users[0]);
  const res = await req('/api/duels', { method: 'POST', token, body: { problem_id: GLOBAL_PROBLEM } });
  assert.equal(res.status, 403, `expected 403, got ${res.status}`);
  assert.equal(tables.duels.length, 0);
});

test('positive control: a coach (exempt from the team seal) still creates a duel on the same problem', async () => {
  // The seed data is only as good as this control: if the route were simply
  // broken, the two negatives above would pass for the wrong reason.
  const token = tokenFor(tables.users[1]);
  const res = await req('/api/duels', { method: 'POST', token, body: { problem_id: PROBLEM } });
  assert.equal(res.status, 201, `expected the coach to bypass the team seal, got ${res.status} ${JSON.stringify(res.json)}`);
});
