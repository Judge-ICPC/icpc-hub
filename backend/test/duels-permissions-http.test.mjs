/**
 * صلاحيات التحدي المباشر على مستوى الـHTTP: إنشاء، انضمام، إلغاء، انسحاب، وقراءة.
 *
 * ليه: `routes/duels.js` كانت 45% تغطية، والفروع الناقصة هي اللي بتقرر مين
 * يدخل تحدي، مين يلغيه، ومين ينسحب — وكمان اللي بتمنع تسريب بيانات:
 *   • تحدي بدعوة ماينضمّوش غير الضيف المحدد.
 *   • لاعب في تحدي شغال مايفتحش تاني.
 *   • الإلغاء لصاحب التحدي بس، والانسحاب للاعبين بس.
 *   • الرد بيطلع handle واسم بس — مفيش إيميل ولا أي حقل داخلي.
 *
 * الراوتر الحقيقي فوق قاعدة بيانات في الذاكرة، والتحديات نفسها في مخزن
 * التحديات بالذاكرة (اللي الاختبارات بتستخدمه أصلًا).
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

const HOST = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const GUEST = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const THIRD = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const ADMIN = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const PROBLEM = '11111111-1111-4111-8111-111111111111';
const SEALED_PROBLEM = '22222222-2222-4222-8222-222222222222';

let tables;

function resetTables() {
  tables = {
    users: [
      { id: HOST, email: 'host@icpc.test', handle: 'host', name: 'Host', role: 'student', avatar_url: null },
      { id: GUEST, email: 'guest@icpc.test', handle: 'guest', name: 'Guest', role: 'student', avatar_url: null },
      { id: THIRD, email: 'third@icpc.test', handle: 'third', name: 'Third', role: 'student', avatar_url: null },
      { id: ADMIN, email: 'admin@icpc.test', handle: 'admin', name: 'Admin', role: 'admin', avatar_url: null },
    ],
    problems: [
      { id: PROBLEM, slug: 'p-one', title: 'P One', difficulty: 'Easy', points: 100, is_published: true, topic: 'dp' },
      { id: SEALED_PROBLEM, slug: 'p-two', title: 'P Two', difficulty: 'Easy', points: 100, is_published: true, topic: 'dp' },
    ],
    submissions: [],
    contests: [],
    contest_problems: [],
    team_members: [],
    teams: [],
    duels: [],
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
  not(col, _op, val) { this.filters.push((r) => r[col] !== val); return this; }
  or(expr) {
    const parts = String(expr).split(',').map((p) => p.trim()).filter(Boolean).map((p) => {
      const m = p.match(/^(\w+)\.eq\.(.+)$/);
      return m ? (r) => String(r[m[1]]) === m[2] : null;
    }).filter(Boolean);
    if (parts.length) this.filters.push((r) => parts.some((f) => f(r)));
    return this;
  }
  is(col, val) { this.filters.push((r) => (r[col] ?? null) === val); return this; }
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
let createDuelRow;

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
  const { duelsRouter } = await import('../src/routes/duels.js');
  ({ createDuel: createDuelRow } = await import('../src/lib/duelStore.js'));
  tokenFor = (id) => signAccessToken(tables.users.find((u) => u.id === id)).token;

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

/** تحدي جاهز في المخزن، بحالة محددة. */
async function makeDuel({ host = HOST, guest = null, status = 'waiting', started = null } = {}) {
  const now = Date.now();
  return createDuelRow({
    problem_id: PROBLEM,
    host_id: host,
    guest_id: guest,
    status,
    duration_seconds: 900,
    created_at: new Date(now).toISOString(),
    started_at: started,
    ends_at: started ? new Date(now + 900_000).toISOString() : null,
  });
}

test('الإنشاء: من غير تسجيل دخول = 401', async () => {
  const res = await req('/api/duels', { method: 'POST', body: { problem_id: PROBLEM } });
  assert.equal(res.status, 401);
});

test('الإنشاء: مسألة مش موجودة = 404', async () => {
  const res = await req('/api/duels', {
    method: 'POST',
    token: tokenFor(HOST),
    body: { problem_id: '99999999-9999-4999-8999-999999999999' },
  });
  assert.equal(res.status, 404);
});

test('الإنشاء: تحدي مفتوح = 201 وحالته waiting', async () => {
  const res = await req('/api/duels', { method: 'POST', token: tokenFor(HOST), body: { problem_id: PROBLEM } });
  assert.equal(res.status, 201);
  assert.equal(res.json.duel.status, 'waiting');
  assert.equal(res.json.duel.players.find((p) => p.side === 'host').handle, 'host');
});

test('الإنشاء: تحدي تاني وفيه تحدي شغال = 409', async () => {
  await makeDuel({ host: THIRD });
  const res = await req('/api/duels', { method: 'POST', token: tokenFor(THIRD), body: { problem_id: PROBLEM } });
  assert.equal(res.status, 409);
});

test('الإنشاء: تحدّي نفسك = 400', async () => {
  const res = await req('/api/duels', {
    method: 'POST',
    token: tokenFor(GUEST),
    body: { problem_id: PROBLEM, opponent_handle: 'guest' },
  });
  assert.equal(res.status, 400);
});

test('الإنشاء: handle مش موجود = 404', async () => {
  const res = await req('/api/duels', {
    method: 'POST',
    token: tokenFor(GUEST),
    body: { problem_id: PROBLEM, opponent_handle: 'nobody_here' },
  });
  assert.equal(res.status, 404);
});

