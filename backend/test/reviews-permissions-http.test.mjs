/**
 * صلاحيات مراجعات الحلول على مستوى الـHTTP — مين يراجع حل مين، ومين يقرا المراجعات.
 *
 * `routes/reviews.js` كانت 63% تغطية، والناقص هو المسارين اللي بيقرروا
 * ملكية الكود: قراءة مراجعات تسليم، وكتابة مراجعة عليه. القاعدة (نفس
 * lib/submissionAccess.js وRLS): المراجعة لزمايل الفريق بس وبعد ما صاحب
 * التسليم يسمح، وممنوع تراجع حل نفسك، والغريب بياخد 404 مش 403 عشان
 * ما نأكدش إن الـ id موجود.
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
  const { reviewsRouter } = await import('../src/routes/reviews.js');
  tokenFor = (id) => signAccessToken(tables.users.find((u) => u.id === id)).token;

  const app = express();
  app.use(express.json());
  app.use('/api/reviews', reviewsRouter);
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

test('قراءة المراجعات: صاحب التسليم بيشوف مراجعاته', async () => {
  tables.reviews.push({
    id: 'review-1', submission_id: SUB_OWNER, reviewer_id: MATE, comment: 'حل نضيف', rating: 5,
    created_at: '2026-12-27T09:00:00.000Z',
  });
  const res = await req(`/api/reviews?submission_id=${SUB_OWNER}`, { token: tokenFor(OWNER) });
  assert.equal(res.status, 200);
  assert.equal(res.json.items.length, 1);
  assert.equal(res.json.items[0].comment, 'حل نضيف');
});

test('قراءة المراجعات: حد غريب على تسليم مش متشارك = 404 (مفيش تأكيد وجود)', async () => {
  const res = await req(`/api/reviews?submission_id=${SUB_OWNER}`, { token: tokenFor(OTHER) });
  assert.equal(res.status, 404);
});

test('قراءة المراجعات: زميل الفريق قبل السماح = 403 برسالة واضحة', async () => {
  const res = await req(`/api/reviews?submission_id=${SUB_OWNER}`, { token: tokenFor(MATE) });
  assert.equal(res.status, 403);
  assert.match(String(res.json?.error?.message ?? ''), /ماسمحش|ما سمحش|لسه/);
});

test('قراءة المراجعات: زميل الفريق بعد السماح = 200', async () => {
  tables.submissions.find((s) => s.id === SUB_OWNER).shared_with_team = true;
  const res = await req(`/api/reviews?submission_id=${SUB_OWNER}`, { token: tokenFor(MATE) });
  assert.equal(res.status, 200);
});

test('قراءة المراجعات: الأدمن والمدرب بيشوفوا', async () => {
  const admin = await req(`/api/reviews?submission_id=${SUB_OWNER}`, { token: tokenFor(ADMIN) });
  assert.equal(admin.status, 200);
  const coach = await req(`/api/reviews?submission_id=${SUB_OWNER}`, { token: tokenFor(COACH) });
  assert.equal(coach.status, 200);
});

test('قراءة المراجعات: من غير submission_id أو بصيغة غلط = 400 مش 500', async () => {
  const missing = await req('/api/reviews', { token: tokenFor(OWNER) });
  assert.equal(missing.status, 400);
  const bad = await req('/api/reviews?submission_id=not-a-uuid', { token: tokenFor(OWNER) });
  assert.equal(bad.status, 400);
});

test('قراءة المراجعات: من غير جلسة = 401', async () => {
  const res = await req(`/api/reviews?submission_id=${SUB_OWNER}`);
  assert.equal(res.status, 401);
});

test('كتابة مراجعة: على حل نفسك = 403 ومفيش صف بيتكتب', async () => {
  const res = await req('/api/reviews', {
    method: 'POST', token: tokenFor(OWNER),
    body: { submission_id: SUB_OWNER, comment: 'أنا راجع نفسي', rating: 5 },
  });
  assert.equal(res.status, 403);
  assert.match(String(res.json?.error?.message ?? ''), /نفسك/);
  assert.equal(tables.reviews.length, 0);
});

test('كتابة مراجعة: على حل حد بره الفريق = 403 ومفيش صف', async () => {
  const res = await req('/api/reviews', {
    method: 'POST', token: tokenFor(OTHER),
    body: { submission_id: SUB_OWNER, comment: 'مراجعة من بره', rating: 3 },
  });
  assert.equal(res.status, 403);
  assert.equal(tables.reviews.length, 0);
});

test('كتابة مراجعة: زميل الفريق قبل السماح = 403 برسالة السماح', async () => {
  const res = await req('/api/reviews', {
    method: 'POST', token: tokenFor(MATE),
    body: { submission_id: SUB_OWNER, comment: 'مراجعة قبل السماح', rating: 4 },
  });
  assert.equal(res.status, 403);
  assert.match(String(res.json?.error?.message ?? ''), /ماسمحش|ما سمحش|لسه/);
  assert.equal(tables.reviews.length, 0);
});

test('كتابة مراجعة: زميل بعد السماح = 201 والصف بيتسجّل باسمه', async () => {
  tables.submissions.find((s) => s.id === SUB_OWNER).shared_with_team = true;
  const res = await req('/api/reviews', {
    method: 'POST', token: tokenFor(MATE),
    body: { submission_id: SUB_OWNER, comment: '  كود مرتب  ', rating: 4 },
  });
  assert.equal(res.status, 201);
  const row = tables.reviews[0];
  assert.equal(row.reviewer_id, MATE);
  assert.equal(row.submission_id, SUB_OWNER);
  assert.equal(row.comment, 'كود مرتب');
  assert.equal(row.rating, 4);
});

test('كتابة مراجعة: مراجعة تانية على نفس التسليم = 409', async () => {
  tables.submissions.find((s) => s.id === SUB_OWNER).shared_with_team = true;
  const { db } = await import('../src/lib/db.js');
  const realFrom = db.from;
  // القيد الفريد (submission_id, reviewer_id) مش موجود في العميل المزيّف،
  // فبنجبر الإدخال يرجّع نفس كود Postgres اللي بيطلع في الحقيقة.
  db.from = (table) => {
    const query = realFrom(table);
    if (table !== 'reviews') return query;
    return new Proxy(query, {
      get(target, prop) {
        if (prop === 'insert') {
          return () => ({ select: () => ({ single: async () => ({ data: null, error: { code: '23505' } }) }) });
        }
        const value = target[prop];
        return typeof value === 'function' ? value.bind(target) : value;
      },
    });
  };
  try {
    const res = await req('/api/reviews', {
      method: 'POST', token: tokenFor(MATE),
      body: { submission_id: SUB_OWNER, comment: 'مراجعة تانية', rating: 2 },
    });
    assert.equal(res.status, 409);
    assert.match(String(res.json?.error?.message ?? ''), /قبل كده|قبل كدة/);
    assert.equal(tables.reviews.length, 0);
  } finally {
    db.from = realFrom;
  }
});

test('كتابة مراجعة: rating بره 1..5 أو تعليق فاضي = 400', async () => {
  tables.submissions.find((s) => s.id === SUB_OWNER).shared_with_team = true;
  const badRating = await req('/api/reviews', {
    method: 'POST', token: tokenFor(MATE),
    body: { submission_id: SUB_OWNER, comment: 'تمام', rating: 9 },
  });
  assert.equal(badRating.status, 400);
  const emptyComment = await req('/api/reviews', {
    method: 'POST', token: tokenFor(MATE),
    body: { submission_id: SUB_OWNER, comment: '   ', rating: 4 },
  });
  assert.equal(emptyComment.status, 400);
  const notUuid = await req('/api/reviews', {
    method: 'POST', token: tokenFor(MATE),
    body: { submission_id: 'nope', comment: 'تمام', rating: 4 },
  });
  assert.equal(notUuid.status, 400);
  assert.equal(tables.reviews.length, 0);
});

test('كتابة مراجعة: من غير جلسة = 401', async () => {
  const res = await req('/api/reviews', {
    method: 'POST', body: { submission_id: SUB_OWNER, comment: 'x', rating: 4 },
  });
  assert.equal(res.status, 401);
  assert.equal(tables.reviews.length, 0);
});
