/**
 * المصادقة الخاصة بينا بدل Supabase Auth.
 *
 * - كلمة المرور: scrypt (node:crypto) بملح عشوائي لكل مستخدم.
 * - Access token: JWT HS256 قصير العمر (ساعة) بمفتاح JWT_SECRET من البيئة.
 * - Refresh token: عشوائي، بيتخزن hash بس في refresh_tokens، وبيتلغي عند
 *   الخروج أو حذف الحساب، وبيتجدّد (rotation) مع كل استخدام.
 * - توكنات تأكيد الإيميل واستعادة كلمة المرور: عشوائية، hash في auth_tokens،
 *   صلاحية محدودة، وتُستخدم مرة واحدة.
 */
import { createHmac, randomBytes, scrypt, timingSafeEqual, createHash } from 'node:crypto';
import { promisify } from 'node:util';
import { db } from './db.js';
import { config } from '../config.js';

const scryptAsync = promisify(scrypt);
const ACCESS_TTL_SECONDS = 60 * 60;
const REFRESH_TTL_MS = 30 * 24 * 60 * 60 * 1000;

// OWASP scrypt parameters (N=131072, r=8, p=1) with explicit maxmem headroom (256 MiB)
export const SCRYPT_PARAMS = Object.freeze({
  N: Number(process.env.SCRYPT_COST_N || 131072),
  r: 8,
  p: 1,
  maxmem: 256 * 1024 * 1024,
});

// Concurrency cap so heavy password hashing cannot saturate the libuv thread pool
const MAX_CONCURRENT_HASHES = 4;
let activeHashes = 0;
const hashQueue = [];

async function withHashSlot(fn) {
  if (activeHashes >= MAX_CONCURRENT_HASHES) {
    await new Promise((resolve) => hashQueue.push(resolve));
  }
  activeHashes += 1;
  try {
    return await fn();
  } finally {
    activeHashes -= 1;
    const next = hashQueue.shift();
    if (next) next();
  }
}

const sha256 = (value) => createHash('sha256').update(String(value)).digest('hex');
const b64url = (buf) => Buffer.from(buf).toString('base64url');

export async function hashPassword(password) {
  const salt = randomBytes(16);
  const { N, r, p, maxmem } = SCRYPT_PARAMS;
  const derived = await withHashSlot(() => scryptAsync(String(password), salt, 64, { N, r, p, maxmem }));
  return `scrypt:N=${N},r=${r},p=${p}:${salt.toString('base64')}:${derived.toString('base64')}`;
}

export function needsRehash(stored) {
  if (!stored || !String(stored).startsWith('scrypt:')) return true;
  const parts = String(stored).split(':');
  if (parts.length !== 4) return true; // legacy 3-part scrypt:salt:hash
  const match = /^N=(\d+),r=(\d+),p=(\d+)$/.exec(parts[1]);
  if (!match) return true;
  return Number(match[1]) < SCRYPT_PARAMS.N || Number(match[2]) < SCRYPT_PARAMS.r || Number(match[3]) < SCRYPT_PARAMS.p;
}

export async function verifyPassword(password, stored) {
  if (!stored || !String(stored).startsWith('scrypt:')) return false;
  const parts = String(stored).split(':');
  let saltB64;
  let hashB64;
  let opts;
  if (parts.length === 3) {
    // Legacy format: scrypt:<salt>:<hash> (Node defaults: N=16384, r=8, p=1)
    [, saltB64, hashB64] = parts;
    opts = undefined;
  } else if (parts.length === 4) {
    const match = /^N=(\d+),r=(\d+),p=(\d+)$/.exec(parts[1]);
    if (!match) return false;
    const N = Number(match[1]);
    const r = Number(match[2]);
    const p = Number(match[3]);
    if (!Number.isFinite(N) || N < 1024 || N > 1048576 || r < 1 || r > 32 || p < 1 || p > 16) return false;
    [, , saltB64, hashB64] = parts;
    opts = { N, r, p, maxmem: Math.max(256 * 1024 * 1024, 256 * N * r) };
  } else {
    return false;
  }
  const expected = Buffer.from(hashB64, 'base64');
  if (expected.length === 0) return false;
  const salt = Buffer.from(saltB64, 'base64');
  const derived = await withHashSlot(() => (opts
    ? scryptAsync(String(password), salt, expected.length, opts)
    : scryptAsync(String(password), salt, expected.length)));
  return derived.length === expected.length && timingSafeEqual(derived, expected);
}

export function signAccessToken(user) {
  const now = Math.floor(Date.now() / 1000);
  const header = b64url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payload = b64url(JSON.stringify({
    sub: user.id,
    email: user.email,
    iat: now,
    exp: now + ACCESS_TTL_SECONDS,
  }));
  const signature = createHmac('sha256', config.JWT_SECRET).update(`${header}.${payload}`).digest('base64url');
  return { token: `${header}.${payload}.${signature}`, expiresAt: now + ACCESS_TTL_SECONDS };
}

