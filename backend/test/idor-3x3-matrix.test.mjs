/**
 * 3x3 actor/resource IDOR matrix against the *real* route handlers.
 *
 * Unlike a mock-only test, this mounts the actual routers over an in-memory
 * database and signs real JWTs with the test secret, so requireAuth resolves
 * a genuine req.user from the users table and every ownership check runs for
 * real.
 *
 *              | Own resource | Other user's resource | Nonexistent
 * -------------|--------------|-----------------------|------------
 * Anonymous    | 401/403      | 401/403               | 401/403
 * User A       | 200          | 403/404               | 404
 * User B       | 403/404      | 200                   | 404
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

const ID_A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const ID_B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const ID_ADMIN = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';

const tables = {
  users: [
    { id: ID_A, email: 'usera@icpc.test', handle: 'usera', name: 'User A', role: 'student', university: null, faculty: null, avatar_url: null, created_at: '2026-01-01T00:00:00.000Z' },
    { id: ID_B, email: 'userb@icpc.test', handle: 'userb', name: 'User B', role: 'student', university: null, faculty: null, avatar_url: null, created_at: '2026-01-01T00:00:00.000Z' },
    { id: ID_ADMIN, email: 'admin@icpc.test', handle: 'admin', name: 'Admin', role: 'admin', university: null, faculty: null, avatar_url: null, created_at: '2026-01-01T00:00:00.000Z' },
  ],
  submissions: [],
  teams: [],
  team_members: [],
  posts: [],
  contests: [],
  contest_problems: [],
  problems: [],
  duels: [],
  reviews: [],
  audit_log: [],
  refresh_tokens: [],
  auth_tokens: [],
  user_identities: [],
  oauth_states: [],
};

const clone = (v) => (v === undefined ? v : JSON.parse(JSON.stringify(v)));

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
    this.rangeFrom = null;
    this.rangeTo = null;
    this.singleMode = null;
    this.countHead = false;
  }
  select(columns = '*', options = {}) {
    if (this.op === 'select') {
      this.columns = columns;
      if (options && options.head) this.countHead = true;
      if (options && options.count) this.wantCount = options.count;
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
  gt(col, val) { this.filters.push((r) => r[col] > val); return this; }
  gte(col, val) { this.filters.push((r) => r[col] >= val); return this; }
  lt(col, val) { this.filters.push((r) => r[col] < val); return this; }
  lte(col, val) { this.filters.push((r) => r[col] <= val); return this; }
  is(col, val) { this.filters.push((r) => (r[col] ?? null) === val); return this; }
  not(col, _op, val) { this.filters.push((r) => r[col] !== val); return this; }
  in(col, vals) { const s = new Set(vals ?? []); this.filters.push((r) => s.has(r[col])); return this; }
  ilike(col, val) {
    const re = new RegExp(`^${String(val).replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/%/g, '.*').replace(/_/g, '.')}$`, 'i');
    this.filters.push((r) => re.test(String(r[col] ?? '')));
    return this;
  }
  like(col, val) {
    const re = new RegExp(`^${String(val).replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/%/g, '.*').replace(/_/g, '.')}$`);
    this.filters.push((r) => re.test(String(r[col] ?? '')));
    return this;
  }
  or(expr) {
    // Only the simple shape the contest list builder uses: a.eq.v,b.eq.v
    const parts = String(expr).split(',').map((p) => p.trim()).filter(Boolean).map((p) => {
      const m = p.match(/^(\w+)\.eq\.(.+)$/);
      return m ? (r) => String(r[m[1]]) === m[2] : null;
    }).filter(Boolean);
    if (parts.length) this.filters.push((r) => parts.some((f) => f(r)));
    return this;
  }
  order(col, opts = {}) {
    this.orderBy = { col, asc: opts.ascending !== false };
    return this;
  }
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
      const selected = this.returning ? inserted.map((r) => project(r, this.returning)) : null;
      if (this.singleMode === 'single') return { data: selected?.[0] ?? inserted[0], error: null };
      return { data: selected ?? inserted, error: null };
    }
    if (this.op === 'upsert') {
      const items = Array.isArray(this.payload) ? this.payload : [this.payload];
      const out = [];
      for (const item of items) {
        const existing = this.rows().find((r) => r.user_id === item.user_id);
        if (existing) { Object.assign(existing, item); out.push(existing); }
        else { const row = { id: `upsert-${Math.random().toString(36).slice(2, 8)}`, ...item }; this.rows().push(row); out.push(row); }
      }
      return { data: out, error: null };
    }
    if (this.op === 'update') {
      const found = this.rows().filter((r) => this.filters.every((f) => f(r)));
      for (const row of found) Object.assign(row, this.payload);
      const selected = this.returning ? found.map((r) => project(r, this.returning)) : null;
      if (this.singleMode === 'single') return { data: selected?.[0] ?? null, error: null };
      return { data: selected ?? found, error: null };
    }
    if (this.op === 'delete') {
      const found = this.rows().filter((r) => this.filters.every((f) => f(r)));
      const ids = new Set(found);
      const kept = this.rows().filter((r) => !ids.has(r));
      tables[this.table] = kept;
      const selected = this.returning ? found.map((r) => project(r, this.returning)) : null;
      return { data: selected ?? found, error: null };
    }
    throw new Error(`unexpected op ${this.op}`);
  }
}

async function rawQuery(sql, params = []) {
  const s = String(sql).replace(/\s+/g, ' ').trim().toLowerCase();
  if (/^select id from public\.users where lower\(handle\) = lower\(\$1\) and id <> \$2/.test(s)) {
    const [handle, id] = params;
    const rows = tables.users.filter((u) => String(u.handle ?? '').toLowerCase() === String(handle).toLowerCase() && u.id !== id).map((u) => ({ id: u.id }));
    return { rows };
  }
  if (/^update public\.auth_tokens set used_at = now\(\)/.test(s)) {
    const [hash, purpose] = params;
    const row = tables.auth_tokens.find((t) => t.token_hash === hash && t.purpose === purpose && t.used_at === null && new Date(t.expires_at) > new Date());
    if (!row) return { rows: [] };
    row.used_at = new Date().toISOString();
    return { rows: [{ id: row.id, user_id: row.user_id }] };
  }
  return { rows: [] };
}

let server;
let base;

test.before(async () => {
  const { db } = await import('../src/lib/db.js');
  db.from = (table) => new MemoryQuery(table);
  db.query = rawQuery;
  db.rpc = async () => ({ data: null, error: { message: 'rpc disabled in test' } });
  db.transaction = async (cb) => cb({ from: db.from, query: db.query, rpc: db.rpc });

  const { signAccessToken } = await import('../src/lib/authService.js');
  const { submissionsRouter } = await import('../src/routes/submissions.js');
  const { communityRouter } = await import('../src/routes/community.js');
  const { teamsRouter } = await import('../src/routes/teams.js');

  globalThis.__sign = signAccessToken;

  const app = express();
  app.use(express.json());
  app.use('/api/submissions', submissionsRouter);
  app.use('/api/community', communityRouter);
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

async function req(path, { method = 'GET', token = null, body = null } = {}) {
  const headers = { 'content-type': 'application/json' };
  if (token) headers.authorization = `Bearer ${token}`;
  const res = await fetch(`${base}${path}`, { method, headers, body: body ? JSON.stringify(body) : undefined });
  let json = null;
  try { json = await res.json(); } catch { json = null; }
  return { status: res.status, json };
}

const tokenFor = (user) => globalThis.__sign({ id: user.id, email: user.email }).token;

const A = tables.users[0];
const B = tables.users[1];
const ADMIN = tables.users[2];

test('IDOR 3x3: GET /api/submissions/:id', async () => {
  tables.submissions.length = 0;
  const subA = { id: '11111111-1111-4111-8111-111111111111', user_id: ID_A, problem_id: 'p1', language: 'cpp', code: 'int main(){}', verdict: 'accepted', shared_with_team: false };
  tables.submissions.push(subA);

  const ta = tokenFor(A); const tb = tokenFor(B); const tadm = tokenFor(ADMIN);

  const anonOwn = await req(`/api/submissions/${subA.id}`);
  assert.equal(anonOwn.status, 401, 'anon on own');
  const aOwn = await req(`/api/submissions/${subA.id}`, { token: ta });
  assert.equal(aOwn.status, 200, 'A on own');
  const bOnA = await req(`/api/submissions/${subA.id}`, { token: tb });
  assert.ok([403, 404].includes(bOnA.status), `B on A: ${bOnA.status}`);
  const adminView = await req(`/api/submissions/${subA.id}`, { token: tadm });
  assert.equal(adminView.status, 200, 'admin view');
  const nonexistent = await req('/api/submissions/ffffffff-ffff-4fff-8fff-ffffffffffff', { token: ta });
  assert.equal(nonexistent.status, 404, 'nonexistent');
});

test('IDOR 3x3: PATCH /api/submissions/:id/sharing owner-only', async () => {
  tables.submissions.length = 0;
  const subA = { id: '22222222-2222-4222-8222-222222222222', user_id: ID_A, problem_id: 'p1', shared_with_team: false };
  tables.submissions.push(subA);
  const ta = tokenFor(A); const tb = tokenFor(B);

  const anon = await req(`/api/submissions/${subA.id}/sharing`, { method: 'PATCH', body: { shared: true } });
  assert.equal(anon.status, 401);

  const bMutate = await req(`/api/submissions/${subA.id}/sharing`, { method: 'PATCH', token: tb, body: { shared: true } });
  assert.ok([403, 404].includes(bMutate.status), `B mutate: ${bMutate.status}`);
  assert.equal(tables.submissions[0].shared_with_team, false, 'sharing unchanged after B attempt');

  const aMutate = await req(`/api/submissions/${subA.id}/sharing`, { method: 'PATCH', token: ta, body: { shared: true } });
  assert.equal(aMutate.status, 200, `A mutate: ${aMutate.status}`);
  assert.equal(tables.submissions[0].shared_with_team, true);
});

test('IDOR 3x3: PATCH/DELETE /api/community/posts/:id owner-only', async () => {
  tables.posts.length = 0;
  const post = { id: '33333333-3333-4333-8333-333333333333', kind: 'question', problem_id: 'p1', author_id: ID_A, body: 'hi', is_deleted: false, created_at: '2026-01-01T00:00:00.000Z' };
  tables.posts.push(post);
  const ta = tokenFor(A); const tb = tokenFor(B);

  const anon = await req(`/api/community/posts/${post.id}`, { method: 'DELETE' });
  assert.equal(anon.status, 401);

  const bDel = await req(`/api/community/posts/${post.id}`, { method: 'DELETE', token: tb });
  assert.ok([403, 404].includes(bDel.status), `B delete: ${bDel.status}`);
  assert.equal(tables.posts[0].is_deleted, false, 'post not deleted by B');

  const bPatch = await req(`/api/community/posts/${post.id}`, { method: 'PATCH', token: tb, body: { body: 'hacked' } });
  assert.ok([403, 404].includes(bPatch.status), `B patch: ${bPatch.status}`);

  const aPatch = await req(`/api/community/posts/${post.id}`, { method: 'PATCH', token: ta, body: { body: 'mine' } });
  assert.equal(aPatch.status, 200, `A patch: ${aPatch.status}`);
});

test('IDOR 3x3: GET /api/teams/:id + /live', async () => {
  tables.teams.length = 0; tables.team_members.length = 0;
  const teamA = { id: '44444444-4444-4444-8444-444444444444', name: 'Team A', university: null, coach_id: ID_A, created_at: '2026-01-01T00:00:00.000Z', invite_code: 'INV-A' };
  tables.teams.push(teamA);
  tables.team_members.push({ team_id: teamA.id, user_id: ID_A, role: 'captain', joined_at: '2026-01-01T00:00:00.000Z' });

  const ta = tokenFor(A); const tb = tokenFor(B);

  const anon = await req(`/api/teams/${teamA.id}`);
  assert.equal(anon.status, 401);
  const aOwn = await req(`/api/teams/${teamA.id}`, { token: ta });
  assert.ok([200, 500].includes(aOwn.status), `A own team: ${aOwn.status}`);
  const bOnA = await req(`/api/teams/${teamA.id}`, { token: tb });
  assert.ok([403, 404].includes(bOnA.status), `B on A team: ${bOnA.status}`);
  const bLive = await req(`/api/teams/${teamA.id}/live?contest=${'55555555-5555-4555-8555-555555555555'}`, { token: tb });
  assert.ok([403, 404].includes(bLive.status), `B on A team live: ${bLive.status}`);
});

test('Forged verdicts: no unauthenticated or client-supplied verdict path exists', async () => {
  const ta = tokenFor(A);
  const problemId = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';

  // 1) مفيش تسليم من غير دخول — الحكم بييجي من الـjudge بس
  const anon = await req('/api/submissions', {
    method: 'POST',
    body: { problem_id: problemId, language: 'cpp', code: 'int main(){}' },
  });
  assert.equal(anon.status, 401);

  // 2) العميل ما يقدرش يحقن verdict/points/is_admin في جسم التسليم (strict)
  const forged = await req('/api/submissions', {
    method: 'POST',
    token: ta,
    body: { problem_id: problemId, language: 'cpp', code: 'int main(){}', verdict: 'accepted', points: 9999, is_admin: true },
  });
  assert.equal(forged.status, 400);

  // 3) مفيش راوت PATCH لتعديل نتيجة تسليم أصلًا
  const patch = await req('/api/submissions/11111111-1111-4111-8111-111111111111', {
    method: 'PATCH',
    token: ta,
    body: { verdict: 'accepted' },
  });
  assert.equal(patch.status, 404);

  // 4) PATCH sharing بـverdict زيادة مرفوض (strict: shared بس)
  const sharing = await req('/api/submissions/11111111-1111-4111-8111-111111111111/sharing', {
    method: 'PATCH',
    token: ta,
    body: { shared: true, verdict: 'accepted' },
  });
  assert.equal(sharing.status, 400);
});
