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

const sha256 = (value) => createHash('sha256').update(String(value)).digest('hex');
const b64url = (buf) => Buffer.from(buf).toString('base64url');

export async function hashPassword(password) {
  const salt = randomBytes(16);
  const derived = await scryptAsync(String(password), salt, 64);
  return `scrypt:${salt.toString('base64')}:${derived.toString('base64')}`;
}

export async function verifyPassword(password, stored) {
  if (!stored || !String(stored).startsWith('scrypt:')) return false;
  const [, saltB64, hashB64] = String(stored).split(':');
  const expected = Buffer.from(hashB64, 'base64');
  const derived = await scryptAsync(String(password), Buffer.from(saltB64, 'base64'), expected.length);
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

/** يرجّع { id, email } أو null لو التوكن غلط/منتهي. */
export function verifyAccessToken(token) {
  try {
    const [header, payload, signature] = String(token).split('.');
    if (!header || !payload || !signature) return null;
    const expected = createHmac('sha256', config.JWT_SECRET).update(`${header}.${payload}`).digest();
    const given = Buffer.from(signature, 'base64url');
    if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
    const claims = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (!claims.sub || claims.exp < Math.floor(Date.now() / 1000)) return null;
    return { id: claims.sub, email: claims.email ?? null };
  } catch {
    return null;
  }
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
  const { data: row, error } = await db
    .from('refresh_tokens')
    .select('id, user_id, expires_at, revoked_at')
    .eq('token_hash', sha256(refreshToken))
    .maybeSingle();
  if (error) throw error;
  if (!row || row.revoked_at || new Date(row.expires_at) < new Date()) return null;

  const { data: user, error: userError } = await db
    .from('users')
    .select('id, email')
    .eq('id', row.user_id)
    .maybeSingle();
  if (userError) throw userError;
  if (!user) return null;

  await db.from('refresh_tokens')
    .update({ revoked_at: new Date().toISOString() })
    .eq('id', row.id);
  return { user, session: await issueSession(user) };
}

export async function revokeRefreshToken(refreshToken) {
  if (!refreshToken) return;
  await db.from('refresh_tokens')
    .update({ revoked_at: new Date().toISOString() })
    .eq('token_hash', sha256(refreshToken));
}

export async function revokeAllSessions(userId) {
  await db.from('refresh_tokens')
    .update({ revoked_at: new Date().toISOString() })
    .eq('user_id', userId);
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

/** استهلاك توكن مرة واحدة: يرجّع user_id أو null. */
export async function consumeAuthToken(rawToken, purpose) {
  const { data: row, error } = await db
    .from('auth_tokens')
    .select('id, user_id, expires_at, used_at')
    .eq('token_hash', sha256(rawToken))
    .eq('purpose', purpose)
    .maybeSingle();
  if (error) throw error;
  if (!row || row.used_at || new Date(row.expires_at) < new Date()) return null;
  await db.from('auth_tokens')
    .update({ used_at: new Date().toISOString() })
    .eq('id', row.id);
  return row.user_id;
}
