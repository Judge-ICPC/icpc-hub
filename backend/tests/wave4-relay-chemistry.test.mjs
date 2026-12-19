/**
 * Wave 4 — 1-PC Team Relay + Team Chemistry Matcher:
 *  - Relay: إنشاء جلسة، عضوية الفريق (404 لغير العضو)، سباق
 *    handoff متزامن (واحد يكسب والتاني 409)، حد الـ scratchpad
 *    20KB وقفل الـ version، وحساب PC Utilization.
 *  - Chemistry: opt-in، استبعاد غير المفتوحين، صفر حقول خاصة،
 *    ودرجة تكامل أعلى للي بيغطي نقاط الضعف منه للي شبهي.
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
const ID_MATE = '66666666-6666-4666-8666-666666666666';
const ID_SOLO = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const ID_STRONG = '77777777-7777-4777-8777-777777777777';
const ID_SAME = '88888888-8888-4888-8888-888888888888';
const ID_MATH = '99999999-9999-4999-8999-999999999999';
const ID_CLOSED = 'aaaaaaaa-aaaa-4bbb-8bbb-bbbbbbbbbbbb';
const ID_UNVER = 'bbbbbbbb-bbbb-4ccc-8ccc-cccccccccccc';
const CONTEST1 = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';

const MIN = 60_000;
const now = Date.now();
const iso = (ms) => new Date(now + ms).toISOString();
const at = (min) => iso(min * MIN);

// تسليمات OK متميزة لكل مستخدم: defs = [{ tags, count }]
let cfSeq = 0;
function okSubs(userId, defs) {
  const rows = [];
  for (const def of defs) {
    for (let i = 0; i < def.count; i += 1) {
      cfSeq += 1;
      rows.push({
        id: `cs-${userId}-${cfSeq}`, user_id: userId, cf_submission_id: cfSeq,
        contest_id: 9000 + cfSeq, problem_index: 'A', problem_name: 'P',
        problem_rating: 1200, tags: def.tags, verdict: 'OK',
        passed_test_count: 1, participant_type: 'CONTESTANT',
        creation_time_seconds: 1_700_000_000 + cfSeq,
      });
    }
  }
  return rows;
}
const tables = {
  users: [
    { id: ID_MEMBER, email: 'member@icpc.test', handle: 'member', name: 'Member', role: 'student', created_at: '2026-01-01T00:00:00.000Z' },
    { id: ID_MATE, email: 'mate@icpc.test', handle: 'mate', name: 'Mate', role: 'student', created_at: '2026-01-01T00:00:00.000Z' },
    { id: ID_SOLO, email: 'solo@icpc.test', handle: 'solo', name: 'Solo', role: 'student', created_at: '2026-01-01T00:00:00.000Z' },
    { id: ID_STRONG, email: 'strong@icpc.test', handle: 'strongdp', name: 'Strong', role: 'student', created_at: '2026-01-01T00:00:00.000Z' },
    { id: ID_SAME, email: 'same@icpc.test', handle: 'sameprof', name: 'Same', role: 'student', created_at: '2026-01-01T00:00:00.000Z' },
    { id: ID_MATH, email: 'math@icpc.test', handle: 'mathwhiz', name: 'Math', role: 'student', created_at: '2026-01-01T00:00:00.000Z' },
    { id: ID_CLOSED, email: 'closed@icpc.test', handle: 'closedpro', name: 'Closed', role: 'student', created_at: '2026-01-01T00:00:00.000Z' },
    { id: ID_UNVER, email: 'unver@icpc.test', handle: 'unverh', name: 'Unver', role: 'student', created_at: '2026-01-01T00:00:00.000Z' },
  ],
  contests: [
    {
      id: CONTEST1, slug: 'relay1', name: 'Relay Contest',
      start_time: at(-120), end_time: at(60), freeze_minutes: 0,
      is_public: true, created_by: ID_MEMBER, team_id: ID_TEAM,
    },
  ],
  contest_problems: [],
  teams: [{ id: ID_TEAM, name: 'Team One', university: null, coach_id: ID_MEMBER, created_at: '2026-01-01T00:00:00.000Z' }],
  team_members: [
    { team_id: ID_TEAM, user_id: ID_MEMBER, role: 'captain' },
    { team_id: ID_TEAM, user_id: ID_MATE, role: 'member' },
  ],
  submissions: [],
  problems: [],
  relay_sessions: [],
  relay_events: [],
  cf_accounts: [
    { user_id: ID_MEMBER, handle: 'MeHandle', handle_lower: 'mehandle', rating: 1500, max_rating: 1600, rank: 'specialist', verified_at: '2026-01-01T00:00:00.000Z', open_for_team: false },
    { user_id: ID_STRONG, handle: 'StrongDp', handle_lower: 'strongdp', rating: 1550, max_rating: 1700, rank: 'expert', verified_at: '2026-01-01T00:00:00.000Z', open_for_team: true },
    { user_id: ID_SAME, handle: 'SameProfile', handle_lower: 'sameprofile', rating: 1600, max_rating: 1650, rank: 'expert', verified_at: '2026-01-01T00:00:00.000Z', open_for_team: true },
    { user_id: ID_MATH, handle: 'MathWhiz', handle_lower: 'mathwhiz', rating: 1450, max_rating: 1500, rank: 'specialist', verified_at: '2026-01-01T00:00:00.000Z', open_for_team: true },
    { user_id: ID_CLOSED, handle: 'ClosedPro', handle_lower: 'closedpro', rating: 3000, max_rating: 3100, rank: 'grandmaster', verified_at: '2026-01-01T00:00:00.000Z', open_for_team: false },
    { user_id: ID_UNVER, handle: 'UnverHandle', handle_lower: 'unverhandle', rating: 1500, max_rating: 1500, rank: 'specialist', verified_at: null, open_for_team: true },
  ],
  cf_submissions: [
    // أنا: تنفيذ قوي، DP صفر — الثغرة اللي شركاي لازم يغطوها
    ...okSubs(ID_MEMBER, [
      { tags: ['implementation'], count: 10 },
      { tags: ['graphs'], count: 2 },
      { tags: ['math'], count: 1 },
    ]),
    // قوي في DP والجرافات — بيكملني
    ...okSubs(ID_STRONG, [
      { tags: ['dp'], count: 10 },
      { tags: ['graphs', 'dfs and similar'], count: 8 },
      { tags: ['implementation'], count: 2 },
    ]),
    // شبهي تمامًا — نفس نقاط القوة والضعف
    ...okSubs(ID_SAME, [
      { tags: ['implementation'], count: 10 },
      { tags: ['graphs'], count: 2 },
      { tags: ['math'], count: 1 },
    ]),
    // قوي رياضيات
    ...okSubs(ID_MATH, [
      { tags: ['math', 'geometry'], count: 10 },
      { tags: ['dp'], count: 2 },
    ]),
    // closedpro: قوي في كل حاجة بس مش فاتح نفسه — لازم يختفي
    ...okSubs(ID_CLOSED, [
      { tags: ['dp'], count: 10 },
      { tags: ['math'], count: 10 },
      { tags: ['graphs'], count: 10 },
      { tags: ['implementation'], count: 10 },
    ]),
  ],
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
      if (this.singleMode === 'single') return { data: inserted[0] ?? null, error: inserted.length === 1 ? null : { code: 'PGRST116', message: 'no rows' } };
      if (this.singleMode === 'maybe') return { data: inserted[0] ?? null, error: null };
      return { data: inserted, error: null };
    }
    if (this.op === 'update') {
      const found = this.rows().filter((r) => this.filters.every((f) => f(r)));
      for (const row of found) Object.assign(row, this.payload);
      if (this.singleMode === 'single') return { data: found[0] ?? null, error: found.length === 1 ? null : { code: 'PGRST116', message: 'no rows' } };
      if (this.singleMode === 'maybe') return { data: found[0] ?? null, error: null };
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
let clearMicroCache;

test.before(async () => {
  const { db } = await import('../src/lib/db.js');
  db.from = (table) => new MemoryQuery(table);
  db.query = async (sql, params = []) => {
    const normalized = String(sql).toLowerCase().replace(/\s+/g, ' ').trim();
    const nowIso = new Date().toISOString();
    // كل فحص+تعديل هنا متزامن (من غير await بين الفحص والكتابة) —
    // ده اللي بيحاكي ذرّية الـ conditional UPDATE في Postgres.
    if (normalized.startsWith('update public.relay_sessions set active_holder_user_id')) {
      const [toUserId, sessionId, currentUser] = params;
      const row = tables.relay_sessions.find(
        (r) => r.id === sessionId && r.status === 'active' && r.active_holder_user_id === currentUser,
      );
      if (!row) return { rows: [] };
      row.active_holder_user_id = toUserId;
      row.holder_since = nowIso;
      row.requested_by_user_id = null;
      row.requested_at = null;
      row.version += 1;
      return { rows: [{ ...row }] };
    }
    if (normalized.startsWith('update public.relay_sessions set scratchpad')) {
      const [scratchpad, sessionId, expectedVersion] = params;
      const row = tables.relay_sessions.find(
        (r) => r.id === sessionId && r.status === 'active' && r.version === expectedVersion,
      );
      if (!row) return { rows: [] };
      row.scratchpad = scratchpad;
      row.version += 1;
      return { rows: [{ ...row }] };
    }
    if (normalized.startsWith('update public.relay_sessions set status')) {
      const [sessionId] = params;
      const row = tables.relay_sessions.find((r) => r.id === sessionId && r.status === 'active');
      if (!row) return { rows: [] };
      row.status = 'ended';
      row.ended_at = nowIso;
      row.version += 1;
      return { rows: [{ ...row }] };
    }
    return { rows: [] };
  };
  db.rpc = async () => ({ data: null, error: { message: 'rpc disabled in test' } });
  db.transaction = async (cb) => cb({ from: db.from, query: db.query, rpc: db.rpc });

  const { signAccessToken } = await import('../src/lib/authService.js');
  const { relayRouter } = await import('../src/routes/relay.js');
  const { createCodeforcesOfficialRouter } = await import('../src/routes/codeforces.js');
  ({ clearMicroCache } = await import('../src/lib/microCache.js'));
  globalThis.__sign = signAccessToken;

  const fakeClient = {
    async getUserInfo() { return null; },
    async getUserStatus() { return []; },
  };

  const app = express();
  app.use(express.json());
  app.use('/api/relay', relayRouter);
  app.use('/api/codeforces', createCodeforcesOfficialRouter({ client: fakeClient, dbClient: db }));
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

async function req(path, { method = 'GET', body, token = null } = {}) {
  const headers = { 'content-type': 'application/json' };
  if (token) headers.authorization = `Bearer ${token}`;
  const res = await fetch(`${base}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  let json = null;
  try { json = await res.json(); } catch { json = null; }
  return { status: res.status, json };
}

const tokenFor = (user) => globalThis.__sign({ id: user.id, email: user.email }).token;
const byId = (id) => tables.users.find((u) => u.id === id);
const memberToken = () => tokenFor(byId(ID_MEMBER));
const mateToken = () => tokenFor(byId(ID_MATE));
const soloToken = () => tokenFor(byId(ID_SOLO));

let relaySessionId = null;

/* ============================ Relay: الإنشاء والعضوية ============================ */

