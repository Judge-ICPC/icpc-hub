/**
 * Wave 3 — نافذة تجميد ICPC و الـ Resolver على مستوى الـ routes:
 *  - أثناء التجميد: الترتيب من التسليمات قبل freezeAt بصرامة،
 *    واللي بعدها خلايا `? (N)` مجمدة (frozen/frozenAttempts) من
 *    غير ما الحكم يبان، والرد فيه frozen/freeze_at.
 *  - بعد النهاية: النتايج النهائية عادية، و has_frozen_events
 *    بيقول إن فيه تسليمات مجمدة (عشان زرار الـ Resolver).
 *  - GET /:ref/resolver: بالـ slug أو الـ id، و403
 *    contest_not_finished أثناء المسابقة لغير المنظّم.
 *  - freeze_minutes في مخططات الإنشاء/التعديل: 0..180.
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
const LIVE = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const FIN = '11111111-1111-4111-8111-111111111111';
const PA = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
const PB = '12121212-1212-4121-8121-121212121212';

const MIN = 60_000;
const now = Date.now();
const iso = (ms) => new Date(now + ms).toISOString();
const at = (min) => iso(min * MIN);

const LIVE_FREEZE_AT = 5 * MIN - 30 * MIN; // النهاية +5د، التجميد 30د -> من 25د فاتت
const tables = {
  users: [
    { id: ID_MEMBER, email: 'member@icpc.test', handle: 'member', name: 'Member', role: 'student', created_at: '2026-01-01T00:00:00.000Z' },
    { id: ID_SOLO, email: 'solo@icpc.test', handle: 'solo', name: 'Solo', role: 'student', created_at: '2026-01-01T00:00:00.000Z' },
  ],
  contests: [
    // جارية وجوّه نافذة التجميد دلوقتي. created_by = العضو (المنظّم).
    {
      id: LIVE, slug: 'live1', name: 'Live Frozen',
      start_time: at(-120), end_time: at(5), freeze_minutes: 30,
      is_public: true, created_by: ID_MEMBER, team_id: null,
    },
    // خلصت من ساعة، وفيها تسليمات مجمدة.
    {
      id: FIN, slug: 'fin1', name: 'Finished Frozen',
      start_time: at(-180), end_time: at(-60), freeze_minutes: 30,
      is_public: true, created_by: null, team_id: null,
    },
  ],
  contest_problems: [
    { contest_id: LIVE, problem_id: PA, code: 'A', ordinal: 1 },
    { contest_id: LIVE, problem_id: PB, code: 'B', ordinal: 2 },
    { contest_id: FIN, problem_id: PA, code: 'A', ordinal: 1 },
    { contest_id: FIN, problem_id: PB, code: 'B', ordinal: 2 },
  ],
  teams: [{ id: ID_TEAM, name: 'Team One', university: null, coach_id: ID_MEMBER, created_at: '2026-01-01T00:00:00.000Z' }],
  team_members: [{ team_id: ID_TEAM, user_id: ID_MEMBER, role: 'captain' }],
  submissions: [
    // LIVE: قبل التجميد (ظاهر) وبعده (مجمّد)
    { id: 'l1', user_id: ID_MEMBER, problem_id: PA, contest_id: LIVE, verdict: 'accepted', created_at: at(-100), points: 100 },
    { id: 'l2', user_id: ID_MEMBER, problem_id: PB, contest_id: LIVE, verdict: 'wrong_answer', created_at: iso(LIVE_FREEZE_AT + 2 * MIN), points: 0 },
    { id: 'l3', user_id: ID_MEMBER, problem_id: PB, contest_id: LIVE, verdict: 'accepted', created_at: iso(LIVE_FREEZE_AT + 5 * MIN), points: 100 },
    { id: 'l4', user_id: ID_MEMBER, problem_id: PB, contest_id: LIVE, verdict: 'wrong_answer', created_at: iso(LIVE_FREEZE_AT + 6 * MIN), points: 0 },
    { id: 'l5', user_id: ID_SOLO, problem_id: PA, contest_id: LIVE, verdict: 'accepted', created_at: at(-90), points: 100 },
    // تسليم في لحظة التجميد بالظبط: يتحسب مجمّد مش ظاهر (strictly before)
    { id: 'l6', user_id: ID_SOLO, problem_id: PB, contest_id: LIVE, verdict: 'wrong_answer', created_at: iso(LIVE_FREEZE_AT), points: 0 },
    // FIN: نفس الفكرة، بس المسابقة خلصت
    { id: 'f1', user_id: ID_MEMBER, problem_id: PA, contest_id: FIN, verdict: 'accepted', created_at: at(-170), points: 100 },
    { id: 'f2', user_id: ID_MEMBER, problem_id: PB, contest_id: FIN, verdict: 'wrong_answer', created_at: at(-88), points: 0 },
    { id: 'f3', user_id: ID_MEMBER, problem_id: PB, contest_id: FIN, verdict: 'accepted', created_at: at(-85), points: 100 },
    { id: 'f4', user_id: ID_SOLO, problem_id: PA, contest_id: FIN, verdict: 'accepted', created_at: at(-87), points: 100 },
  ],
  problems: [
    { id: PA, slug: 'p1', title: 'P1', topic: 'math', difficulty: 'easy', points: 100 },
    { id: PB, slug: 'p2', title: 'P2', topic: 'math', difficulty: 'easy', points: 100 },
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
let clearMicroCache;

test.before(async () => {
  const { db } = await import('../src/lib/db.js');
  db.from = (table) => new MemoryQuery(table);
  db.query = async () => ({ rows: [] });
  db.rpc = async () => ({ data: null, error: { message: 'rpc disabled in test' } });
  db.transaction = async (cb) => cb({ from: db.from, query: db.query, rpc: db.rpc });

  const { signAccessToken } = await import('../src/lib/authService.js');
  const { contestsRouter } = await import('../src/routes/contests.js');
  ({ clearMicroCache } = await import('../src/lib/microCache.js'));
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

async function req(path, { token = null } = {}) {
  const headers = { 'content-type': 'application/json' };
  if (token) headers.authorization = `Bearer ${token}`;
  const res = await fetch(`${base}${path}`, { headers });
  let json = null;
  try { json = await res.json(); } catch { json = null; }
  return { status: res.status, json };
}

const tokenFor = (user) => globalThis.__sign({ id: user.id, email: user.email }).token;

/* ============================ المخططات ============================ */

