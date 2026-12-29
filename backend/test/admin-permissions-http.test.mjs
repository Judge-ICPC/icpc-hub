/**
 * صلاحيات لوحة الإدارة على مستوى الـHTTP.
 *
 * `routes/admin.js` كانت 22% تغطية. الحراسة نفسها على مستوى الراوتر
 * (`adminRouter.use(requireAuth, requireRole('admin'))`)، فلازم اختبار يثبت
 * إن كل مسار — القديم والجديد — بيرفض غير الأدمن، وإن قواعد تغيير الأدوار
 * بتمنع الحالات اللي بتقفل المنصة: تغيير دور النفس، وتنزيل آخر أدمن.
 *
 * الراوتر الحقيقي فوق قاعدة بيانات في الذاكرة وتوكنات JWT حقيقية.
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

const ADMIN = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const ADMIN2 = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const STUDENT = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const COACH = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const TEAM = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
const PROBLEM = '11111111-1111-4111-8111-111111111111';
const CONTEST = '22222222-2222-4222-8222-222222222222';

let tables;

function resetTables() {
  tables = {
    users: [
      { id: ADMIN, email: 'admin@icpc.test', handle: 'admin', name: 'Admin', role: 'admin', email_confirmed_at: '2026-01-01T00:00:00.000Z', created_at: '2026-01-01T00:00:00.000Z' },
      { id: ADMIN2, email: 'admin2@icpc.test', handle: 'admin2', name: 'Admin Two', role: 'admin', email_confirmed_at: '2026-01-01T00:00:00.000Z', created_at: '2026-01-01T00:00:00.000Z' },
      { id: STUDENT, email: 'student@icpc.test', handle: 'student', name: 'Student', role: 'student', email_confirmed_at: null, created_at: '2026-01-01T00:00:00.000Z' },
      { id: COACH, email: 'coach@icpc.test', handle: 'coach', name: 'Coach', role: 'coach', email_confirmed_at: '2026-01-01T00:00:00.000Z', created_at: '2026-01-01T00:00:00.000Z' },
    ],
    teams: [{ id: TEAM, name: 'Alpha', coach_id: COACH }],
    team_members: [],
    problems: [{ id: PROBLEM, slug: 'p-one', title: 'P One', difficulty: 'Easy', points: 100, is_published: true, topic: 'dp', created_at: '2026-01-02T00:00:00.000Z' }],
    problem_tests: [],
    problem_hints: [],
    contests: [],
    contest_problems: [],
    submissions: [],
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
  eq(col, val) { this.filters.push((r) => r[col] === val); return this; }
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
      const m = p.match(/^(\w+)\.eq\.(.+)$/);
      return m ? (r) => String(r[m[1]]) === m[2] : null;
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
let roleChangeDecision;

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
  ({ roleChangeDecision } = await import('../src/lib/roleChange.js'));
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

test.beforeEach(() => {
  resetTables();
});

/** كل مسار في اللوحة، بالطريقة والجسم الصح. */
const ROUTES = [
  ['GET', '/api/admin/users'],
  ['PATCH', `/api/admin/users/${STUDENT}/role`, { role: 'coach' }],
  ['POST', `/api/admin/users/${STUDENT}/verify-email`],
  ['GET', '/api/admin/problems'],
  ['GET', `/api/admin/problems/${PROBLEM}`],
  ['PATCH', `/api/admin/problems/${PROBLEM}`, { points: 200 }],
  ['GET', '/api/admin/contests'],
  ['POST', '/api/admin/contests', { slug: 'c-1', title: 'C', start_time: '2026-12-30T10:00:00.000Z', end_time: '2026-12-30T12:00:00.000Z' }],
  ['DELETE', `/api/admin/teams/${TEAM}`],
  ['GET', '/api/admin/judge/pending'],
];

test('كل مسارات اللوحة: من غير جلسة = 401', async () => {
  for (const [method, path, body] of ROUTES) {
    const res = await req(path, { method, body });
    assert.equal(res.status, 401, `${method} ${path} لازم 401`);
  }
});

test('كل مسارات اللوحة: طالب مسجّل = 403', async () => {
  for (const [method, path, body] of ROUTES) {
    const res = await req(path, { method, token: tokenFor(STUDENT), body });
    assert.equal(res.status, 403, `${method} ${path} لازم 403 للطالب`);
  }
});

test('كل مسارات اللوحة: مدرب (مش أدمن) = 403', async () => {
  for (const [method, path, body] of ROUTES) {
    const res = await req(path, { method, token: tokenFor(COACH), body });
    assert.equal(res.status, 403, `${method} ${path} لازم 403 للمدرب`);
  }
});

test('الأدمن بيعدي: قايمة المستخدمين 200 من غير إيميلات', async () => {
  const res = await req('/api/admin/users', { token: tokenFor(ADMIN) });
  assert.equal(res.status, 200);
  const body = JSON.stringify(res.json);
  assert.ok(!body.includes('@icpc.test'), 'مفيش إيميلات في رد الإدارة');
});

test('تغيير الدور: مستخدم مش موجود = 404', async () => {
  const res = await req('/api/admin/users/99999999-9999-4999-8999-999999999999/role', {
    method: 'PATCH',
    token: tokenFor(ADMIN),
    body: { role: 'coach' },
  });
  assert.equal(res.status, 404);
});

