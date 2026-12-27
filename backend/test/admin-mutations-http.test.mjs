/**
 * تعديلات الأدمن على مستوى الـHTTP — إيه اللي بيتغيّر فعلًا وإيه اللي بيتسجّل.
 *
 * المسارات دي هي اللي بتعدّل داتا حقيقية: نشر مسألة، مسح فريق (بمسابقاته)،
 * وتقارير النزاهة. الـ401/403 متغطية في admin-permissions؛ هنا بنتأكد من
 * الحاجات اللي بتوجع لو غلطت: التعديل مايلمسش حقول تانية، مسح فريق من غير
 * force بيترفض، وكل تعديل بيسيب سطر في audit_log.
 *
 * وأهم تأكيد أمني: تقرير النزاهة بيرجّع معرّفات وتسليمات ميتاداتا بس —
 * **كود الطالب مايطلعش منه أبدًا**، مهما كان التشابه عالي.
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
  const { adminRouter } = await import('../src/routes/admin.js');
  tokenFor = (id) => signAccessToken(tables.users.find((u) => u.id === id)).token;

  const app = express();
  app.use(express.json());
  app.use('/api/admin', adminRouter);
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


const CONTEST = '55555555-5555-4555-8555-555555555555';
const PROBLEM2 = '66666666-6666-4666-8666-666666666666';
const SECRET_CODE = 'print("SECRET_SOURCE_MARKER")';

/** بيانات إدارية فوق اللي في الهارنس: مسألتين، مسابقة، تسليمات مسابقة. */
function seedAdmin() {
  tables.problems.push({
    id: PROBLEM2, slug: 'p-two', title: 'P Two', topic: 'dp', difficulty: 'Hard',
    points: 300, is_published: false, created_at: '2026-12-20T10:00:00.000Z',
    statement_ar: 'مسألة مسودة للاختبار', updated_at: '2026-12-20T10:00:00.000Z',
  });
  tables.problem_tests = [
    { id: 't-1', problem_id: PROBLEM, ordinal: 1, input: '1', expected_output: '1', is_sample: true },
    { id: 't-2', problem_id: PROBLEM, ordinal: 2, input: '2', expected_output: '2', is_sample: false },
  ];
  tables.problem_hints = [
    { id: 'h-1', problem_id: PROBLEM, level: 1, title: 'تلميح', text: 'نص', penalty_pct: 10 },
  ];
  tables.contests.push({
    id: CONTEST, team_id: TEAM, slug: 'c-one', name: 'C One',
    start_time: '2026-12-27T06:00:00.000Z', end_time: '2026-12-27T11:00:00.000Z',
    freeze_minutes: 0, is_public: true, created_at: '2026-12-26T00:00:00.000Z',
  });
  tables.contest_problems.push({ id: 'cp-1', contest_id: CONTEST, problem_id: PROBLEM, code: 'A', ordinal: 1 });
  tables.submissions.push(
    {
      id: '77777777-7777-4777-8777-777777777777', user_id: OWNER, problem_id: PROBLEM, contest_id: CONTEST,
      language: 'python', code: SECRET_CODE, verdict: 'accepted', points: 100, tests_passed: 5, tests_total: 5,
      shared_with_team: false, judged_at: '2026-12-27T06:10:00.000Z', created_at: '2026-12-27T06:09:00.000Z',
      client_ip: '10.0.0.1',
    },
    {
      id: '88888888-8888-4888-8888-888888888888', user_id: OWNER, problem_id: PROBLEM, contest_id: CONTEST,
      language: 'python', code: SECRET_CODE, verdict: 'accepted', points: 100, tests_passed: 5, tests_total: 5,
      shared_with_team: false, judged_at: '2026-12-27T06:20:00.000Z', created_at: '2026-12-27T06:19:00.000Z',
      client_ip: '10.0.0.1',
    },
  );
}

test.beforeEach(() => {
  resetTables();
  seedAdmin();
});

test('نشر مسألة: بيتغيّر is_published بس، وبيتسجّل في audit_log', async () => {
  const before = { ...tables.problems.find((p) => p.id === PROBLEM2) };
  const res = await req(`/api/admin/problems/${PROBLEM2}`, {
    method: 'PATCH', token: tokenFor(ADMIN), body: { is_published: true },
  });
  assert.equal(res.status, 200);
  assert.equal(res.json.problem.is_published, true);

  const after = tables.problems.find((p) => p.id === PROBLEM2);
  assert.equal(after.title, before.title, 'العنوان مايتغيرش');
  assert.equal(after.points, before.points, 'النقاط مايتغيروش');
  assert.equal(after.statement_ar, before.statement_ar, 'نص المسألة مايتغيرش');
  assert.equal(after.is_published, true);

  const entry = tables.audit_log.find((row) => row.action === 'admin.problem_published');
  assert.ok(entry, 'لازم سطر audit للنشر');
  assert.equal(entry.target, PROBLEM2);
  assert.equal(entry.user_id, ADMIN);
});

test('نشر مسألة: تعديل من غير أي حقل = 400 مش تعديل فاضي', async () => {
  const res = await req(`/api/admin/problems/${PROBLEM2}`, { method: 'PATCH', token: tokenFor(ADMIN), body: {} });
  assert.equal(res.status, 400);
  assert.equal(tables.problems.find((p) => p.id === PROBLEM2).is_published, false);
});

