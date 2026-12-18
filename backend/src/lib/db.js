/**
 * طبقة قاعدة البيانات — Neon Postgres مباشرة عبر `pg`.
 *
 * الواجهة متوافقة قصدًا مع شكل استعلامات PostgREST اللي الكود كان بيستخدمها
 * (`.from(table).select(cols).eq(col, val).order(...).limit(...)`) عشان النقل
 * من Supabase يشتغل بسلاسة. كل قيمة بتعدي كـ parameter ($1, $2…) ومفيش أي قيمة
 * من العميل بتتلزق في نص SQL؛ أسماء الجداول والأعمدة بتتفحص بـ regex صارم.
 *
 * النتيجة دايمًا `{ data, error, count }`: الخطأ بيرجع في `error` بدل ما يترمي.
 */
import pg from 'pg';
import { config } from '../config.js';

const { Pool } = pg;

export const pool = new Pool({
  connectionString: config.DATABASE_URL,
  ssl: /sslmode=require|neon\.tech/.test(config.DATABASE_URL) ? { rejectUnauthorized: true } : undefined,
  max: 5,
  idleTimeoutMillis: 10000,
  // كل نداء ليه سقف زمني: اتصال، وطلب على السيرفر، وقراءة عند العميل.
  // من غيرهم أي بطء في الداتابيز بيعلّق الطلب (وعطل ١٧ ديسمبر كان كده).
  connectionTimeoutMillis: config.DB_TIMEOUT_MS,
  statement_timeout: config.DB_TIMEOUT_MS,
  query_timeout: config.DB_TIMEOUT_MS,
});

const IDENT = /^[a-z_][a-z0-9_]*$/i;

function ident(name) {
  const clean = String(name).trim();
  if (!IDENT.test(clean)) throw new Error(`invalid identifier: ${clean}`);
  return `"${clean}"`;
}

function colRef(name, defaultTable = null) {
  const clean = String(name).trim();
  const dot = clean.indexOf('.');
  if (dot !== -1) {
    const tbl = clean.slice(0, dot);
    const col = clean.slice(dot + 1);
    return `${ident(tbl)}.${ident(col)}`;
  }
  return defaultTable ? `${ident(defaultTable)}.${ident(clean)}` : ident(clean);
}

/** قيمة جاهزة للـ parameter: الكائنات ومصفوفات الكائنات بتتخزن JSON (jsonb). */
function param(value) {
  if (value === undefined) return null;
  if (Array.isArray(value)) {
    if (value.some((v) => v !== null && typeof v === 'object' && !(v instanceof Date))) {
      return JSON.stringify(value);
    }
    return value;
  }
  if (value !== null && typeof value === 'object' && !(value instanceof Date)) {
    return JSON.stringify(value);
  }
  return value;
}

class QueryBuilder {
  constructor(table, queryable = pool) {
    this.table = table;
    this.queryable = queryable;
    this.op = 'select';
    this.columns = '*';
    this.countExact = false;
    this.headOnly = false;
    this.filters = [];
    this.params = [];
    this.orders = [];
    this.limitN = null;
    this.offsetN = null;
    this.payload = null;
    this.onConflict = null;
    this.returning = null;
    this.singleMode = null; // 'single' | 'maybe'
    this.joins = [];
  }

