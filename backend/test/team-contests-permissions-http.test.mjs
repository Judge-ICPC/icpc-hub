/**
 * مسابقات الفريق الداخلية — مين ينشئ، مين يشوف، وإيه اللي بيتخفي قبل البداية.
 *
 * الراوتر ده (routes/teamContests.js) كان ١٨% تغطية، وهو بيقرر حاجات خطيرة:
 *   • العضو اللي مش في الفريق مايشوفش المسابقة خالص.
 *   • قبل البداية، **قايمة المسائل والمواضيع** ماتخرجش للاعبين — أسماء
 *     المواضيع نفسها تلميح (DP، Graphs…)، فبتتقفل زي المسائل.
 *   • الإنشاء والإلغاء للمدرب بس، والإلغاء قبل البداية بس.
 *   • مسابقة عادية (team_id فاضي) أو id مش UUID = 404 مش 500.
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
  const { teamContestsRouter } = await import('../src/routes/teamContests.js');
  tokenFor = (id) => signAccessToken(tables.users.find((u) => u.id === id)).token;

  const app = express();
  app.use(express.json());
  app.use('/api/teams', teamContestsRouter);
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


const TC_FUTURE = '55555555-5555-4555-8555-555555555555';
const TC_STARTED = '66666666-6666-4666-8666-666666666666';
const NORMAL_CONTEST = '77777777-7777-4777-8777-777777777777';
const DRAFT_PROBLEM = '88888888-8888-4888-8888-888888888888';
const FUTURE_START = new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString();
const PAST_START = new Date(Date.now() - 60 * 60 * 1000).toISOString();

function seedTeamContests() {
  tables.problems.push({
    id: DRAFT_PROBLEM, slug: 'p-draft', title: 'Draft', topic: 'dp', difficulty: 'Hard',
    points: 300, is_published: false,
  });
  tables.contests.push(
    {
      id: TC_FUTURE, slug: 'team-abc123', name: 'Team Round', team_id: TEAM, created_by: COACH,
      start_time: FUTURE_START, end_time: new Date(Date.now() + 4 * 60 * 60 * 1000).toISOString(),
      freeze_minutes: 0, is_public: false, created_at: '2026-12-27T00:00:00.000Z',
    },
    {
      id: TC_STARTED, slug: 'team-def456', name: 'Started Round', team_id: TEAM, created_by: COACH,
      start_time: PAST_START, end_time: new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString(),
      freeze_minutes: 0, is_public: false, created_at: '2026-12-27T00:00:00.000Z',
    },
    {
      id: NORMAL_CONTEST, slug: 'public-round', name: 'Public Round', team_id: null, created_by: ADMIN,
      start_time: FUTURE_START, end_time: FUTURE_START, freeze_minutes: 0, is_public: true,
      created_at: '2026-12-27T00:00:00.000Z',
    },
  );
  tables.contest_problems.push(
    {
      id: 'cp-a', contest_id: TC_FUTURE, problem_id: PROBLEM, code: 'A', ordinal: 1,
      problem: { id: PROBLEM, slug: 'p-one', title: 'P One', topic: 'graphs', difficulty: 'Easy', points: 100 },
    },
    {
      id: 'cp-b', contest_id: TC_FUTURE, problem_id: DRAFT_PROBLEM, code: 'B', ordinal: 2,
      problem: { id: DRAFT_PROBLEM, slug: 'p-draft', title: 'Draft', topic: 'dp', difficulty: 'Hard', points: 300 },
    },
  );
  for (const row of tables.team_members) {
    const user = tables.users.find((u) => u.id === row.user_id);
    row.user = user ? { id: user.id, name: user.name, handle: user.handle } : null;
  }
}

test.beforeEach(() => {
  resetTables();
  seedTeamContests();
});

test('مسابقات فريقي: اللي مش في أي فريق بياخد حالة عادية مش 404', async () => {
  const res = await req('/api/teams/contests', { token: tokenFor(OTHER) });
  assert.equal(res.status, 200);
  assert.equal(res.json.team, null);
  assert.deepEqual(res.json.items, []);
});

test('مسابقات فريقي: العضو بيشوف مسابقات فريقه وعدد مسائلها', async () => {
  const res = await req('/api/teams/contests', { token: tokenFor(MATE) });
  assert.equal(res.status, 200);
  assert.equal(res.json.team.id, TEAM);
  assert.equal(res.json.team.role, 'member');
  const future = res.json.items.find((item) => item.id === TC_FUTURE);
  assert.ok(future, 'مسابقة الفريق لازم تظهر');
  assert.equal(future.problem_count, 2);
});

test('إنشاء مسابقة فريق: العضو العادي = 403', async () => {
  const res = await req('/api/teams/contests', {
    method: 'POST', token: tokenFor(MATE),
    body: { name: 'Round', start_time: FUTURE_START, duration_minutes: 60, problem_ids: [PROBLEM] },
  });
  assert.equal(res.status, 403);
  assert.equal(tables.contests.filter((c) => c.team_id === TEAM).length, 2, 'مفيش مسابقة اتضافت');
});

test('إنشاء مسابقة فريق: مسألة مش منشورة = 400', async () => {
  const res = await req('/api/teams/contests', {
    method: 'POST', token: tokenFor(COACH),
    body: { name: 'Round', start_time: FUTURE_START, duration_minutes: 60, problem_ids: [PROBLEM, DRAFT_PROBLEM] },
  });
  assert.equal(res.status, 400);
  assert.equal(tables.contests.filter((c) => c.team_id === TEAM).length, 2);
});

test('إنشاء مسابقة فريق: وقت خلص خلاص = 400، وبداية بعيدة أوي = 400', async () => {
  const past = await req('/api/teams/contests', {
    method: 'POST', token: tokenFor(COACH),
    body: {
      name: 'Round', start_time: new Date(Date.now() - 3600 * 1000).toISOString(),
      duration_minutes: 30, problem_ids: [PROBLEM],
    },
  });
  assert.equal(past.status, 400);

  const far = await req('/api/teams/contests', {
    method: 'POST', token: tokenFor(COACH),
    body: {
      name: 'Round', start_time: new Date(Date.now() + 90 * 24 * 3600 * 1000).toISOString(),
      duration_minutes: 30, problem_ids: [PROBLEM],
    },
  });
  assert.equal(far.status, 400);
  assert.equal(tables.contests.filter((c) => c.team_id === TEAM).length, 2);
});

test('إنشاء مسابقة فريق: المدرب بينشئ، والمسائل بتاخد أكواد A وB، وبيتسجل audit', async () => {
  const res = await req('/api/teams/contests', {
    method: 'POST', token: tokenFor(COACH),
    body: { name: 'Coach Round', start_time: FUTURE_START, duration_minutes: 60, problem_ids: [PROBLEM, DRAFT_PROBLEM] },
  });
  assert.equal(res.status, 400, 'المسودة مازالت مرفوضة');

  const ok = await req('/api/teams/contests', {
    method: 'POST', token: tokenFor(COACH),
    body: { name: 'Coach Round', start_time: FUTURE_START, duration_minutes: 60, problem_ids: [PROBLEM] },
  });
  assert.equal(ok.status, 201);
  assert.equal(ok.json.contest.problem_count, 1);

  const created = tables.contests.find((c) => c.name === 'Coach Round');
  assert.ok(created, 'المسابقة اتكتبت');
  assert.equal(created.team_id, TEAM);
  assert.equal(created.is_public, false);
  assert.equal(created.created_by, COACH, 'صاحب المسابقة هو المدرب');

  const links = tables.contest_problems.filter((row) => row.contest_id === created.id);
  assert.equal(links.length, 1);
  assert.equal(links[0].code, 'A');

  const audit = tables.audit_log.find((row) => row.action === 'team_contest.created');
  assert.ok(audit, 'إنشاء مسابقة فريق لازم يتسجل');
  assert.equal(audit.target, created.id);
});

test('تفاصيل مسابقة الفريق: اللي بره الفريق = 403', async () => {
  const res = await req(`/api/teams/contests/${TC_FUTURE}`, { token: tokenFor(OTHER) });
  assert.equal(res.status, 403);
});

test('تفاصيل مسابقة الفريق: id مش UUID = 404، ومسابقة عادية = 404', async () => {
  const bad = await req('/api/teams/contests/not-a-uuid', { token: tokenFor(MATE) });
  assert.equal(bad.status, 404);
  const normal = await req(`/api/teams/contests/${NORMAL_CONTEST}`, { token: tokenFor(MATE) });
  assert.equal(normal.status, 404, 'المسابقة العادية مش من شغل الراوتر ده');
});

test('قبل البداية: العضو بيشوف عدد المسائل بس — مفيش مسائل ولا مواضيع', async () => {
  const res = await req(`/api/teams/contests/${TC_FUTURE}`, { token: tokenFor(MATE) });
  assert.equal(res.status, 200);
  assert.equal(res.json.sealed, true);
  assert.deepEqual(res.json.problems, [], 'قايمة المسائل ماتخرجش قبل البداية');
  assert.deepEqual(res.json.topics.topics, [], 'أسماء المواضيع نفسها تلميح');
  assert.ok(res.json.sealed_message);
  const body = JSON.stringify(res.json);
  assert.ok(!body.includes('graphs'), 'اسم الموضوع مابيتسربش');
  assert.ok(!body.includes('P One'), 'عنوان المسألة مابيتسربش');
});

test('قبل البداية: المدرب بيشوف كل حاجة (هو اللي بيجهّز الجولة)', async () => {
  const res = await req(`/api/teams/contests/${TC_FUTURE}`, { token: tokenFor(COACH) });
  assert.equal(res.status, 200);
  assert.equal(res.json.sealed, false);
  assert.equal(res.json.problems.length, 2);
  assert.equal(res.json.team.role, 'coach');
});

test('بعد البداية: العضو بيشوف المسائل، والترتيب بيعلّم صفه هو بس', async () => {
  const res = await req(`/api/teams/contests/${TC_STARTED}`, { token: tokenFor(MATE) });
  assert.equal(res.status, 200);
  assert.equal(res.json.sealed, false);
  const meRows = res.json.board.rows.filter((row) => row.is_me);
  assert.ok(meRows.length <= 1, 'صف واحد بس بيتعلّم كصفّي');
  if (meRows.length) assert.equal(meRows[0].user_id, MATE);
});

test('إلغاء المسابقة: العضو = 403، والمدرب بعد البداية = 409', async () => {
  const byMember = await req(`/api/teams/contests/${TC_FUTURE}/cancel`, { method: 'POST', token: tokenFor(MATE) });
  assert.equal(byMember.status, 403);
  assert.ok(tables.contests.some((c) => c.id === TC_FUTURE), 'المسابقة لسه موجودة');

  const started = await req(`/api/teams/contests/${TC_STARTED}/cancel`, { method: 'POST', token: tokenFor(COACH) });
  assert.equal(started.status, 409, 'مسابقة بدأت مش بتتلغي');
  assert.ok(tables.contests.some((c) => c.id === TC_STARTED));
});

test('إلغاء المسابقة: المدرب قبل البداية = 200 وبيتسجل', async () => {
  const res = await req(`/api/teams/contests/${TC_FUTURE}/cancel`, { method: 'POST', token: tokenFor(COACH) });
  assert.equal(res.status, 200);
  assert.equal(res.json.canceled, true);
  assert.equal(tables.contests.some((c) => c.id === TC_FUTURE), false);
  const audit = tables.audit_log.find((row) => row.action === 'team_contest.canceled');
  assert.ok(audit);
  assert.equal(audit.target, TC_FUTURE);
});

test('كل مسارات مسابقات الفريق محتاجة جلسة', async () => {
  for (const [method, path] of [
    ['GET', '/api/teams/contests'],
    ['POST', '/api/teams/contests'],
    ['GET', `/api/teams/contests/${TC_FUTURE}`],
    ['POST', `/api/teams/contests/${TC_FUTURE}/cancel`],
  ]) {
    const res = await req(path, { method });
    assert.equal(res.status, 401, `${method} ${path} لازم 401`);
  }
});
