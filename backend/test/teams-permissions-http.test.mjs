/**
 * صلاحيات الفريق على مستوى الـHTTP الحقيقي: الانضمام، الخروج، الحذف، والعرض.
 *
 * ليه الملف ده: `routes/teams.js` كانت مغطّاة جزئيًا بس (50%)، والفروع
 * الناقصة هي بالظبط اللي بتقرر مين يدخل فريق ومين يمسحه:
 *   • الانضمام بكود الدعوة (ومين ممنوع ينضم: المدرب نفسه، عضو فريق تاني، عضو بالفعل).
 *   • الخروج (واحد بيشيل نفسه بس).
 *   • الحذف (صاحب الفريق أو الأدمن، بتأكيد الاسم، وممنوع لو فيه مسابقات).
 *   • العرض: الطالب العضو بياخد صفّه هو بس — مش بيانات زمايله.
 *
 * الراوترات الحقيقية فوق قاعدة بيانات في الذاكرة، وتوكنات JWT موقّعة بمفتاح
 * الاختبار، فـrequireAuth بيرجّع مستخدم حقيقي من جدول users.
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

const COACH = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const STUDENT = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const OUTSIDER = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const ADMIN = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const TEAM = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
const OTHER_TEAM = 'ffffffff-ffff-4fff-8fff-ffffffffffff';
const CONTEST = '11111111-1111-4111-8111-111111111111';

let tables;

function resetTables() {
  tables = {
    users: [
      { id: COACH, email: 'coach@icpc.test', handle: 'coach', name: 'Coach', role: 'coach', university: 'Cairo', created_at: '2026-01-01T00:00:00.000Z' },
      { id: STUDENT, email: 'student@icpc.test', handle: 'student', name: 'Student', role: 'student', university: 'Cairo', created_at: '2026-01-01T00:00:00.000Z' },
      { id: OUTSIDER, email: 'outsider@icpc.test', handle: 'outsider', name: 'Outsider', role: 'student', university: null, created_at: '2026-01-01T00:00:00.000Z' },
      { id: ADMIN, email: 'admin@icpc.test', handle: 'admin', name: 'Admin', role: 'admin', university: null, created_at: '2026-01-01T00:00:00.000Z' },
    ],
    teams: [
      { id: TEAM, name: 'Alpha', university: 'Cairo', coach_id: COACH, invite_code: 'ALPHA-1', created_at: '2026-01-02T00:00:00.000Z' },
      { id: OTHER_TEAM, name: 'Beta', university: 'Cairo', coach_id: ADMIN, invite_code: 'BETA-1', created_at: '2026-01-02T00:00:00.000Z' },
    ],
    team_members: [
      { id: 'tm-1', team_id: TEAM, user_id: STUDENT, role: 'member', joined_at: '2026-01-03T00:00:00.000Z', user: { id: STUDENT, name: 'Student', handle: 'student' } },
    ],
    contests: [],
    submissions: [],
    problems: [],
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
  is(col, val) { this.filters.push((r) => (r[col] ?? null) === val); return this; }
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
      const inserted = [];
      for (const item of items) {
        const row = {
          id: item.id ?? `${this.table}-${Math.random().toString(36).slice(2, 10)}`,
          created_at: item.created_at ?? new Date().toISOString(),
          ...item,
        };
        this.rows().push(row);
        inserted.push(row);
      }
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
      if (this.returning) {
        const selected = matched.map((r) => project(r, this.returning));
        return { data: this.singleMode ? selected[0] ?? null : selected, error: null };
      }
      return { data: null, error: null };
    }

    if (this.op === 'update') {
      const matched = this.matched();
      for (const row of matched) Object.assign(row, this.payload);
      return { data: matched.map((r) => project(r, this.returning ?? '*')), error: null };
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
  const { teamsRouter } = await import('../src/routes/teams.js');
  tokenFor = (id) => signAccessToken(tables.users.find((u) => u.id === id)).token;

  const app = express();
  app.use(express.json());
  app.use('/api/teams', teamsRouter);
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

test('الانضمام: من غير تسجيل دخول = 401', async () => {
  const res = await req('/api/teams/join', { method: 'POST', body: { invite_code: 'ALPHA-1' } });
  assert.equal(res.status, 401);
});

test('الانضمام: كود غلط = 404 ومفيش عضوية جديدة', async () => {
  const before = tables.team_members.length;
  const res = await req('/api/teams/join', { method: 'POST', token: tokenFor(OUTSIDER), body: { invite_code: 'NOPE' } });
  assert.equal(res.status, 404);
  assert.equal(tables.team_members.length, before);
});

test('الانضمام: مدرب الفريق مش بينضم لنفسه كعضو', async () => {
  const res = await req('/api/teams/join', { method: 'POST', token: tokenFor(COACH), body: { invite_code: 'ALPHA-1' } });
  assert.equal(res.status, 409);
});

test('الانضمام: عضو بالفعل في نفس الفريق = 409', async () => {
  const res = await req('/api/teams/join', { method: 'POST', token: tokenFor(STUDENT), body: { invite_code: 'ALPHA-1' } });
  assert.equal(res.status, 409);
});

test('الانضمام: عضو في فريق تاني = 409 (عضوية واحدة بس)', async () => {
  const res = await req('/api/teams/join', { method: 'POST', token: tokenFor(STUDENT), body: { invite_code: 'BETA-1' } });
  assert.equal(res.status, 409);
});

test('الانضمام: الكود الصح = 201 وعضوية بدور member', async () => {
  const res = await req('/api/teams/join', { method: 'POST', token: tokenFor(OUTSIDER), body: { invite_code: 'ALPHA-1' } });
  assert.equal(res.status, 201);
  assert.equal(res.json.team_id, TEAM);
  const row = tables.team_members.find((m) => m.user_id === OUTSIDER);
  assert.ok(row, 'العضوية اتكتبت');
  assert.equal(row.team_id, TEAM);
  assert.equal(row.role, 'member');
});

test('الخروج: مش عضو في أي فريق = 404', async () => {
  const res = await req('/api/teams/leave', { method: 'POST', token: tokenFor(OUTSIDER) });
  assert.equal(res.status, 404);
});

test('الخروج: العضو بيشيل نفسه بس، وفريق زميله مايتأثرش', async () => {
  tables.team_members.push({ id: 'tm-2', team_id: TEAM, user_id: OUTSIDER, role: 'member', joined_at: '2026-01-04T00:00:00.000Z' });
  const res = await req('/api/teams/leave', { method: 'POST', token: tokenFor(OUTSIDER) });
  assert.equal(res.status, 200);
  assert.equal(res.json.left, true);
  assert.equal(tables.team_members.some((m) => m.user_id === OUTSIDER), false, 'خرج');
  assert.equal(tables.team_members.some((m) => m.user_id === STUDENT), true, 'زميله لسه عضو');
});

test('الحذف: id مش UUID = 404', async () => {
  const res = await req('/api/teams/not-a-uuid', { method: 'DELETE', token: tokenFor(COACH), body: { confirm: 'Alpha' } });
  assert.equal(res.status, 404);
});

test('الحذف: فريق مش موجود = 404', async () => {
  const res = await req('/api/teams/11111111-2222-4333-8444-555555555555', { method: 'DELETE', token: tokenFor(COACH), body: { confirm: 'Alpha' } });
  assert.equal(res.status, 404);
});

test('الحذف: عضو عادي (مش صاحب الفريق) = 403 والفريق بيفضل', async () => {
  const res = await req(`/api/teams/${TEAM}`, { method: 'DELETE', token: tokenFor(STUDENT), body: { confirm: 'Alpha' } });
  assert.equal(res.status, 403);
  assert.ok(tables.teams.some((t) => t.id === TEAM));
});

test('الحذف: صاحب الفريق من غير تأكيد الاسم = 400', async () => {
  const res = await req(`/api/teams/${TEAM}`, { method: 'DELETE', token: tokenFor(COACH), body: {} });
  assert.equal(res.status, 400);
  assert.ok(tables.teams.some((t) => t.id === TEAM));

  const wrong = await req(`/api/teams/${TEAM}`, { method: 'DELETE', token: tokenFor(COACH), body: { confirm: 'Beta' } });
  assert.equal(wrong.status, 400);
});

test('الحذف: فريق عليه مسابقات = 409 والفريق بيفضل', async () => {
  tables.contests.push({ id: CONTEST, team_id: TEAM, slug: 'c-1', is_public: true, created_by: COACH });
  const res = await req(`/api/teams/${TEAM}`, { method: 'DELETE', token: tokenFor(COACH), body: { confirm: 'Alpha' } });
  assert.equal(res.status, 409);
  assert.ok(tables.teams.some((t) => t.id === TEAM), 'الفريق مااتمسحش');
});

test('الحذف: صاحب الفريق بالاسم الصح = 200، والفريق بيتشال ويتسجل في الـaudit', async () => {
  const res = await req(`/api/teams/${TEAM}`, { method: 'DELETE', token: tokenFor(COACH), body: { confirm: 'Alpha' } });
  assert.equal(res.status, 200);
  assert.equal(res.json.deleted, true);
  assert.equal(tables.teams.some((t) => t.id === TEAM), false);
  const entry = tables.audit_log.find((a) => a.action === 'team.deleted');
  assert.ok(entry, 'اتسجل في audit_log');
  assert.equal(entry.user_id, COACH);
});

test('الحذف: الأدمن بيمسح فريق مش بتاعه', async () => {
  const res = await req(`/api/teams/${TEAM}`, { method: 'DELETE', token: tokenFor(ADMIN), body: { confirm: 'Alpha' } });
  assert.equal(res.status, 200);
  assert.equal(tables.teams.some((t) => t.id === TEAM), false);
});

test('العرض: الغريب = 403، والعضو = 200', async () => {
  const outsider = await req(`/api/teams/${TEAM}`, { token: tokenFor(OUTSIDER) });
  assert.equal(outsider.status, 403);

  const member = await req(`/api/teams/${TEAM}`, { token: tokenFor(STUDENT) });
  assert.equal(member.status, 200);
  assert.equal(member.json.viewer_role, 'member');
});

test('العرض: الطالب العضو بياخد صفّه هو بس — مش زمايله', async () => {
  tables.team_members.push({
    id: 'tm-3',
    team_id: TEAM,
    user_id: OUTSIDER,
    role: 'member',
    joined_at: '2026-01-05T00:00:00.000Z',
    user: { id: OUTSIDER, name: 'Outsider', handle: 'outsider' },
  });

  const res = await req(`/api/teams/${TEAM}`, { token: tokenFor(STUDENT) });
  assert.equal(res.status, 200);
  assert.deepEqual(res.json.members.map((m) => m.id), [STUDENT], 'بيشوف نفسه بس');

  const coach = await req(`/api/teams/${TEAM}`, { token: tokenFor(COACH) });
  assert.equal(coach.status, 200);
  assert.equal(coach.json.viewer_role, 'coach');
  assert.equal(coach.json.members.length, 2, 'المدرب بيشوف الفريق كله');
});

test('/mine: مفيش فريق = 200 بقايمة فاضية مش 404', async () => {
  const res = await req('/api/teams/mine', { token: tokenFor(OUTSIDER) });
  assert.equal(res.status, 200);
  assert.equal(res.json.empty, true);
  assert.equal(res.json.team, null);
});