test('relay start: بيخلق جلسة بالطالب كأول حامل + حدث start، والتكرار بيرجّع نفس الجلسة', async () => {
  const created = await req('/api/relay/start', {
    method: 'POST', token: memberToken(), body: { contestId: CONTEST1, teamId: ID_TEAM },
  });
  assert.equal(created.status, 201, JSON.stringify(created.json?.error ?? ''));
  assert.equal(created.json.session.status, 'active');
  assert.equal(created.json.session.activeHolderUserId, ID_MEMBER);
  assert.equal(created.json.session.contestId, CONTEST1);
  assert.equal(created.json.session.teamId, ID_TEAM);
  relaySessionId = created.json.session.id;
  assert.ok(tables.relay_events.some((e) => e.session_id === relaySessionId && e.event_type === 'start'));

  const again = await req('/api/relay/start', {
    method: 'POST', token: mateToken(), body: { contestId: CONTEST1, teamId: ID_TEAM },
  });
  assert.equal(again.status, 200);
  assert.equal(again.json.session.id, relaySessionId, 'نفس الجلسة النشطة بترجع');
  assert.equal(again.json.session.activeHolderUserId, ID_MEMBER, 'الحامل ما اتغيرش');
});

test('relay start: غير عضو الفريق ياخد 404، وحقل زيادة في البودي 400', async () => {
  const outsider = await req('/api/relay/start', {
    method: 'POST', token: soloToken(), body: { contestId: CONTEST1, teamId: ID_TEAM },
  });
  assert.equal(outsider.status, 404);

  const extra = await req('/api/relay/start', {
    method: 'POST', token: memberToken(), body: { contestId: CONTEST1, teamId: ID_TEAM, evil: 1 },
  });
  assert.equal(extra.status, 400);
});