test('freeze_minutes في مخططات الإنشاء والتعديل: 0..180 مقبول و181 مرفوض', async () => {
  const { adminContestSchema, adminContestPatchSchema } = await import('../src/lib/validate.js');
  const baseBody = {
    slug: 'freeze-check', name: 'Freeze Check',
    start_time: at(-60), end_time: at(60), is_public: true,
  };
  assert.equal(adminContestSchema.parse({ ...baseBody, freeze_minutes: 30 }).freeze_minutes, 30);
  assert.equal(adminContestSchema.parse({ ...baseBody, freeze_minutes: 0 }).freeze_minutes, 0);
  assert.equal(adminContestSchema.parse({ ...baseBody, freeze_minutes: 180 }).freeze_minutes, 180);
  assert.throws(() => adminContestSchema.parse({ ...baseBody, freeze_minutes: 181 }));
  assert.throws(() => adminContestSchema.parse({ ...baseBody, freeze_minutes: -1 }));
  assert.equal(adminContestPatchSchema.parse({ freeze_minutes: 45 }).freeze_minutes, 45);
  assert.throws(() => adminContestPatchSchema.parse({ freeze_minutes: 181 }));
});

/* ============================ تجميد حي ============================ */

test('أثناء التجميد: الترتيب بيتجمّد والخلايا المعلّقة ? (N) من غير حكم', async () => {
  clearMicroCache();
  const res = await req('/api/contests/live1/scoreboard');
  assert.equal(res.status, 200, JSON.stringify(res.json?.error ?? ''));
  assert.equal(res.json.frozen, true);
  assert.equal(res.json.freeze_at, new Date(now + LIVE_FREEZE_AT).toISOString());
  assert.equal(res.json.has_frozen_events, true);

  const team = res.json.rows.find((r) => r.team === 'Team One');
  const solo = res.json.rows.find((r) => r.team === 'Solo');
  assert.equal(team.cells.A.status, 'solved');
  // القبول المجمّد وواحدة غلط بعده: العدّ بيقف عند القبول (اتنين بس)
  assert.equal(team.cells.B.frozen, true);
  assert.equal(team.cells.B.frozenAttempts, 2);
  assert.equal(team.cells.B.display, '? (2)');
  assert.notEqual(team.cells.B.status, 'solved', 'الحكم المجمّد مايبانش');
  assert.equal(team.solved, 1, 'الترتيب المعروض من قبل التجميد بس');

  // تسليم في لحظة freezeAt بالظبط = مجمّد (strictly before)
  assert.equal(solo.cells.A.status, 'solved');
  assert.equal(solo.cells.B.frozenAttempts, 1);
  assert.equal(solo.cells.B.display, '? (1)');
  assert.equal(solo.solved, 1);
});

