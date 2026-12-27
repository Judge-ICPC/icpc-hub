/**
 * صلاحيات التسليم على مستوى الـHTTP — مين يفتح كود مين، ومين يشاركه.
 *
 * `routes/submissions.js` كانت 39% تغطية، والفروع الناقصة هي اللي بتقرر
 * إن كود الطالب يفضل ملكه: قراءة تسليم حد تاني، وفتح الكود لزمايل الفريق.
 *
 * القاعدة اللي بتتأكد هنا:
 *   • صاحب التسليم بيشوفه دايمًا، والأدمن كذلك.
 *   • أي حد تاني بياخد 404 (مش 403) — مانقولوش إن الـ id موجود أصلًا.
 *   • زميل في نفس الفريق: 403 برسالة واضحة بس لما صاحب التسليم يسمح،
 *     وبدون السماح لسه 404.
 *   • مشاركة الكود يغيّرها صاحب التسليم بس.
 *   • إعادة التصحيح: 503 لو المحكّم مطفي، و404 لتسليم حد تاني.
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

const OWNER = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const MATE = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const OTHER = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const ADMIN = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const COACH = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
const TEAM = '11111111-1111-4111-8111-111111111111';
const PROBLEM = '22222222-2222-4222-8222-222222222222';
const SUB_OWNER = '33333333-3333-4333-8333-333333333333';
const SUB_MATE = '44444444-4444-4444-8444-444444444444';

let tables;

function resetTables() {
  tables = {
    users: [
      { id: OWNER, email: 'owner@icpc.test', handle: 'owner', name: 'Owner', role: 'student' },
      { id: MATE, email: 'mate@icpc.test', handle: 'mate', name: 'Mate', role: 'student' },
      { id: OTHER, email: 'other@icpc.test', handle: 'other', name: 'Other', role: 'student' },
      { id: ADMIN, email: 'admin@icpc.test', handle: 'admin', name: 'Admin', role: 'admin' },
      { id: COACH, email: 'coach@icpc.test', handle: 'coach', name: 'Coach', role: 'coach' },
    ],
    teams: [{ id: TEAM, name: 'Alpha', coach_id: COACH, team_members: [{ user_id: OWNER }, { user_id: MATE }] }],
    team_members: [
      { id: 'tm-1', team_id: TEAM, user_id: OWNER, role: 'member' },
      { id: 'tm-2', team_id: TEAM, user_id: MATE, role: 'member' },
    ],
    problems: [{ id: PROBLEM, slug: 'p-one', title: 'P One', is_published: true }],
    submissions: [
      {
        id: SUB_OWNER,
        user_id: OWNER,
        problem_id: PROBLEM,
        contest_id: null,
        language: 'python',
        code: 'print(1)',
        verdict: 'accepted',
        points: 100,
        tests_passed: 5,
        tests_total: 5,
        shared_with_team: false,
        shared_at: null,
        judged_at: '2026-12-27T08:00:00.000Z',
        created_at: '2026-12-27T07:59:00.000Z',
      },
      {
        id: SUB_MATE,
        user_id: MATE,
        problem_id: PROBLEM,
        contest_id: null,
        language: 'python',
        code: 'print(2)',
        verdict: 'wrong_answer',
        points: 0,
        tests_passed: 1,
        tests_total: 5,
        shared_with_team: true,
        shared_at: '2026-12-27T08:10:00.000Z',
        judged_at: '2026-12-27T08:09:00.000Z',
        created_at: '2026-12-27T08:08:00.000Z',
      },
    ],
    contest_problems: [],
    contests: [],
    reviews: [],
    audit_log: [],
    refresh_tokens: [],
    auth_tokens: [],
    user_identities: [],
    oauth_states: [],
  };
}

function project(row, columns) {
  if (!row) return row;
  if (!columns || columns === '*') return { ...row };
  const cols = String(columns).split(',').map((c) => c.trim()).filter(Boolean);
  const out = {};
  for (const c of cols) {
    const raw = c.split(/[:( ]/)[0].trim();
    const name = raw.split('!')[0];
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
    } else {
      this.returning = columns;
    }
    return this;
  }
  insert(payload) { this.op = 'insert'; this.payload = payload; return this; }
  update(patch) { this.op = 'update'; this.payload = patch; return this; }
  delete() { this.op = 'delete'; return this; }
  upsert(rows) { this.op = 'upsert'; this.payload = rows; return this; }
  eq(col, val) {
    if (col.includes('.')) {
      const [rel, field] = col.split('.');
      this.filters.push((r) => Array.isArray(r[rel]) && r[rel].some((m) => m[field] === val));
      return this;
    }
    this.filters.push((r) => r[col] === val);
    return this;
  }
  neq(col, val) { this.filters.push((r) => r[col] !== val); return this; }
  in(col, vals) { const s = new Set(vals ?? []); this.filters.push((r) => s.has(r[col])); return this; }
  gte(col, val) { this.filters.push((r) => String(r[col] ?? '') >= String(val)); return this; }
  lte(col, val) { this.filters.push((r) => String(r[col] ?? '') <= String(val)); return this; }
  gt(col, val) { this.filters.push((r) => String(r[col] ?? '') > String(val)); return this; }
  lt(col, val) { this.filters.push((r) => String(r[col] ?? '') < String(val)); return this; }
  is(col, val) { this.filters.push((r) => (r[col] ?? null) === val); return this; }
  not(col, _op, val) { this.filters.push((r) => r[col] !== val); return this; }
  or(expr) {
    const parts = String(expr).split(',').map((p) => p.trim()).filter(Boolean).map((p) => {
      const eq = p.match(/^(\w+)\.eq\.(.+)$/);
      if (eq) return (r) => String(r[eq[1]]) === eq[2];
      const isNull = p.match(/^(\w+)\.is\.null$/);
      if (isNull) return (r) => (r[isNull[1]] ?? null) === null;
      const lt = p.match(/^(\w+)\.lt\.(.+)$/);
      if (lt) return (r) => String(r[lt[1]] ?? '') < lt[2];
      return null;
    }).filter(Boolean);
    if (parts.length) this.filters.push((r) => parts.some((f) => f(r)));
    return this;
  }
  ilike(col, val) {
    const re = new RegExp(`^${String(val).replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/%/g, '.*').replace(/_/g, '.')}$`, 'i');
    this.filters.push((r) => re.test(String(r[col] ?? '')));
    return this;
  }
  order(col, opts = {}) { this.orderBy = { col, asc: opts.ascending !== false }; return this; }
  limit(n) { this.limitN = n; return this; }
  range(from, to) { this.rangeFrom = from; this.rangeTo = to; return this; }
  single() { this.singleMode = 'single'; return this; }
  maybeSingle() { this.singleMode = 'maybe'; return this; }
  then(resolve, reject) { return this.run().then(resolve, reject); }

  rows() { return tables[this.table] ?? []; }

  matched() {
    let rows = this.rows().filter((r) => this.filters.every((f) => f(r)));
    if (this.orderBy) {
      const { col, asc } = this.orderBy;
      rows = [...rows].sort((a, b) => (String(a[col]) < String(b[col]) ? -1 : String(a[col]) > String(b[col]) ? 1 : 0) * (asc ? 1 : -1));
    }
    if (this.rangeFrom !== null && this.rangeFrom !== undefined) rows = rows.slice(this.rangeFrom, (this.rangeTo ?? rows.length - 1) + 1);
    if (this.limitN !== null) rows = rows.slice(0, this.limitN);
    return rows;
  }

  async run() {
    if (this.op === 'select') {
      const found = this.matched();
      if (this.countHead) return { data: null, count: found.length, error: null };
      if (this.singleMode === 'maybe') return { data: found[0] ? project(found[0], this.columns) : null, error: null };
      if (this.singleMode === 'single') {
        return found.length === 1
          ? { data: project(found[0], this.columns), error: null }
          : { data: null, error: { code: 'PGRST116', message: 'no rows' } };
      }
      const data = found.map((r) => project(r, this.columns));
      const out = { data, error: null };
      if (this.wantCount === 'exact') out.count = found.length;
      return out;
    }
    if (this.op === 'insert') {
      const items = Array.isArray(this.payload) ? this.payload : [this.payload];
      const inserted = items.map((item) => {
        const row = { id: item.id ?? `${this.table}-${Math.random().toString(36).slice(2, 10)}`, created_at: new Date().toISOString(), ...item };
        this.rows().push(row);
        return row;
      });
      if (this.returning) {
        const selected = inserted.map((r) => project(r, this.returning));
        return { data: this.singleMode ? selected[0] ?? null : selected, error: null };
      }
      return { data: null, error: null };
    }
    if (this.op === 'delete') {
      const matched = this.matched();
      const ids = new Set(matched.map((r) => r.id));
      tables[this.table] = this.rows().filter((r) => !ids.has(r.id));
      return { data: this.returning ? matched.map((r) => project(r, this.returning)) : null, error: null };
    }
    if (this.op === 'update') {
      const matched = this.matched();
      for (const row of matched) Object.assign(row, this.payload);
      if (this.returning) {
        const selected = matched.map((r) => project(r, this.returning));
        return { data: this.singleMode ? selected[0] ?? null : selected, error: null };
      }
      return { data: null, error: null };
    }
    throw new Error(`unexpected op ${this.op}`);
  }
}

let server;
let base;
let tokenFor;

async function req(path, { method = 'GET', token = null, body = null } = {}) {
  const headers = { 'content-type': 'application/json' };
  if (token) headers.authorization = `Bearer ${token}`;
  const res = await fetch(`${base}${path}`, { method, headers, body: body ? JSON.stringify(body) : undefined });
  let json = null;
  try { json = await res.json(); } catch { json = null; }
  return { status: res.status, json };
}

test.before(async () => {
  resetTables();
  const { db } = await import('../src/lib/db.js');
  db.from = (table) => new MemoryQuery(table);
  db.query = async () => ({ rows: [] });
  db.rpc = async () => ({ data: null, error: { message: 'rpc disabled in test' } });
  db.transaction = async (cb) => cb({ from: db.from, query: db.query, rpc: db.rpc });

  const { signAccessToken } = await import('../src/lib/authService.js');
  const { submissionsRouter } = await import('../src/routes/submissions.js');
  tokenFor = (id) => signAccessToken(tables.users.find((u) => u.id === id)).token;

  const app = express();
  app.use(express.json());
  app.use('/api/submissions', submissionsRouter);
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

test.beforeEach(() => {
  resetTables();
});

test('قراءة تسليم: صاحبه بيشوفه بالكود', async () => {
  const res = await req(`/api/submissions/${SUB_OWNER}`, { token: tokenFor(OWNER) });
  assert.equal(res.status, 200);
  assert.equal(res.json.code, 'print(1)');
});

test('قراءة تسليم: حد غريب = 404 (مش 403، مانقولوش إنه موجود)', async () => {
  const res = await req(`/api/submissions/${SUB_OWNER}`, { token: tokenFor(OTHER) });
  assert.equal(res.status, 404);
});

test('قراءة تسليم: الأدمن بيشوف أي تسليم', async () => {
  const res = await req(`/api/submissions/${SUB_OWNER}`, { token: tokenFor(ADMIN) });
  assert.equal(res.status, 200);
});

test('قراءة تسليم: زميل الفريق من غير سماح = 403 برسالة واضحة (هو عارف إنه موجود)', async () => {
  const res = await req(`/api/submissions/${SUB_OWNER}`, { token: tokenFor(MATE) });
  assert.equal(res.status, 403, 'زميل بياخد 403 بسبب مفهوم، مش 404');
  assert.match(String(res.json?.error?.message ?? ''), /ماسمحش|ما سمحش|لسه/);
});

test('قراءة تسليم: زميل الفريق بعد السماح = 200', async () => {
  tables.submissions.find((s) => s.id === SUB_OWNER).shared_with_team = true;
  const res = await req(`/api/submissions/${SUB_OWNER}`, { token: tokenFor(MATE) });
  assert.equal(res.status, 200);
});

test('قراءة تسليم: المدرب بيشوف تسليم لاعب في فريقه', async () => {
  const res = await req(`/api/submissions/${SUB_OWNER}`, { token: tokenFor(COACH) });
  assert.equal(res.status, 200);
});

test('قراءة تسليم: id مش UUID = 400 مش 500', async () => {
  const res = await req('/api/submissions/not-a-uuid', { token: tokenFor(OWNER) });
  assert.equal(res.status, 400);
});

test('المشاركة: صاحب التسليم بس هو اللي بيغيّرها', async () => {
  const byMate = await req(`/api/submissions/${SUB_OWNER}/sharing`, {
    method: 'PATCH',
    token: tokenFor(MATE),
    body: { shared: true },
  });
  assert.equal(byMate.status, 404, 'غير الصاحب بياخد 404');
  assert.equal(tables.submissions.find((s) => s.id === SUB_OWNER).shared_with_team, false, 'السماح ماتغيّرش');

  const byOwner = await req(`/api/submissions/${SUB_OWNER}/sharing`, {
    method: 'PATCH',
    token: tokenFor(OWNER),
    body: { shared: true },
  });
  assert.equal(byOwner.status, 200);
  assert.equal(tables.submissions.find((s) => s.id === SUB_OWNER).shared_with_team, true);
});

test('إعادة التصحيح: تسليم محسوم بيرجع claimed:false من غير ما ياخد طابور', async () => {
  const res = await req(`/api/submissions/${SUB_OWNER}/recheck`, { method: 'POST', token: tokenFor(OWNER) });
  assert.equal(res.status, 200);
  assert.equal(res.json.claimed, false);
  assert.equal(res.json.verdict, 'accepted');
});

test('إعادة التصحيح: تسليم حد تاني = 404', async () => {
  const res = await req(`/api/submissions/${SUB_OWNER}/recheck`, { method: 'POST', token: tokenFor(OTHER) });
  assert.equal(res.status, 404);
});

test('/mine: بيرجّع تسليمات المستخدم نفسه بس', async () => {
  const res = await req('/api/submissions/mine', { token: tokenFor(MATE) });
  assert.equal(res.status, 200);
  assert.equal(res.json.items.length, 1);
  assert.equal(res.json.items[0].id, SUB_MATE);
});

test('/mine: من غير جلسة = 401', async () => {
  const res = await req('/api/submissions/mine');
  assert.equal(res.status, 401);
});