test('relay GET: العضو يشوف الحالة والأعضاء من غير إيميلات، وغير العضو 404', async () => {
  const got = await req(`/api/relay/${relaySessionId}`, { token: mateToken() });
  assert.equal(got.status, 200);
  assert.equal(got.json.session.activeHolderUserId, ID_MEMBER);
  assert.equal(got.json.members.length, 2);
  assert.ok(!JSON.stringify(got.json).includes('@icpc.test'), 'مفيش إيميلات في الرد');
  assert.ok(Array.isArray(got.json.utilization));
  const holderUtil = got.json.utilization.find((u) => u.userId === ID_MEMBER);
  assert.ok(holderUtil.totalSeconds >= 0);

  const outsider = await req(`/api/relay/${relaySessionId}`, { token: soloToken() });
  assert.equal(outsider.status, 404);
});

/* ============================ Relay: طلب الكيبورد ============================ */

test('relay request: الحامل 400، الزميل بيطلب وبيتسجل حدث، غير العضو 404', async () => {
  const holder = await req(`/api/relay/${relaySessionId}/request`, { method: 'POST', token: memberToken(), body: {} });
  assert.equal(holder.status, 400);

  const outsider = await req(`/api/relay/${relaySessionId}/request`, { method: 'POST', token: soloToken(), body: {} });
  assert.equal(outsider.status, 404);

  const asked = await req(`/api/relay/${relaySessionId}/request`, { method: 'POST', token: mateToken(), body: {} });
  assert.equal(asked.status, 200);
  assert.equal(asked.json.session.requestedByUserId, ID_MATE);
  assert.ok(tables.relay_events.some((e) => e.event_type === 'request_keyboard' && e.user_id === ID_MATE));
});

