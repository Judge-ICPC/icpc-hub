/**
 * دورة حياة الحساب على مستوى الـHTTP: تسجيل، تأكيد إيميل، دخول، وحذف حساب.
 *
 * `routes/auth.js` كانت 60% تغطية، والفروع الناقصة هي اللي بتحمي الحسابات:
 *   • التسجيل مايفضحش إن الإيميل مسجّل، والدور من العميل مايتعدّاش student/coach.
 *   • حساب مش مؤكد مايدخلش، والرسالة تقوله يعمل إيه.
 *   • حذف الحساب محتاج الباسورد + تأكيد صريح.
 *
 * الراوتر الحقيقي فوق قاعدة بيانات في الذاكرة، والباسوردات بهاش حقيقي
 * (نفس hashPassword اللي السيرفر بيستخدمه).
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

const CONFIRMED = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const UNCONFIRMED = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const PASSWORD = 'Str0ngPassw0rd!';

let tables;
let hashPassword;
let tokenFor;

function resetTables() {
  tables = {
    users: [],
    refresh_tokens: [],
    auth_tokens: [],
    audit_log: [],
    submissions: [],
    teams: [],
    team_members: [],
    user_identities: [],
    oauth_states: [],
    login_attempts: [],
    login_lockouts: [],
    rate_limit_hits: [],
  };
}

function project(row, columns) {
  if (!row) return row;
  if (!columns || columns === '*') return { ...row };
  const cols = String(columns).split(',').map((c) => c.trim()).filter(Boolean);
  const out = {};
  for (const c of cols) {
    const name = c.split(/[:( ]/)[0].trim().split('!')[0];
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
  db.query = async (sql, params = []) => {
    const s = String(sql).replace(/\s+/g, ' ').trim().toLowerCase();
    // تحديث التوكن المستخدم مرة واحدة (consumeAuthToken) — نفس الشكل اللي في authService
    if (s.startsWith('update public.auth_tokens')) {
      const [hash, purpose] = params;
      const row = tables.auth_tokens.find(
        (t) => t.token_hash === hash && t.purpose === purpose && (t.used_at ?? null) === null,
      );
      if (!row) return { rows: [] };
      row.used_at = new Date().toISOString();
      return { rows: [{ id: row.id, user_id: row.user_id }] };
    }
    return { rows: [] };
  };
  db.rpc = async () => ({ data: null, error: { message: 'rpc disabled in test' } });
  db.transaction = async (cb) => cb({ from: db.from, query: db.query, rpc: db.rpc });

  const { signAccessToken, hashPassword: hashPw } = await import('../src/lib/authService.js');
  hashPassword = hashPw;
  const { authRouter } = await import('../src/routes/auth.js');
  tokenFor = (id) => signAccessToken(tables.users.find((u) => u.id === id)).token;

  const app = express();
  app.use(express.json());
  app.use('/api/auth', authRouter);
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

test.beforeEach(async () => {
  resetTables();
  const hash = await hashPassword(PASSWORD);
  tables.users.push(
    { id: CONFIRMED, email: 'confirmed@icpc.test', handle: 'confirmed', name: 'Confirmed', role: 'student', password_hash: hash, email_confirmed_at: '2026-01-01T00:00:00.000Z' },
    { id: UNCONFIRMED, email: 'unconfirmed@icpc.test', handle: 'unconfirmed', name: 'Unconfirmed', role: 'student', password_hash: hash, email_confirmed_at: null },
  );
});

test('التسجيل: الباسورد القصير = 400', async () => {
  const res = await req('/api/auth/register', {
    method: 'POST',
    body: { email: 'new@icpc.test', password: 'short', name: 'New' },
  });
  assert.equal(res.status, 400);
});

test('التسجيل: إيميل مسجّل = 202 بنفس الرد (مفيش كشف للإيميلات)', async () => {
  const existing = await req('/api/auth/register', {
    method: 'POST',
    body: { email: 'confirmed@icpc.test', password: PASSWORD, name: 'Dup' },
  });
  const fresh = await req('/api/auth/register', {
    method: 'POST',
    body: { email: 'brand-new@icpc.test', password: PASSWORD, name: 'Fresh' },
  });
  assert.equal(existing.status, 202);
  assert.equal(fresh.status, 202);
  assert.deepEqual(existing.json, fresh.json, 'الرد واحد بالحرف في الحالتين');
  assert.equal(tables.users.filter((u) => u.email === 'confirmed@icpc.test').length, 1, 'مفيش تكرار');
});

test('التسجيل: طلب دور admin من العميل بيبقى student', async () => {
  await req('/api/auth/register', {
    method: 'POST',
    body: { email: 'sneaky@icpc.test', password: PASSWORD, name: 'Sneaky', role: 'admin' },
  });
  const created = tables.users.find((u) => u.email === 'sneaky@icpc.test');
  assert.ok(created, 'الحساب اتcreate');
  assert.equal(created.role, 'student', 'الدور مايتعدّاش student/coach');
});

test('تأكيد الإيميل: توكن غلط = 400', async () => {
  const res = await req('/api/auth/confirm-email', { method: 'POST', body: { token: 'nope' } });
  assert.equal(res.status, 400);
});

test('الدخول: باسورد غلط = 401', async () => {
  const res = await req('/api/auth/login', {
    method: 'POST',
    body: { email: 'confirmed@icpc.test', password: 'WrongPassword1' },
  });
  assert.equal(res.status, 401);
});

test('الدخول: حساب مش مؤكد = 403 برسالة فيها طريقة التأكيد', async () => {
  const res = await req('/api/auth/login', {
    method: 'POST',
    body: { email: 'unconfirmed@icpc.test', password: PASSWORD },
  });
  assert.equal(res.status, 403);
  assert.equal(res.json.error.code, 'email_not_confirmed');
  assert.ok(res.json.error.resend, 'فيه مسار لإعادة الإرسال');
});

test('الدخول: حساب مؤكد باسورد صح = 200 بتوكن', async () => {
  const res = await req('/api/auth/login', {
    method: 'POST',
    body: { email: 'confirmed@icpc.test', password: PASSWORD },
  });
  assert.equal(res.status, 200);
  assert.ok(res.json.session?.access_token, 'فيه access token في session');
  assert.equal(res.json.user.role, 'student');
});

test('حذف الحساب: من غير جلسة = 401', async () => {
  const res = await req('/api/auth/delete-account', { method: 'POST', body: { password: PASSWORD, confirm: 'DELETE' } });
  assert.equal(res.status, 401);
});

test('حذف الحساب: من غير تأكيد DELETE = 400 والحساب بيفضل', async () => {
  const res = await req('/api/auth/delete-account', {
    method: 'POST',
    token: tokenFor(CONFIRMED),
    body: { password: PASSWORD, confirm: 'yes' },
  });
  assert.equal(res.status, 400);
  assert.ok(tables.users.some((u) => u.id === CONFIRMED), 'الحساب لسه موجود');
});

test('حذف الحساب: باسورد غلط = 403/400 والحساب بيفضل', async () => {
  const res = await req('/api/auth/delete-account', {
    method: 'POST',
    token: tokenFor(CONFIRMED),
    body: { password: 'WrongPassword1', confirm: 'DELETE' },
  });
  assert.ok([400, 403].includes(res.status), `رد متوقع 4xx، جه ${res.status}`);
  assert.ok(tables.users.some((u) => u.id === CONFIRMED), 'الحساب مااتمسحش');
});