/** يرجّع { id, email, iat, exp } أو null لو التوكن غلط/منتهي. */
export function verifyAccessTokenClaims(token) {
  try {
    const [header, payload, signature] = String(token).split('.');
    if (!header || !payload || !signature) return null;
    const expected = createHmac('sha256', config.JWT_SECRET).update(`${header}.${payload}`).digest();
    const given = Buffer.from(signature, 'base64url');
    if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
    const claims = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    // exp لازم رقم موجود: من غيره المقارنة `undefined < now` بـ false
    // فبيعدي توكن مالوش انتهاء لو اتوقّع يومًا بمفتاح مسرّب.
    if (!claims.sub || typeof claims.exp !== 'number' || claims.exp <= Math.floor(Date.now() / 1000)) return null;
    return {
      id: claims.sub,
      email: claims.email ?? null,
      iat: typeof claims.iat === 'number' ? claims.iat : null,
      exp: claims.exp,
    };
  } catch {
    return null;
  }
}

/** يرجّع { id, email } أو null لو التوكن غلط/منتهي. */
export function verifyAccessToken(token) {
  const claims = verifyAccessTokenClaims(token);
  return claims ? { id: claims.id, email: claims.email } : null;
}

export async function issueSession(user) {
  const access = signAccessToken(user);
  const refreshToken = randomBytes(48).toString('base64url');
  const { error } = await db.from('refresh_tokens').insert({
    user_id: user.id,
    token_hash: sha256(refreshToken),
    expires_at: new Date(Date.now() + REFRESH_TTL_MS).toISOString(),
  });
  if (error) throw error;
  return {
    access_token: access.token,
    refresh_token: refreshToken,
    expires_at: access.expiresAt,
  };
}

/** تجديد الجلسة مع rotation: التوكن القديم بيتلغي فورًا. */
export async function refreshSession(refreshToken) {
  const { rows } = await db.query(
    `UPDATE public.refresh_tokens
     SET revoked_at = now()
     WHERE token_hash = $1 AND revoked_at IS NULL AND expires_at > now()
     RETURNING id, user_id`,
    [sha256(refreshToken)],
  );
  if (rows.length === 0) return null;

  const { data: user, error: userError } = await db
    .from('users')
    .select('id, email')
    .eq('id', rows[0].user_id)
    .maybeSingle();
  if (userError) throw userError;
  if (!user) return null;

  return { user, session: await issueSession(user) };
}

export async function revokeRefreshToken(refreshToken) {
  if (!refreshToken) return;
  await db.from('refresh_tokens')
    .update({ revoked_at: new Date().toISOString() })
    .eq('token_hash', sha256(refreshToken));
}

export async function revokeAllSessions(userId, executor = db) {
  const nowIso = new Date().toISOString();
  const { error } = await executor.from('refresh_tokens')
    .update({ revoked_at: nowIso })
    .eq('user_id', userId);
  if (error) throw error;
  // Immediate access-token revocation cutoff (F3)
  const { error: userErr } = await executor.from('users')
    .update({ sessions_valid_after: nowIso })
    .eq('id', userId);
  // Ignore 42703 (undefined_column) only if migration 0020 has not yet been applied
  if (userErr && userErr.code !== '42703') throw userErr;
}

/** توكن مرة واحدة (تأكيد إيميل / استعادة كلمة مرور). بيرجّع النص الخام للإيميل. */
export async function createAuthToken(userId, purpose, ttlMs) {
  const raw = randomBytes(32).toString('base64url');
  const { error } = await db.from('auth_tokens').insert({
    user_id: userId,
    purpose,
    token_hash: sha256(raw),
    expires_at: new Date(Date.now() + ttlMs).toISOString(),
  });
  if (error) throw error;
  return raw;
}

/**
 * استهلاك توكن مرة واحدة: يرجّع user_id أو null.
 *
 * استعلام واحد شرطي بدل «اقرأ ثم حدّث»: قبل كده كان فيه سباق بين قراءة
 * الصف (used_at فاضي) وبين تحديثه بالـ id، فطلبين متزامنين بنفس الكود
 * (oauth_exchange خاصة) كانوا بيقروا الصف قبل أي تحديث، وكل واحد فيهم
 * بيعمل جلسة — يعني كود الاستبدال بيتستهلك مرتين والتوكن بيبقى مش
 * مرة واحدة فعليًا.
 *
 * UPDATE ... WHERE used_at IS NULL ... RETURNING بتحسم السباق في القاعدة
 * نفسها: صف واحد بس بيعدي الشرط، والتاني بيرجع صفر صفوف. أي نتيجة غير
 * «صف واحد بالظبط» = توكن مش صالح (منتهي / مستخدم / غلط / غرض مختلف).
 */
export async function consumeAuthToken(rawToken, purpose) {
  if (!rawToken || !purpose) return null;
  const { rows } = await db.query(
    `UPDATE public.auth_tokens
     SET used_at = NOW()
     WHERE token_hash = $1 AND purpose = $2 AND used_at IS NULL AND expires_at > NOW()
     RETURNING id, user_id`,
    [sha256(rawToken), purpose],
  );
  if (!Array.isArray(rows) || rows.length !== 1) return null;
  return rows[0].user_id;
}