/* ============================ Relay: التسليم الذرّي ============================ */

test('relay handoff: سباق متزامن — واحد يكسب والتاني 409 not_keyboard_holder', async () => {
  const before = tables.relay_events.filter((e) => e.event_type === 'handoff').length;
  const [a, b] = await Promise.all([
    req(`/api/relay/${relaySessionId}/handoff`, { method: 'POST', token: memberToken(), body: { toUserId: ID_MATE } }),
    req(`/api/relay/${relaySessionId}/handoff`, { method: 'POST', token: memberToken(), body: { toUserId: ID_MATE } }),
  ]);
  const statuses = [a.status, b.status].sort();
  assert.deepEqual(statuses, [200, 409]);
  const loser = [a, b].find((r) => r.status === 409);
  assert.equal(loser.json.error, 'not_keyboard_holder');
  // حدث تسليم واحد بس اتسجل رغم الطلبين
  assert.equal(tables.relay_events.filter((e) => e.event_type === 'handoff').length, before + 1);

  const state = await req(`/api/relay/${relaySessionId}`, { token: mateToken() });
  assert.equal(state.json.session.activeHolderUserId, ID_MATE);
  assert.equal(state.json.session.requestedByUserId, null, 'طلب الكيبورد بيتصفى عند التسليم');
});

test('relay handoff: لنفسك 400، لغير عضو 400، ومن غير الحامل 409', async () => {
  const self = await req(`/api/relay/${relaySessionId}/handoff`, { method: 'POST', token: mateToken(), body: { toUserId: ID_MATE } });
  assert.equal(self.status, 400);

  const outsiderTarget = await req(`/api/relay/${relaySessionId}/handoff`, { method: 'POST', token: mateToken(), body: { toUserId: ID_SOLO } });
  assert.equal(outsiderTarget.status, 400);

  const notHolder = await req(`/api/relay/${relaySessionId}/handoff`, { method: 'POST', token: memberToken(), body: { toUserId: ID_MATE } });
  assert.equal(notHolder.status, 409);
  assert.equal(notHolder.json.error, 'not_keyboard_holder');
});

/* ============================ Relay: utilization والمدة ============================ */

