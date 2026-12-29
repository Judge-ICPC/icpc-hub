/**
 * بنك المسائل: قفل مسائل المسابقات، وإخفاء نص التلميحات المقفولة، والحل.
 *
 * `routes/problems.js` كانت أقل مسار متغطّي (16.9%). الفروع المهمة هنا هي
 * اللي بتمنع تسريب المسألة قبل مسابقتها، واللي بتمنع تسريب نص تلميح لسه
 * الطالب مافتحهوش (كل تلميح بيكلّفه نقاط).
 *
 * القاعدة اللي بتتأكد:
 *   • مسألة غير منشورة أو مقفولة بمسابقة لسه مابدأتش: 404/403 لغير الأدمن،
 *     والأدمن بيشوفها (هو اللي بيبني الجولة).
 *   • التلميحات: نص التلميح المقفول مايخرجش من السيرفر خالص، والرد بيقول
 *     عددهم وكام واحد مفتوح وكام خصم التلميح الجاي.
 *   • الحل: بعد حل المسألة بس، ومقفول برضه لو المسألة مقفولة بمسابقة.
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

const STUDENT = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const ADMIN = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const OPEN_PROBLEM = '11111111-1111-4111-8111-111111111111';
const SEALED_PROBLEM = '22222222-2222-4222-8222-222222222222';
const DRAFT_PROBLEM = '33333333-3333-4333-8333-333333333333';
const FUTURE_CONTEST = '44444444-4444-4444-8444-444444444444';

let tables;

function resetTables() {
  const base = {
    difficulty: 'Easy',
    points: 100,
    topic: 'dp',
    source: 'original',
    tags: [],
    time_limit_ms: 1000,
    memory_limit_mb: 256,
    is_published: true,
    statement_ar: 'نص',
    statement_en: 'text',
  };
  tables = {
    users: [
      { id: STUDENT, email: 'student@icpc.test', handle: 'student', name: 'Student', role: 'student' },
      { id: ADMIN, email: 'admin@icpc.test', handle: 'admin', name: 'Admin', role: 'admin' },
    ],
    problems: [
      { ...base, id: OPEN_PROBLEM, slug: 'open-one', title: 'Open', code: 'P1' },
      { ...base, id: SEALED_PROBLEM, slug: 'sealed-one', title: 'Sealed', code: 'P2' },
      { ...base, id: DRAFT_PROBLEM, slug: 'draft-one', title: 'Draft', code: 'P3', is_published: false },
    ],
    problem_tests: [
      { id: 't1', problem_id: OPEN_PROBLEM, ordinal: 1, input: '1', expected_output: '1', is_sample: true, explanation_ar: null, explanation_en: null },
    ],
    problem_hints: [
      { id: 'h1', problem_id: OPEN_PROBLEM, level: 1, title: 'تلميح ١', text: 'SIRR-LEVEL-1', penalty_pct: 10 },
      { id: 'h2', problem_id: OPEN_PROBLEM, level: 2, title: 'تلميح ٢', text: 'SIRR-LEVEL-2', penalty_pct: 20 },
    ],
    problem_solutions: [
      { id: 's1', problem_id: OPEN_PROBLEM, language: 'python', code: 'print(1)', is_published: true },
    ],
    editorials: [
      { id: 'e1', problem_id: OPEN_PROBLEM, idea: 'فكرة', solution: 'حل', time_complexity: 'O(n)', memory_complexity: 'O(1)', pitfalls: [] },
    ],
    // مسابقة جاية بتبدأ بكره: مسألتها مقفولة دلوقتي
    contests: [
      {
        id: FUTURE_CONTEST,
        slug: 'future-contest',
        title: 'Future',
        is_public: true,
        created_by: ADMIN,
        team_id: null,
        start_time: new Date(Date.now() + 24 * 3600 * 1000).toISOString(),
        end_time: new Date(Date.now() + 26 * 3600 * 1000).toISOString(),
      },
    ],
    contest_problems: [{ id: 'cp1', contest_id: FUTURE_CONTEST, problem_id: SEALED_PROBLEM }],
    submissions: [],
    teams: [],
    team_members: [],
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
  const { problemsRouter } = await import('../src/routes/problems.js');
  tokenFor = (id) => signAccessToken(tables.users.find((u) => u.id === id)).token;

  const app = express();
  app.use(express.json());
  app.use('/api/problems', problemsRouter);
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

test('مسألة منشورة: بتظهر للزائر بنصها وأمثلتها', async () => {
  const res = await req('/api/problems/open-one');
  assert.equal(res.status, 200);
  assert.equal(res.json.slug, 'open-one');
  assert.equal(res.json.samples.length, 1);
});

test('مسألة غير منشورة: 404 لغير الأدمن، والأدمن بيشوفها', async () => {
  const guest = await req('/api/problems/draft-one');
  assert.equal(guest.status, 404);

  const admin = await req('/api/problems/draft-one', { token: tokenFor(ADMIN) });
  assert.equal(admin.status, 200);
});

test('مسألة مقفولة بمسابقة لسه مابدأتش: 403 لغير الأدمن (مفيش نص ولا أمثلة)', async () => {
  const res = await req('/api/problems/sealed-one', { token: tokenFor(STUDENT) });
  assert.equal(res.status, 403);
  assert.ok(!JSON.stringify(res.json).includes('نص'), 'مفيش نص مسألة في الرد');

  const admin = await req('/api/problems/sealed-one', { token: tokenFor(ADMIN) });
  assert.equal(admin.status, 200, 'الأدمن بيبني الجولة فبيشوفها');
});

test('التلميحات: نص التلميح المقفول مايخرجش من السيرفر خالص', async () => {
  const res = await req('/api/problems/open-one');
  assert.equal(res.status, 200);
  const body = JSON.stringify(res.json);
  assert.ok(!body.includes('SIRR-LEVEL-1'), 'نص التلميح الأول مابيتسرّبش');
  assert.ok(!body.includes('SIRR-LEVEL-2'), 'نص التلميح التاني مابيتسرّبش');
  assert.equal(res.json.hints_total, 2);
  assert.equal(res.json.hints_opened_level, 0);
  assert.deepEqual(res.json.hints, []);
  assert.equal(res.json.next_hint_penalty_pct, 10, 'خصم التلميح الجاي معروف مقدّمًا');
});

test('التلميحات: فتح المستوى الأول بيكلّف ويسجّل، والتاني لسه مقفول', async () => {
  const opened = await req('/api/problems/open-one/hints', { method: 'POST', token: tokenFor(STUDENT) });
  assert.equal(opened.status, 201);
  assert.equal(opened.json.level, 1);
  assert.ok(tables.audit_log.some((a) => a.action && a.target === OPEN_PROBLEM), 'الفتح اتسجل');

  const after = await req('/api/problems/open-one', { token: tokenFor(STUDENT) });
  assert.equal(after.json.hints_opened_level, 1);
  assert.equal(after.json.hints.length, 1, 'المفتوح بس');
  assert.ok(!JSON.stringify(after.json).includes('SIRR-LEVEL-2'), 'التاني لسه مابيتسرّبش');
});

test('التلميحات: من غير جلسة = 401', async () => {
  const res = await req('/api/problems/open-one/hints', { method: 'POST' });
  assert.equal(res.status, 401);
});

test('التلميحات: مسألة مقفولة = 403 حتى لو مسجّل', async () => {
  const res = await req('/api/problems/sealed-one/hints', { method: 'POST', token: tokenFor(STUDENT) });
  assert.equal(res.status, 403);
});

test('الحل: بيظهر بعد حل المسألة بس', async () => {
  const before = await req('/api/problems/open-one/solution', { token: tokenFor(STUDENT) });
  assert.equal(before.status, 403);
  assert.match(String(before.json?.error?.message ?? ''), /تحل/);

  tables.submissions.push({ id: 'sub-1', user_id: STUDENT, problem_id: OPEN_PROBLEM, verdict: 'accepted' });
  const after = await req('/api/problems/open-one/solution', { token: tokenFor(STUDENT) });
  assert.equal(after.status, 200);
  assert.equal(after.json.solutions.length, 1);
});

test('الحل: من غير جلسة = 401، والأدمن بيشوفه من غير حل', async () => {
  const guest = await req('/api/problems/open-one/solution');
  assert.equal(guest.status, 401);

  const admin = await req('/api/problems/open-one/solution', { token: tokenFor(ADMIN) });
  assert.equal(admin.status, 200);
});

test('الحل: مسألة مقفولة = 403 حتى لو الطالب حلّها في البنك', async () => {
  tables.submissions.push({ id: 'sub-2', user_id: STUDENT, problem_id: SEALED_PROBLEM, verdict: 'accepted' });
  const res = await req('/api/problems/sealed-one/solution', { token: tokenFor(STUDENT) });
  assert.equal(res.status, 403);
});

test('الشرح: بيظهر في البنك، وبيتخفي أثناء مسابقة جارية', async () => {
  const visible = await req('/api/problems/open-one');
  assert.ok(visible.json.editorial, 'الشرح ظاهر عادي');

  // مسابقة شغالة دلوقتي على نفس المسألة
  tables.contests.push({
    id: '55555555-5555-4555-8555-555555555555',
    slug: 'running-now',
    title: 'Running',
    is_public: true,
    created_by: ADMIN,
    team_id: null,
    start_time: new Date(Date.now() - 3600 * 1000).toISOString(),
    end_time: new Date(Date.now() + 3600 * 1000).toISOString(),
  });
  tables.contest_problems.push({ id: 'cp2', contest_id: '55555555-5555-4555-8555-555555555555', problem_id: OPEN_PROBLEM });

  const hidden = await req('/api/problems/open-one');
  assert.equal(hidden.json.editorial, null, 'الشرح بيتخفي والمسابقة شغالة');
});
