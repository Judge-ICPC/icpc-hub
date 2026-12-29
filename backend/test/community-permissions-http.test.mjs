/**
 * صلاحيات المجتمع على مستوى الـHTTP: إعلانات، كتابة على مسائل مقفولة،
 * وتعديل/حذف المنشورات.
 *
 * `routes/community.js` كانت 39% تغطية. القواعد اللي بتتأكد هنا:
 *   • الإعلانات العامة للأدمن بس — المدرب والطالب بياخدوا 403.
 *   • أي كتابة (سؤال/رد/تعديل/حذف) على مسألة مقفولة بمسابقة لسه مابدأتش = 403
 *     (وإلا المنتدى يبقى طريق ملتوٍ لتسريب المسألة).
 *   • التعديل والحذف لصاحب المنشور أو الأدمن بس.
 *   • الحذف ناعم: النص بيختفي والصف بيفضل.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { randomUUID } from 'node:crypto';
import express from 'express';

process.env.NODE_ENV = 'test';
process.env.RATE_LIMIT_STORE = 'memory';
process.env.DATABASE_URL = 'postgres://test:test@127.0.0.1:5432/icpc_test';
process.env.JWT_SECRET = 'a'.repeat(40);
process.env.JUDGE_SERVICE_TOKEN = 'c'.repeat(32);
process.env.ALLOWED_ORIGINS = 'http://localhost:5199';
process.env.TRUST_PROXY = '0';

const AUTHOR = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const OTHER = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const ADMIN = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const COACH = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const PROBLEM = '11111111-1111-4111-8111-111111111111';
const SEALED_PROBLEM = '22222222-2222-4222-8222-222222222222';
const POST = '33333333-3333-4333-8333-333333333333';
const FUTURE_CONTEST = '44444444-4444-4444-8444-444444444444';

let tables;

function resetTables() {
  tables = {
    users: [
      { id: AUTHOR, email: 'author@icpc.test', handle: 'author', name: 'Author', role: 'student' },
      { id: OTHER, email: 'other@icpc.test', handle: 'other', name: 'Other', role: 'student' },
      { id: ADMIN, email: 'admin@icpc.test', handle: 'admin', name: 'Admin', role: 'admin' },
      { id: COACH, email: 'coach@icpc.test', handle: 'coach', name: 'Coach', role: 'coach' },
    ],
    problems: [
      { id: PROBLEM, slug: 'open-one', title: 'Open', is_published: true },
      { id: SEALED_PROBLEM, slug: 'sealed-one', title: 'Sealed', is_published: true },
    ],
    posts: [
      {
        id: POST,
        kind: 'question',
        problem_id: PROBLEM,
        parent_id: null,
        title: null,
        body: 'سؤال عن المسألة',
        author_id: AUTHOR,
        is_deleted: false,
        edited_at: null,
        created_at: '2026-12-27T08:00:00.000Z',
        author: { id: AUTHOR, name: 'Author', handle: 'author', role: 'student' },
      },
    ],
    contests: [
      {
        id: FUTURE_CONTEST,
        slug: 'future',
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
        const author = tables.users.find((u) => u.id === item.author_id);
        const row = {
          id: item.id ?? randomUUID(),
          created_at: new Date().toISOString(),
          is_deleted: false,
          ...item,
          author: author ? { id: author.id, name: author.name, handle: author.handle, role: author.role } : null,
        };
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
  const { communityRouter } = await import('../src/routes/community.js');
  tokenFor = (id) => signAccessToken(tables.users.find((u) => u.id === id)).token;

  const app = express();
  app.use(express.json());
  app.use('/api/community', communityRouter);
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

test('الإعلانات: المدرب والطالب 403، والأدمن 201', async () => {
  const byCoach = await req('/api/community/announcements', {
    method: 'POST',
    token: tokenFor(COACH),
    body: { title: 'إعلان', body: 'نص الإعلان' },
  });
  assert.equal(byCoach.status, 403);

  const byStudent = await req('/api/community/announcements', {
    method: 'POST',
    token: tokenFor(AUTHOR),
    body: { title: 'إعلان', body: 'نص الإعلان' },
  });
  assert.equal(byStudent.status, 403);

  const byAdmin = await req('/api/community/announcements', {
    method: 'POST',
    token: tokenFor(ADMIN),
    body: { title: 'إعلان', body: 'نص الإعلان' },
  });
  assert.equal(byAdmin.status, 201);
  assert.equal(tables.posts.filter((p) => p.kind === 'announcement').length, 1);
});

test('الكتابة: سؤال على مسألة مقفولة = 403 ومفيش صف جديد', async () => {
  const before = tables.posts.length;
  const res = await req('/api/community/posts', {
    method: 'POST',
    token: tokenFor(AUTHOR),
    body: { problem_id: SEALED_PROBLEM, body: 'فكرة الحل إيه؟' },
  });
  assert.equal(res.status, 403);
  assert.equal(tables.posts.length, before, 'مفيش منشور اتكتب');
});

test('الكتابة: سؤال على مسألة مفتوحة = 201 ورد على السؤال بيبقى reply', async () => {
  const question = await req('/api/community/posts', {
    method: 'POST',
    token: tokenFor(AUTHOR),
    body: { problem_id: PROBLEM, body: 'مش فاهم الشرط التاني' },
  });
  assert.equal(question.status, 201);

  const reply = await req('/api/community/posts', {
    method: 'POST',
    token: tokenFor(OTHER),
    body: { problem_id: PROBLEM, parent_id: question.json.id, body: 'الشرط معناه كذا' },
  });
  assert.equal(reply.status, 201);
  assert.equal(tables.posts.find((p) => p.id === reply.json.id).kind, 'reply');
});

test('التعديل: غير صاحب المنشور = 403، والنص مايتغيّرش', async () => {
  const res = await req(`/api/community/posts/${POST}`, {
    method: 'PATCH',
    token: tokenFor(OTHER),
    body: { body: 'تعديل من حد تاني' },
  });
  assert.equal(res.status, 403);
  assert.equal(tables.posts.find((p) => p.id === POST).body, 'سؤال عن المسألة');
});

test('التعديل: صاحب المنشور = 200 وبيتسجل edited_at', async () => {
  const res = await req(`/api/community/posts/${POST}`, {
    method: 'PATCH',
    token: tokenFor(AUTHOR),
    body: { body: 'سؤال معدّل' },
  });
  assert.equal(res.status, 200);
  const row = tables.posts.find((p) => p.id === POST);
  assert.equal(row.body, 'سؤال معدّل');
  assert.ok(row.edited_at, 'edited_at اتسجل');
});

test('التعديل: الأدمن يقدر يعدّل أي منشور', async () => {
  const res = await req(`/api/community/posts/${POST}`, {
    method: 'PATCH',
    token: tokenFor(ADMIN),
    body: { body: 'تعديل إداري' },
  });
  assert.equal(res.status, 200);
});

test('الحذف: غير صاحب المنشور = 403 والمنشور بيفضل', async () => {
  const res = await req(`/api/community/posts/${POST}`, { method: 'DELETE', token: tokenFor(OTHER) });
  assert.equal(res.status, 403);
  assert.equal(tables.posts.find((p) => p.id === POST).is_deleted, false);
});

test('الحذف: صاحب المنشور = 204 وحذف ناعم (الصف بيفضل)', async () => {
  const res = await req(`/api/community/posts/${POST}`, { method: 'DELETE', token: tokenFor(AUTHOR) });
  assert.equal(res.status, 204);
  const row = tables.posts.find((p) => p.id === POST);
  assert.ok(row, 'الصف لسه موجود');
  assert.equal(row.is_deleted, true, 'حذف ناعم');
});

test('الحذف: منشور محذوف أصلاً = 404', async () => {
  tables.posts.find((p) => p.id === POST).is_deleted = true;
  const res = await req(`/api/community/posts/${POST}`, { method: 'DELETE', token: tokenFor(AUTHOR) });
  assert.equal(res.status, 404);
});

test('كل المسارات: من غير جلسة = 401', async () => {
  for (const [method, path] of [
    ['GET', '/api/community/posts'],
    ['POST', '/api/community/posts'],
    ['PATCH', `/api/community/posts/${POST}`],
    ['DELETE', `/api/community/posts/${POST}`],
    ['GET', '/api/community/announcements'],
  ]) {
    const res = await req(path, { method, body: method === 'GET' ? null : { body: 'x' } });
    assert.equal(res.status, 401, `${method} ${path}`);
  }
});