test('relay utilization: مدة الحيازة بتتكتب في حدث التسليم وتنعكس في الشريط', async () => {
  // رجّع holder_since لورا ١٢٠ ثانية فالمدة المحسوبة واضحة
  const row = tables.relay_sessions.find((s) => s.id === relaySessionId);
  row.holder_since = new Date(Date.now() - 120_000).toISOString();

  const handed = await req(`/api/relay/${relaySessionId}/handoff`, {
    method: 'POST', token: mateToken(), body: { toUserId: ID_MEMBER },
  });
  assert.equal(handed.status, 200);
  const ev = [...tables.relay_events].reverse().find((e) => e.event_type === 'handoff');
  assert.ok(ev.duration_seconds >= 119, `duration=${ev.duration_seconds}`);

  const state = await req(`/api/relay/${relaySessionId}`, { token: memberToken() });
  const mine = state.json.utilization.find((u) => u.userId === ID_MATE);
  assert.ok(mine.totalSeconds >= 119, `mate util=${mine.totalSeconds}`);
  assert.ok(mine.sharePercent > 0);
});

/* ============================ Relay: الـ scratchpad ============================ */

test('relay scratchpad: حفظ بالنسخة الصح، تعارض نسخة 409 بالنسخة الأحدث، وحد 20KB', async () => {
  const state = await req(`/api/relay/${relaySessionId}`, { token: memberToken() });
  const version = state.json.session.version;

  const saved = await req(`/api/relay/${relaySessionId}/scratchpad`, {
    method: 'PATCH', token: mateToken(),
    body: { scratchpad: 'plan: read problem B first', expectedVersion: version },
  });
  assert.equal(saved.status, 200);
  assert.equal(saved.json.session.version, version + 1);
  assert.equal(saved.json.session.scratchpad, 'plan: read problem B first');

  const stale = await req(`/api/relay/${relaySessionId}/scratchpad`, {
    method: 'PATCH', token: memberToken(),
    body: { scratchpad: 'overwrite attempt', expectedVersion: version },
  });
  assert.equal(stale.status, 409);
  assert.equal(stale.json.latestVersion, version + 1);
  assert.equal(stale.json.version, version + 1);

  const tooBig = await req(`/api/relay/${relaySessionId}/scratchpad`, {
    method: 'PATCH', token: memberToken(),
    body: { scratchpad: 'x'.repeat(20_001), expectedVersion: version + 1 },
  });
  assert.equal(tooBig.status, 400);

  const extraField = await req(`/api/relay/${relaySessionId}/scratchpad`, {
    method: 'PATCH', token: memberToken(),
    body: { scratchpad: 'ok', expectedVersion: version + 1, evil: true },
  });
  assert.equal(extraField.status, 400);
});

/* ============================ Relay: الإنهاء ============================ */

test('relay end: بينهي الجلسة ويسجل مدة الحامل، وبعدها العمليات بتترفض', async () => {
  const row = tables.relay_sessions.find((s) => s.id === relaySessionId);
  row.holder_since = new Date(Date.now() - 60_000).toISOString();

  const ended = await req(`/api/relay/${relaySessionId}/end`, { method: 'POST', token: memberToken(), body: {} });
  assert.equal(ended.status, 200);
  assert.equal(ended.json.session.status, 'ended');
  assert.ok(tables.relay_events.some((e) => e.event_type === 'end' && e.user_id === ID_MEMBER && e.duration_seconds >= 59));

  const requestAfter = await req(`/api/relay/${relaySessionId}/request`, { method: 'POST', token: mateToken(), body: {} });
  assert.equal(requestAfter.status, 400);

  const handoffAfter = await req(`/api/relay/${relaySessionId}/handoff`, { method: 'POST', token: memberToken(), body: { toUserId: ID_MATE } });
  assert.equal(handoffAfter.status, 409);
  assert.equal(handoffAfter.json.error, 'session_ended');

  const state = await req(`/api/relay/${relaySessionId}`, { token: mateToken() });
  assert.equal(state.json.session.status, 'ended');
  const mateUtil = state.json.utilization.find((u) => u.userId === ID_MATE);
  assert.ok(mateUtil.totalSeconds >= 119, `mate util=${mateUtil.totalSeconds} (مدة حيازته قبل التسليم)`);
  const memberUtil = state.json.utilization.find((u) => u.userId === ID_MEMBER);
  assert.ok(memberUtil.totalSeconds >= 59, `member util=${memberUtil.totalSeconds} (مدة الـ end)`);
});

/* ============================ Chemistry ============================ */