test('بعد نهاية المسابقة: النتايج النهائية عادية وhas_frozen_events = true', async () => {
  clearMicroCache();
  const res = await req('/api/contests/fin1/scoreboard');
  assert.equal(res.status, 200);
  assert.equal(res.json.frozen, false);
  assert.equal(res.json.has_frozen_events, true);
  assert.equal(res.json.freeze_at, at(-90));

  const team = res.json.rows.find((r) => r.team === 'Team One');
  assert.equal(team.solved, 2);
  assert.equal(team.cells.B.status, 'solved');
  assert.ok(!team.cells.B.frozenAttempts, 'مفيش خلايا مجمدة بعد النهاية');
});

/* ============================ Resolver ============================ */

test('resolver لمسابقة خلصت: payload كامل بالـ slug وبالـ id', async () => {
  const bySlug = await req('/api/contests/fin1/resolver');
  assert.equal(bySlug.status, 200, JSON.stringify(bySlug.json?.error ?? ''));
  assert.equal(bySlug.json.contest.freezeMinutes, 30);
  assert.equal(bySlug.json.contest.freezeAt, at(-90));
  assert.equal(bySlug.json.hasFrozenEvents, true);
  assert.equal(bySlug.json.revealEvents.length, 2);
  const memberFinal = bySlug.json.finalStandings.find((r) => r.displayName === 'Team One');
  assert.equal(memberFinal.solved, 2);
  const soloFinal = bySlug.json.finalStandings.find((r) => r.displayName === 'Solo');
  assert.equal(soloFinal.solved, 1);

  // خلية مجمدة في الـ initialStandings قبل الكشف
  const memberInitial = bySlug.json.initialStandings.find((r) => r.displayName === 'Team One');
  assert.equal(memberInitial.cells.B.frozenAttempts, 2);

  const byId = await req(`/api/contests/${FIN}/resolver`);
  assert.equal(byId.status, 200);
  assert.equal(byId.json.hasFrozenEvents, true);
});

test('resolver أثناء المسابقة: 403 contest_not_finished لغير المنظّم، و200 للمنظّم', async () => {
  const guest = await req('/api/contests/live1/resolver');
  assert.equal(guest.status, 403);
  assert.equal(guest.json.error, 'contest_not_finished');

  const outsider = await req('/api/contests/live1/resolver', { token: tokenFor(tables.users[1]) });
  assert.equal(outsider.status, 403);
  assert.equal(outsider.json.error, 'contest_not_finished');

  // المنظّم (created_by) يقدر يبص على الكشف حتى وهي شغالة
  const organizer = await req('/api/contests/live1/resolver', { token: tokenFor(tables.users[0]) });
  assert.equal(organizer.status, 200, JSON.stringify(organizer.json?.error ?? ''));
  assert.equal(organizer.json.hasFrozenEvents, true);
});

test('resolver لمسابقة مش موجودة: 404', async () => {
  const res = await req('/api/contests/nope1/resolver');
  assert.equal(res.status, 404);
});