test('نشر مسألة: مسألة مش موجودة = 404، وid مش UUID = 400', async () => {
  const missing = await req('/api/admin/problems/99999999-9999-4999-8999-999999999999', {
    method: 'PATCH', token: tokenFor(ADMIN), body: { is_published: true },
  });
  assert.equal(missing.status, 404);
  const bad = await req('/api/admin/problems/not-a-uuid', {
    method: 'PATCH', token: tokenFor(ADMIN), body: { is_published: true },
  });
  assert.equal(bad.status, 400);
});

test('تفاصيل مسألة للأدمن: اختباراتها وتلميحاتها هي بس', async () => {
  const res = await req(`/api/admin/problems/${PROBLEM}`, { token: tokenFor(ADMIN) });
  assert.equal(res.status, 200);
  assert.equal(res.json.tests.length, 2);
  assert.equal(res.json.hints.length, 1);
  assert.ok(res.json.tests.every((t) => t.problem_id === undefined || t.problem_id === PROBLEM));
});

test('قائمة المسائل: العدّادات بتفرّق المنشور عن المسودة', async () => {
  const res = await req('/api/admin/problems', { token: tokenFor(ADMIN) });
  assert.equal(res.status, 200);
  assert.equal(res.json.totals.problems, 2);
  assert.equal(res.json.totals.published, 1);
  assert.equal(res.json.totals.drafts, 1);
  assert.equal(res.json.totals.tests, 2);
});

test('مسح فريق عليه مسابقة: من غير force = 409 والفريق بيفضل', async () => {
  const res = await req(`/api/admin/teams/${TEAM}`, { method: 'DELETE', token: tokenFor(ADMIN) });
  assert.equal(res.status, 409);
  assert.ok(tables.teams.some((t) => t.id === TEAM), 'الفريق مايتمسحش');
  assert.equal(tables.audit_log.filter((r) => r.action === 'team.deleted_admin').length, 0);
});

test('مسح فريق بـforce=1: بيتمسح وبيقول كام مسابقة راحت معاه', async () => {
  const res = await req(`/api/admin/teams/${TEAM}?force=1`, { method: 'DELETE', token: tokenFor(ADMIN) });
  assert.equal(res.status, 200);
  assert.equal(res.json.deleted, true);
  assert.equal(res.json.contests_removed, 1);
  assert.equal(tables.teams.some((t) => t.id === TEAM), false);
  const entry = tables.audit_log.find((r) => r.action === 'team.deleted_admin');
  assert.ok(entry, 'مسح فريق لازم يتسجّل');
  assert.equal(entry.meta?.force, true);
});

test('مسح فريق مش موجود = 404', async () => {
  const res = await req('/api/admin/teams/99999999-9999-4999-8999-999999999999', {
    method: 'DELETE', token: tokenFor(ADMIN),
  });
  assert.equal(res.status, 404);
});

test('تقرير النزاهة: بيرجّع معرّفات بس — كود الطالب مايطلعش منه', async () => {
  const res = await req(`/api/admin/integrity/contests/${CONTEST}`, { token: tokenFor(ADMIN) });
  assert.equal(res.status, 200);
  const body = JSON.stringify(res.json);
  assert.ok(!body.includes('SECRET_SOURCE_MARKER'), 'التقرير مالوش حق يحتوي كود التسليم');
  assert.ok(res.json && typeof res.json === 'object');
  assert.ok(res.json.counts, 'التقرير لازم يبقى فيه عدّادات');
});

test('طابور التصحيح: التسليم المعلّق بيظهر بعدّاد', async () => {
  tables.submissions.push({
    id: '99999999-aaaa-4aaa-8aaa-aaaaaaaaaaaa', user_id: OWNER, problem_id: PROBLEM, contest_id: null,
    language: 'python', code: 'x=1', verdict: 'pending', points: 0, tests_passed: 0, tests_total: 5,
    shared_with_team: false, judged_at: null, created_at: '2026-12-27T05:00:00.000Z', client_ip: '10.0.0.1',
  });
  const res = await req('/api/admin/judge/pending', { token: tokenFor(ADMIN) });
  assert.equal(res.status, 200);
  assert.equal(res.json.pending, 1);
});

test('بالونات المسابقة: قبولين لنفس الطالب على نفس المسألة = بالون واحد', async () => {
  const res = await req(`/api/admin/contests/${CONTEST}/balloons`, { token: tokenFor(ADMIN) });
  assert.equal(res.status, 200);
  assert.equal(res.json.total, 1);
  assert.equal(res.json.pending.length + res.json.delivered.length, res.json.total);
  assert.ok(!JSON.stringify(res.json).includes('SECRET_SOURCE_MARKER'));
});

test('كل مسارات الأدمن دي مقفولة على الطالب العادي', async () => {
  const paths = [
    ['GET', '/api/admin/problems'],
    ['GET', '/api/admin/problems/' + PROBLEM],
    ['PATCH', '/api/admin/problems/' + PROBLEM2],
    ['DELETE', '/api/admin/teams/' + TEAM + '?force=1'],
    ['GET', '/api/admin/integrity/contests/' + CONTEST],
    ['GET', '/api/admin/judge/pending'],
    ['GET', '/api/admin/contests/' + CONTEST + '/balloons'],
  ];
  for (const [method, path] of paths) {
    const res = await req(path, { method, token: tokenFor(OWNER), body: method === 'PATCH' ? { is_published: true } : undefined });
    assert.equal(res.status, 403, `${method} ${path} لازم 403`);
  }
  assert.equal(tables.teams.some((t) => t.id === TEAM), true, 'مافيش حاجة اتمسحت');
  assert.equal(tables.problems.find((p) => p.id === PROBLEM2).is_published, false);
});