test('تغيير الدور: دور مش معروف = 400', async () => {
  const res = await req(`/api/admin/users/${STUDENT}/role`, {
    method: 'PATCH',
    token: tokenFor(ADMIN),
    body: { role: 'superuser' },
  });
  assert.equal(res.status, 400);
});

test('تغيير الدور: تغيير دور النفس = 400', async () => {
  const res = await req(`/api/admin/users/${ADMIN}/role`, {
    method: 'PATCH',
    token: tokenFor(ADMIN),
    body: { role: 'student' },
  });
  assert.equal(res.status, 400);
  assert.equal(tables.users.find((u) => u.id === ADMIN).role, 'admin', 'الدور ماتغيّرش');
});

test('تغيير الدور: نفس الدور = changed:false من غير كتابة', async () => {
  const res = await req(`/api/admin/users/${COACH}/role`, {
    method: 'PATCH',
    token: tokenFor(ADMIN),
    body: { role: 'coach' },
  });
  assert.equal(res.status, 200);
  assert.equal(res.json.changed, false);
  assert.equal(tables.audit_log.length, 0, 'مفيش audit لتغيير ماحصلش');
});

test('تغيير الدور: ترقية طالب لمدرب = 200 + audit', async () => {
  const res = await req(`/api/admin/users/${STUDENT}/role`, {
    method: 'PATCH',
    token: tokenFor(ADMIN),
    body: { role: 'coach' },
  });
  assert.equal(res.status, 200);
  assert.equal(res.json.changed, true);
  assert.equal(tables.users.find((u) => u.id === STUDENT).role, 'coach');
  const entry = tables.audit_log.find((a) => a.action === 'admin.role_changed');
  assert.ok(entry, 'التغيير اتسجل');
  assert.equal(entry.user_id, ADMIN);
});

test('قاعدة آخر أدمن: القرار النقي بيرفض تنزيل الأدمن الوحيد', () => {
  // المسار بيرفض تغيير دور النفس قبل القاعدة دي، فالحالة بتتحقق على الدالة
  // النقية نفسها: أدمن واحد على المنصة مايتنزّلش قبل تعيين أدمن تاني.
  const blocked = roleChangeDecision({
    actorId: ADMIN2,
    targetId: ADMIN,
    targetRole: 'admin',
    nextRole: 'student',
    adminCount: 1,
  });
  assert.equal(blocked.ok, false);
  assert.equal(blocked.status, 409);

  const allowed = roleChangeDecision({
    actorId: ADMIN2,
    targetId: ADMIN,
    targetRole: 'admin',
    nextRole: 'student',
    adminCount: 2,
  });
  assert.equal(allowed.ok, true);
  assert.equal(allowed.changed, true);
});

test('تأكيد الإيميل: مستخدم مش موجود = 404', async () => {
  const res = await req('/api/admin/users/99999999-9999-4999-8999-999999999999/verify-email', {
    method: 'POST',
    token: tokenFor(ADMIN),
  });
  assert.equal(res.status, 404);
});

test('تأكيد الإيميل: بيأكّد ويتسجل، والتاني changed:false', async () => {
  const first = await req(`/api/admin/users/${STUDENT}/verify-email`, { method: 'POST', token: tokenFor(ADMIN) });
  assert.equal(first.status, 200);
  assert.equal(first.json.changed, true);
  assert.ok(tables.users.find((u) => u.id === STUDENT).email_confirmed_at, 'الإيميل اتأكد');
  assert.ok(tables.audit_log.some((a) => a.action === 'admin.email_verified'));

  const second = await req(`/api/admin/users/${STUDENT}/verify-email`, { method: 'POST', token: tokenFor(ADMIN) });
  assert.equal(second.status, 200);
  assert.equal(second.json.changed, false);
});

test('حذف فريق من اللوحة: مش موجود = 404', async () => {
  const res = await req('/api/admin/teams/99999999-9999-4999-8999-999999999999', { method: 'DELETE', token: tokenFor(ADMIN) });
  assert.equal(res.status, 404);
});

test('حذف فريق من اللوحة: عليه مسابقات = 409، وforce=1 بيعدّي', async () => {
  tables.contests.push({ id: CONTEST, team_id: TEAM, slug: 'c-1', is_public: true, created_by: COACH, start_time: '2026-12-01T10:00:00.000Z', end_time: '2026-12-01T12:00:00.000Z' });

  const blocked = await req(`/api/admin/teams/${TEAM}`, { method: 'DELETE', token: tokenFor(ADMIN) });
  assert.equal(blocked.status, 409);
  assert.ok(tables.teams.some((t) => t.id === TEAM), 'الفريق مااتمسحش');

  const forced = await req(`/api/admin/teams/${TEAM}?force=1`, { method: 'DELETE', token: tokenFor(ADMIN) });
  assert.equal(forced.status, 200);
  assert.equal(forced.json.contests_removed, 1);
  assert.equal(tables.teams.some((t) => t.id === TEAM), false);
  assert.ok(tables.audit_log.some((a) => a.action === 'team.deleted_admin'));
});