  #bind(value) {
    this.params.push(param(value));
    return `$${this.params.length}`;
  }

  #defaultTable() {
    return this.op === 'select' ? this.table : null;
  }

  #where(column, operator, value) {
    const col = colRef(column, this.#defaultTable());
    if (value === null && (operator === '=' || operator === '<>')) {
      this.filters.push(`${col} IS ${operator === '<>' ? 'NOT ' : ''}NULL`);
      return this;
    }
    this.filters.push(`${col} ${operator} ${this.#bind(value)}`);
    return this;
  }

  select(columns = '*', options = {}) {
    if (this.op !== 'select') {
      // insert/update/delete/upsert(...).select(cols) = RETURNING
      this.returning = columns;
      return this;
    }
    this.columns = columns;
    if (options?.count === 'exact') this.countExact = true;
    if (options?.head) this.headOnly = true;
    return this;
  }

  insert(rows) { this.op = 'insert'; this.payload = rows; return this; }
  update(patch) { this.op = 'update'; this.payload = patch; return this; }
  delete() { this.op = 'delete'; return this; }
  upsert(rows, options = {}) {
    this.op = 'upsert';
    this.payload = rows;
    this.onConflict = options?.onConflict ?? null;
    return this;
  }

  eq(column, value) { return this.#where(column, '=', value); }
  neq(column, value) { return this.#where(column, '<>', value); }
  gt(column, value) { return this.#where(column, '>', value); }
  gte(column, value) { return this.#where(column, '>=', value); }
  lt(column, value) { return this.#where(column, '<', value); }
  lte(column, value) { return this.#where(column, '<=', value); }
  like(column, value) { return this.#where(column, 'LIKE', value); }
  ilike(column, value) { return this.#where(column, 'ILIKE', value); }

  is(column, value) {
    const col = colRef(column, this.#defaultTable());
    this.filters.push(`${col} IS ${value === null ? 'NULL' : value ? 'TRUE' : 'FALSE'}`);
    return this;
  }

  in(column, values) {
    const list = Array.isArray(values) ? values : [];
    if (!list.length) { this.filters.push('false'); return this; }
    const col = colRef(column, this.#defaultTable());
    const placeholders = list.map((v) => this.#bind(v)).join(', ');
    this.filters.push(`${col} IN (${placeholders})`);
    return this;
  }

  not(column, operator, value) {
    const col = colRef(column, this.#defaultTable());
    if (operator === 'in') {
      const list = Array.isArray(value)
        ? value
        : String(value).replace(/^\(|\)$/g, '').split(',').map((s) => s.trim()).filter(Boolean);
      if (!list.length) return this;
      const placeholders = list.map((v) => this.#bind(v)).join(', ');
      this.filters.push(`${col} NOT IN (${placeholders})`);
      return this;
    }
    if (operator === 'is' && value === null) {
      this.filters.push(`${col} IS NOT NULL`);
      return this;
    }
    throw new Error(`unsupported not() operator: ${operator}`);
  }

  /** .or('col.op.value,col2.op.value') — نفس صيغة PostgREST المستخدمة في الكود. */
  or(expression) {
    const parts = [];
    const defaultTbl = this.#defaultTable();
    for (const chunk of String(expression).split(',')) {
      const match = chunk.trim().match(/^([a-z_][a-z0-9_.]*)\.(eq|neq|gt|gte|lt|lte|ilike|like|is|anyilike)\.(.+)$/i);
      if (!match) throw new Error(`unsupported or() fragment: ${chunk}`);
      const [, column, op, raw] = match;
      const col = colRef(column, defaultTbl);
      if (op === 'is') {
        const value = raw.toLowerCase();
        if (!['null', 'true', 'false'].includes(value)) {
          throw new Error(`unsupported or() is value: ${raw}`);
        }
        parts.push(`${col} IS ${value.toUpperCase()}`);
        continue;
      }
      // امتداد داخلي (مش جزء من PostgREST): بحث جزئي جوه عمود مصفوفة نصية،
      // زي tags. `ILIKE` مباشر على text[] بيفشل في Postgres، فالترجمة
      // لـEXISTS على unnest.
      if (op === 'anyilike') {
        const pattern = this.#bind(raw);
        parts.push(`EXISTS (SELECT 1 FROM unnest(${col}) AS _tag WHERE _tag ILIKE ${pattern})`);
        continue;
      }
      const sqlOp = { eq: '=', neq: '<>', gt: '>', gte: '>=', lt: '<', lte: '<=', ilike: 'ILIKE', like: 'LIKE' }[op];
      const value = raw === 'true' ? true : raw === 'false' ? false : raw;
      parts.push(`${col} ${sqlOp} ${this.#bind(value)}`);
    }
    if (parts.length) this.filters.push(`(${parts.join(' OR ')})`);
    return this;
  }

  order(column, options = {}) {
    const direction = options?.ascending === false ? 'DESC' : 'ASC';
    this.orders.push(`${colRef(column, this.#defaultTable())} ${direction}`);
    return this;
  }

  limit(n) { this.limitN = Number(n); return this; }
  range(from, to) {
    this.offsetN = Number(from);
    this.limitN = Number(to) - Number(from) + 1;
    return this;
  }
  single() { this.singleMode = 'single'; return this; }
  maybeSingle() { this.singleMode = 'maybe'; return this; }

  /** أعمدة select مع تضمين علاقة: alias:table(cols) أو table!inner(cols) أو table (cols). */
  #selectList() {
    this.joins = [];
    const raw = String(this.columns).trim();
    if (raw === '*') return `${ident(this.table)}.*`;
    const parts = [];
    let depth = 0;
    let current = '';
    for (const ch of raw) {
      if (ch === '(') depth += 1;
      if (ch === ')') depth -= 1;
      if (ch === ',' && depth === 0) { parts.push(current); current = ''; } else current += ch;
    }
    if (current.trim()) parts.push(current);

    return parts.map((part) => {
      const piece = part.trim();
      if (piece === '*') return `${ident(this.table)}.*`;
      const embedded = piece.match(/^(?:([a-z_][a-z0-9_]*)\s*:\s*)?([a-z_][a-z0-9_]*)(!inner)?\s*\(([^)]*)\)$/i);
      if (!embedded) return colRef(piece, this.table);
      const [, alias, table, inner, cols] = embedded;
      const outName = alias ?? table;
      const colList = cols.split(',').map((c) => c.trim()).filter(Boolean);
      const jsonPairs = colList.map((c) => `'${c}', ${ident(table)}.${ident(c)}`).join(', ');

      const fk = alias ? `${alias}_id` : `${table.replace(/s$/, '')}_id`;
      const joinCondition = inner
        ? `${ident(table)}.${ident(`${this.table.replace(/s$/, '')}_id`)} = ${ident(this.table)}."id"`
        : `${ident(table)}."id" = ${ident(this.table)}.${ident(fk)}`;
      const joinType = inner ? 'JOIN' : 'LEFT JOIN';
      this.joins.push(`${joinType} ${ident(table)} ON ${joinCondition}`);
      if (inner) {
        return `json_build_object(${jsonPairs}) AS ${ident(outName)}`;
      }
      return `CASE WHEN ${ident(table)}."id" IS NULL THEN NULL ELSE json_build_object(${jsonPairs}) END AS ${ident(outName)}`;
    }).join(', ');
  }

  #whereClause() {
    return this.filters.length ? ` WHERE ${this.filters.join(' AND ')}` : '';
  }

  #build() {
    const table = ident(this.table);
    if (this.op === 'select') {
      const cols = this.headOnly ? '1' : this.#selectList();
      let sql = `SELECT ${cols} FROM ${table}`;
      if (this.joins.length) sql += ` ${this.joins.join(' ')}`;
      sql += this.#whereClause();
      if (this.orders.length) sql += ` ORDER BY ${this.orders.join(', ')}`;
      if (this.limitN !== null) sql += ` LIMIT ${Math.max(0, Math.floor(this.limitN))}`;
      if (this.offsetN !== null) sql += ` OFFSET ${Math.max(0, Math.floor(this.offsetN))}`;
      return sql;
    }
    if (this.op === 'insert' || this.op === 'upsert') {
      const rows = Array.isArray(this.payload) ? this.payload : [this.payload];
      if (!rows.length) throw new Error('insert with no rows');
      const columns = [...new Set(rows.flatMap((r) => Object.keys(r)))];
      const tuples = rows.map((row) => `(${columns.map((c) => this.#bind(row[c] ?? null)).join(', ')})`);
      let sql = `INSERT INTO ${table} (${columns.map(ident).join(', ')}) VALUES ${tuples.join(', ')}`;
      if (this.op === 'upsert') {
        const conflictCols = this.onConflict
          ? this.onConflict.split(',').map((c) => ident(c.trim())).join(', ')
          : ident(columns[0]);
        const conflictSet = new Set(
          (this.onConflict ? this.onConflict.split(',') : [columns[0]]).map((x) => x.trim()),
        );
        const updates = columns
          .filter((c) => !conflictSet.has(c))
          .map((c) => `${ident(c)} = EXCLUDED.${ident(c)}`);
        sql += ` ON CONFLICT (${conflictCols}) ${updates.length ? `DO UPDATE SET ${updates.join(', ')}` : 'DO NOTHING'}`;
      }
      if (this.returning) {
        sql += ` RETURNING ${this.returning === '*' ? '*' : this.returning.split(',').map((c) => ident(c.trim())).join(', ')}`;
      }
      return sql;
    }
    if (this.op === 'update') {
      const entries = Object.entries(this.payload ?? {});
      if (!entries.length) throw new Error('update with no fields');
      const sets = entries.map(([c, v]) => `${ident(c)} = ${this.#bind(v)}`).join(', ');
      let sql = `UPDATE ${table} SET ${sets}${this.#whereClause()}`;
      if (this.returning) {
        sql += ` RETURNING ${this.returning === '*' ? '*' : this.returning.split(',').map((c) => ident(c.trim())).join(', ')}`;
      }
      return sql;
    }
    if (this.op === 'delete') {
      let sql = `DELETE FROM ${table}${this.#whereClause()}`;
      if (this.returning) {
        sql += ` RETURNING ${this.returning === '*' ? '*' : this.returning.split(',').map((c) => ident(c.trim())).join(', ')}`;
      }
      return sql;
    }
    throw new Error(`unknown operation ${this.op}`);
  }

  async #run() {
    try {
      const sql = this.#build();
      let count = null;
      if (this.countExact && this.op === 'select') {
        if (this.headOnly) this.#selectList();
        const joinSql = this.joins.length ? ` ${this.joins.join(' ')}` : '';
        const countSql = `SELECT count(*)::int AS n FROM ${ident(this.table)}${joinSql}${this.#whereClause()}`;
        const counted = await this.queryable.query(countSql, this.params);
        count = counted.rows[0]?.n ?? 0;
      }
      if (this.headOnly) return { data: null, error: null, count };
      const result = await this.queryable.query(sql, this.params);
      const rows = result.rows ?? [];
      if (this.singleMode === 'single') {
        if (rows.length !== 1) {
          return { data: null, error: { code: 'PGRST116', message: 'no rows' }, count };
        }
        return { data: rows[0], error: null, count };
      }
      if (this.singleMode === 'maybe') {
        return { data: rows[0] ?? null, error: null, count };
      }
      if (this.op !== 'select' && !this.returning) return { data: null, error: null, count };
      return { data: rows, error: null, count };
    } catch (error) {
      return { data: null, error, count: null };
    }
  }

  then(resolve, reject) {
    return this.#run().then(resolve, reject);
  }
}

export const db = {
  from(table) {
    return new QueryBuilder(table);
  },
  /** نداء دالة Postgres: rpc('rate_limit_hit', { p_bucket, ... }) */
  async rpc(name, args = {}) {
    try {
      const entries = Object.entries(args);
      const placeholders = entries.map(([key], i) => `${ident(key)} := $${i + 1}`).join(', ');
      const sql = `SELECT * FROM ${ident(name)}(${placeholders})`;
      const result = await pool.query(sql, entries.map(([, v]) => param(v)));
      if (result.rows.length === 1 && result.fields?.length === 1 && result.fields[0].name === name) {
        return { data: result.rows[0][name], error: null };
      }
      return { data: result.rows, error: null };
    } catch (error) {
      return { data: null, error };
    }
  },
  async query(sql, params = []) {
    return pool.query(sql, params);
  },
  /** نفّذ مجموعة استعلامات في معاملة واحدة على اتصال Postgres مخصص. */
  async transaction(callback) {
    const client = await pool.connect();
    let began = false;
    try {
      await client.query('BEGIN');
      began = true;
      const tx = {
        from(table) {
          return new QueryBuilder(table, client);
        },
        query(sql, params = []) {
          return client.query(sql, params);
        },
      };
      const result = await callback(tx);
      await client.query('COMMIT');
      return result;
    } catch (error) {
      if (began) {
        await client.query('ROLLBACK').catch(() => {});
      }
      throw error;
    } finally {
      client.release();
    }
  },
};

/** قراءة كل الصفوف صفحة ورا صفحة (نفس عقد selectAllRows القديم). */
export async function selectAllRows(makeQuery, { pageSize = 1000, maxPages = 500 } = {}) {
  const rows = [];
  for (let page = 0; page < maxPages; page += 1) {
    const from = page * pageSize;
    const { data, error } = await makeQuery().range(from, from + pageSize - 1);
    if (error) throw error;
    const batch = Array.isArray(data) ? data : [];
    rows.push(...batch);
    if (batch.length < pageSize) return rows;
  }
  return rows;
}

/** بيحوّل كود خطأ Postgres لرد HTTP مفهوم من غير ما نسرب تفاصيل القاعدة. */
export function mapDbError(error) {
  const code = String(error?.code ?? '');
  if (code === '23505') return { status: 409, code: 'conflict' };
  if (code === '23503') return { status: 400, code: 'bad_reference' };
  if (code === '23514' || code === '23502' || code === '22P02') {
    return { status: 400, code: 'invalid_input' };
  }
  if (code === '42501') return { status: 403, code: 'forbidden' };
  if (code === 'PGRST116') return { status: 404, code: 'not_found' };
  return { status: 500, code: 'internal_error' };
}