test('chemistry opt-in: verified يقدر يبدل، غير الموثق 404 cf_not_linked، وحقل زيادة 400', async () => {
  const on = await req('/api/codeforces/team-chemistry/opt-in', {
    method: 'PATCH', token: memberToken(), body: { openForTeam: true },
  });
  assert.equal(on.status, 200, JSON.stringify(on.json?.error ?? ''));
  assert.equal(on.json.openForTeam, true);
  assert.equal(tables.cf_accounts.find((a) => a.user_id === ID_MEMBER).open_for_team, true);

  const unlinked = await req('/api/codeforces/team-chemistry/opt-in', {
    method: 'PATCH', token: soloToken(), body: { openForTeam: true },
  });
  assert.equal(unlinked.status, 404);
  assert.equal(unlinked.json.error, 'cf_not_linked');

  const extra = await req('/api/codeforces/team-chemistry/opt-in', {
    method: 'PATCH', token: memberToken(), body: { openForTeam: false, evil: 1 },
  });
  assert.equal(extra.status, 400);
});

test('chemistry GET: شركاء مرتبين، المغلق وغير الموثق مستبعدين، وصفر حقول خاصة', async () => {
  const res = await req('/api/codeforces/team-chemistry', { token: memberToken() });
  assert.equal(res.status, 200, JSON.stringify(res.json?.error ?? ''));

  const handles = res.json.partners.map((p) => p.handle);
  assert.ok(handles.includes('StrongDp'));
  assert.ok(handles.includes('SameProfile'));
  assert.ok(handles.includes('MathWhiz'));
  assert.ok(!handles.includes('ClosedPro'), 'اللي مش فاتح نفسه مايظهرش');
  assert.ok(!handles.includes('UnverHandle'), 'غير الموثق مايظهرش حتى مع opt-in');
  assert.ok(!handles.includes('MeHandle'), 'أنا مش شريك لنفسي');

  const text = JSON.stringify(res.json);
  assert.ok(!text.includes('@icpc.test'), 'مفيش إيميلات');
  assert.ok(!text.includes('password'), 'مفيش أسرار');
  const allowed = new Set(['handle', 'rating', 'rank', 'pillars', 'topStrengths', 'complementarityScore', 'coveredGaps']);
  for (const p of res.json.partners) {
    for (const key of Object.keys(p)) assert.ok(allowed.has(key), `حقل متسرب: ${key}`);
  }

  assert.deepEqual(Object.keys(res.json.me.pillars).sort(), ['dp_greedy', 'graphs_ds', 'implementation', 'math_geo']);
  for (const v of Object.values(res.json.me.pillars)) assert.ok(v >= 0 && v <= 100);
  assert.ok(res.json.me.pillars.implementation > 50, 'تنفيذي قوي');
  assert.ok(res.json.me.pillars.dp_greedy < 20, 'DP ضعيف عندي');

  const ghost = await req('/api/codeforces/team-chemistry', { token: soloToken() });
  assert.equal(ghost.status, 404);
  assert.equal(ghost.json.error, 'cf_not_linked');
});

test('chemistry scoring: اللي بيغطي DP أخد درجة أعلى بكتير من اللي شبهي، والثغرات مكتوبة', async () => {
  const res = await req('/api/codeforces/team-chemistry', { token: memberToken() });
  const strong = res.json.partners.find((p) => p.handle === 'StrongDp');
  const same = res.json.partners.find((p) => p.handle === 'SameProfile');

  assert.ok(strong.complementarityScore > same.complementarityScore,
    `strong=${strong.complementarityScore} same=${same.complementarityScore}`);
  assert.ok(strong.coveredGaps.includes('dp_greedy'), 'بيغطي ثغرة DP عندي');
  assert.ok(!same.coveredGaps.includes('dp_greedy'), 'شبهي: نفس الضعف');
  // الترتيب التنازلي بالدرجة
  const scores = res.json.partners.map((p) => p.complementarityScore);
  assert.deepEqual(scores, [...scores].sort((a, b) => b - a));

  assert.ok(Array.isArray(res.json.trios) && res.json.trios.length >= 1, 'فيه ثلاثيات مقترحة');
  const trio = res.json.trios[0];
  assert.equal(trio.handles.length, 2);
  assert.ok(trio.coverage.dp_greedy > res.json.me.pillars.dp_greedy, 'الثلاثي بيغطي DP');
});