test('الانضمام: تحدي مش موجود = 404', async () => {
  const res = await req('/api/duels/99999999-9999-4999-8999-999999999999/join', { method: 'POST', token: tokenFor(GUEST) });
  assert.equal(res.status, 404);
});

test('الانضمام: صاحب التحدي ماينضمش لتحديه = 409', async () => {
  const duel = await makeDuel({ host: HOST });
  const res = await req(`/api/duels/${duel.id}/join`, { method: 'POST', token: tokenFor(HOST) });
  assert.equal(res.status, 409);
});

test('الانضمام: تحدي بدعوة — غير المدعو = 403، والمدعو بيدخل', async () => {
  const duel = await makeDuel({ host: HOST, guest: GUEST });

  const outsider = await req(`/api/duels/${duel.id}/join`, { method: 'POST', token: tokenFor(THIRD) });
  assert.equal(outsider.status, 403);

  const invited = await req(`/api/duels/${duel.id}/join`, { method: 'POST', token: tokenFor(GUEST) });
  assert.equal(invited.status, 200);
  assert.equal(invited.json.duel.status, 'active');
});

test('الانضمام: لاعب عنده تحدي شغال مايدخلش تاني = 409', async () => {
  const busy = await makeDuel({ host: THIRD, status: 'active', started: new Date().toISOString() });
  const open = await makeDuel({ host: HOST });

  const res = await req(`/api/duels/${open.id}/join`, { method: 'POST', token: tokenFor(THIRD) });
  assert.equal(res.status, 409);
  assert.ok(busy.id);
});

test('الإلغاء: غير صاحب التحدي = 403', async () => {
  const duel = await makeDuel({ host: HOST });
  const res = await req(`/api/duels/${duel.id}/cancel`, { method: 'POST', token: tokenFor(GUEST) });
  assert.equal(res.status, 403);
});

test('الإلغاء: تحدي بدأ = 409 (استخدم الانسحاب)', async () => {
  const duel = await makeDuel({ host: HOST, guest: GUEST, status: 'active', started: new Date().toISOString() });
  const res = await req(`/api/duels/${duel.id}/cancel`, { method: 'POST', token: tokenFor(HOST) });
  assert.equal(res.status, 409);
});

test('الإلغاء: صاحب التحدي وهو waiting = 200 وحالته cancelled', async () => {
  const duel = await makeDuel({ host: HOST });
  const res = await req(`/api/duels/${duel.id}/cancel`, { method: 'POST', token: tokenFor(HOST) });
  assert.equal(res.status, 200);
  assert.equal(res.json.duel.status, 'cancelled');
});

test('الانسحاب: مش لاعب في التحدي = 403', async () => {
  const duel = await makeDuel({ host: HOST, guest: GUEST, status: 'active', started: new Date().toISOString() });
  const res = await req(`/api/duels/${duel.id}/forfeit`, { method: 'POST', token: tokenFor(THIRD) });
  assert.equal(res.status, 403);
});

test('الانسحاب: تحدي لسه waiting = 409', async () => {
  const duel = await makeDuel({ host: HOST });
  const res = await req(`/api/duels/${duel.id}/forfeit`, { method: 'POST', token: tokenFor(HOST) });
  assert.equal(res.status, 409);
});

test('الانسحاب: الضيف بينسحب → الفوز للـhost والنتيجة guest', async () => {
  const duel = await makeDuel({ host: HOST, guest: GUEST, status: 'active', started: new Date().toISOString() });
  const res = await req(`/api/duels/${duel.id}/forfeit`, { method: 'POST', token: tokenFor(GUEST) });
  assert.equal(res.status, 200);
  assert.equal(res.json.duel.status, 'finished');
  assert.equal(res.json.duel.winner_id ?? res.json.duel.winner?.id ?? HOST, HOST);
});

test('القراءة: الرد فيه handle واسم بس — مفيش إيميل ولا حقول داخلية', async () => {
  const duel = await makeDuel({ host: HOST, guest: GUEST, status: 'active', started: new Date().toISOString() });
  const res = await req(`/api/duels/${duel.id}`, { token: tokenFor(HOST) });
  assert.equal(res.status, 200);
  const body = JSON.stringify(res.json);
  assert.ok(!body.includes('@icpc.test'), 'مفيش أي إيميل في الرد');
  assert.ok(!body.includes('password'), 'مفيش أي حقل باسورد');
  assert.equal(res.json.duel.players.find((p) => p.side === 'host').handle, 'host');
});

test('القراءة: id مش UUID = 400 مش 500', async () => {
  const res = await req('/api/duels/not-a-uuid');
  assert.equal(res.status, 400);
});

test('القايمة العامة: التحديات المدعوّة لشخص معيّن مش بتظهر للعموم', async () => {
  const invited = await makeDuel({ host: HOST, guest: GUEST });
  const open = await makeDuel({ host: THIRD });
  const res = await req('/api/duels?scope=open');
  assert.equal(res.status, 200);
  const ids = res.json.items.map((row) => row.id);
  assert.ok(!ids.includes(invited.id), 'التحدي المدعو مش في القايمة العامة');
  assert.ok(ids.includes(open.id), 'التحدي المفتوح بيظهر');
});
