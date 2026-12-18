/**
 * مساعدات تسجيل الدخول عبر OAuth 2.0 (Google و GitHub) — بدون مكتبات إضافية.
 */
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { config } from '../config.js';
import { db } from './db.js';
import { revokeAllSessions } from './authService.js';
import { cleanText } from './sanitize.js';

export const OAUTH_COOKIE_NAME = 'icpc_oauth_nonce';
export const OAUTH_STATE_TTL_SECONDS = 10 * 60;
const OAUTH_TIMEOUT_MS = 10_000;
const IDENTITY_UNIQUE_CONSTRAINT = 'user_identities_provider_uid_key';

const hashOAuthNonce = (nonce) => createHash('sha256').update(String(nonce)).digest('hex');

export async function persistOAuthState(provider, nonce) {
  await db.query('DELETE FROM public.oauth_states WHERE expires_at <= now()');
  await db.query(
    `INSERT INTO public.oauth_states (provider, nonce_hash, expires_at)
     VALUES ($1, $2, $3)`,
    [provider, hashOAuthNonce(nonce), new Date(Date.now() + OAUTH_STATE_TTL_SECONDS * 1000).toISOString()],
  );
}

/** Atomically consume a matching, unexpired OAuth nonce; only one callback wins. */
export async function consumeOAuthState(provider, nonce) {
  const { rows } = await db.query(
    `DELETE FROM public.oauth_states
     WHERE provider = $1 AND nonce_hash = $2 AND expires_at > now()
     RETURNING id`,
    [provider, hashOAuthNonce(nonce)],
  );
  return rows.length === 1;
}

export function configuredOAuthProviders(cfg = config) {
  return {
    google: Boolean(cfg?.GOOGLE_CLIENT_ID && cfg?.GOOGLE_CLIENT_SECRET),
    github: Boolean(cfg?.GITHUB_CLIENT_ID && cfg?.GITHUB_CLIENT_SECRET),
  };
}

export function parseCookie(header, name) {
  if (!header || !name) return null;
  for (const part of String(header).split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    if (key !== name) continue;
    const raw = part.slice(idx + 1).trim();
    try {
      return decodeURIComponent(raw);
    } catch {
      return raw;
    }
  }
  return null;
}

export function signOAuthState({ provider, nonce, ttlSeconds = OAUTH_STATE_TTL_SECONDS }, secret = config.JWT_SECRET) {
  const payload = Buffer.from(
    JSON.stringify({
      p: provider,
      n: nonce,
      exp: Math.floor(Date.now() / 1000) + ttlSeconds,
    }),
  ).toString('base64url');
  const sig = createHmac('sha256', secret).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

export function verifyOAuthState(state, { expectedProvider, expectedNonce }, secret = config.JWT_SECRET) {
  try {
    if (typeof state !== 'string' || !expectedNonce) return false;
    const parts = state.split('.');
    if (parts.length !== 2) return false;
    const [payload, sig] = parts;
    if (!payload || !sig) return false;

    const expectedSig = createHmac('sha256', secret).update(payload).digest();
    const givenSig = Buffer.from(sig, 'base64url');
    if (givenSig.length !== expectedSig.length || !timingSafeEqual(givenSig, expectedSig)) {
      return false;
    }

    const claims = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (claims?.p !== expectedProvider) return false;
    if (typeof claims?.n !== 'string' || claims.n !== expectedNonce) return false;
    if (!Number.isFinite(claims?.exp) || claims.exp < Math.floor(Date.now() / 1000)) return false;
    return true;
  } catch {
    return false;
  }
}

export function apiOriginFromReq(req) {
  const protoRaw = req?.protocol || 'https';
  const proto = String(protoRaw).split(',')[0].trim() || 'https';
  const host = String(req?.get?.('host') ?? '').split(',')[0].trim();
  return `${proto}://${host}`.replace(/\/+$/, '');
}

export function callbackUrlFor(req, provider, cfg = config) {
  const explicit = String(cfg?.OAUTH_CALLBACK_BASE_URL ?? '').trim().replace(/\/+$/, '');
  if (explicit) return `${explicit}/api/auth/oauth/${provider}/callback`;

  // F-03: عمرنا ما بنبني redirect_uri من Host هيدر الطلب في الإنتاج. الهيدر ده
  // بيتحكم فيه العميل، فلو مزوّد OAuth قبله (أو allowlist واسعة) الكود بيتوجّه
  // لدومين المهاجم. البديل الوحيد الآمن: رفض العملية.
  if (String(cfg?.NODE_ENV ?? '') === 'production') {
    throw oauthCallbackBaseMissingError();
  }
  return `${apiOriginFromReq(req)}/api/auth/oauth/${provider}/callback`;
}

/** خطأ تشغيلي واضح: إعداد ناقص، مش عيب في الطلب. */
export function oauthCallbackBaseMissingError() {
  const error = new Error('OAUTH_CALLBACK_BASE_URL is required in production');
  error.code = 'oauth_callback_base_missing';
  error.status = 500;
  return error;
}

export function buildAuthorizeUrl(provider, { redirectUri, state, cfg = config }) {
  if (provider === 'google') {
    const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
    url.searchParams.set('client_id', cfg.GOOGLE_CLIENT_ID);
    url.searchParams.set('redirect_uri', redirectUri);
    url.searchParams.set('response_type', 'code');
    url.searchParams.set('scope', 'openid email profile');
    url.searchParams.set('state', state);
    url.searchParams.set('prompt', 'select_account');
    return url.toString();
  }
  if (provider === 'github') {
    const url = new URL('https://github.com/login/oauth/authorize');
    url.searchParams.set('client_id', cfg.GITHUB_CLIENT_ID);
    url.searchParams.set('redirect_uri', redirectUri);
    url.searchParams.set('scope', 'read:user user:email');
    url.searchParams.set('state', state);
    return url.toString();
  }
  throw new Error(`Unsupported OAuth provider: ${provider}`);
}

export async function fetchOAuthProfile(provider, { code, redirectUri, cfg = config }) {
  if (provider === 'google') {
    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: cfg.GOOGLE_CLIENT_ID,
        client_secret: cfg.GOOGLE_CLIENT_SECRET,
        redirect_uri: redirectUri,
        grant_type: 'authorization_code',
      }),
      signal: AbortSignal.timeout(OAUTH_TIMEOUT_MS),
    });
    const tokenData = await tokenRes.json().catch(() => null);
    if (!tokenRes.ok || !tokenData?.access_token) {
      throw new Error(`google token exchange failed (${tokenRes.status})`);
    }

    const userRes = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
      headers: { authorization: `Bearer ${tokenData.access_token}` },
      signal: AbortSignal.timeout(OAUTH_TIMEOUT_MS),
    });
    const info = await userRes.json().catch(() => null);
    if (!userRes.ok || !info?.sub || !info?.email || info?.email_verified !== true) {
      throw new Error('google account does not have a verified email');
    }

    const email = String(info.email).trim().toLowerCase();
    return {
      provider: 'google',
      providerUserId: String(info.sub),
      email,
      name: info.name || email.split('@')[0],
      handleHint: email.split('@')[0],
      avatarUrl: info.picture || null,
    };
  }

  if (provider === 'github') {
    const tokenRes = await fetch('https://github.com/login/oauth/access_token', {
      method: 'POST',
      headers: {
        accept: 'application/json',
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        client_id: cfg.GITHUB_CLIENT_ID,
        client_secret: cfg.GITHUB_CLIENT_SECRET,
        code,
        redirect_uri: redirectUri,
      }),
      signal: AbortSignal.timeout(OAUTH_TIMEOUT_MS),
    });
    const tokenData = await tokenRes.json().catch(() => null);
    if (!tokenRes.ok || !tokenData?.access_token) {
      throw new Error(`github token exchange failed (${tokenRes.status})`);
    }

    const ghHeaders = {
      authorization: `Bearer ${tokenData.access_token}`,
      accept: 'application/vnd.github+json',
      'user-agent': 'icpc-hub',
    };

    const [userRes, emailsRes] = await Promise.all([
      fetch('https://api.github.com/user', {
        headers: ghHeaders,
        signal: AbortSignal.timeout(OAUTH_TIMEOUT_MS),
      }),
      fetch('https://api.github.com/user/emails', {
        headers: ghHeaders,
        signal: AbortSignal.timeout(OAUTH_TIMEOUT_MS),
      }),
    ]);

    const user = await userRes.json().catch(() => null);
    const emails = await emailsRes.json().catch(() => null);
    if (!userRes.ok || !user?.id || !emailsRes.ok || !Array.isArray(emails)) {
      throw new Error('github profile fetch failed');
    }

    const picked =
      emails.find((entry) => entry?.primary && entry?.verified && entry?.email) ||
      emails.find((entry) => entry?.verified && entry?.email);
    if (!picked?.email) {
      throw new Error('github account does not have a verified email');
    }

    const email = String(picked.email).trim().toLowerCase();
    return {
      provider: 'github',
      providerUserId: String(user.id),
      email,
      name: user.name || user.login || email.split('@')[0],
      handleHint: user.login || email.split('@')[0],
      avatarUrl: user.avatar_url || null,
    };
  }

  throw new Error(`Unsupported OAuth provider: ${provider}`);
}

export function sanitizeHandle(raw) {
  let clean = String(raw ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '');
  if (clean.length < 3) {
    clean = `u_${clean || 'member'}`;
  }
  return clean.slice(0, 24);
}

export function safeAvatarUrl(url) {
  if (typeof url !== 'string') return null;
  const trimmed = url.trim();
  if (!trimmed.startsWith('https://') || trimmed.length > 500) return null;
  return trimmed;
}

function identityUniqueViolation(error) {
  return error?.code === '23505' && error?.constraint === IDENTITY_UNIQUE_CONSTRAINT;
}

function accountLinkRequiredError() {
  const error = new Error('Confirm the existing account before linking an OAuth identity');
  error.code = 'oauth_account_link_required';
  return error;
}

async function findIdentity({ provider, providerUserId }, executor = db) {
  const { data, error } = await executor.from('user_identities')
    .select('user_id')
    .eq('provider', provider)
    .eq('provider_user_id', providerUserId)
    .maybeSingle();
  if (error) throw error;
  return data;
}

async function findUserById(id, executor = db) {
  const { data, error } = await executor.from('users')
    .select('id, email, role')
    .eq('id', id)
    .maybeSingle();
  if (error) throw error;
  return data;
}

async function findUserByEmail(email) {
  const result = await db.query(
    `SELECT id, email, role, email_confirmed_at, password_hash
     FROM public.users WHERE lower(email) = lower($1) LIMIT 1`,
    [email],
  );
  return result.rows?.[0] ?? null;
}

async function linkIdentity({ userId, provider, providerUserId, email }, executor = db) {
  const { error } = await executor.from('user_identities').insert({
    user_id: userId,
    provider,
    provider_user_id: providerUserId,
    email,
  });
  if (!error) return userId;

  // A uniqueness race is only success after confirming who owns the provider ID.
  // Inside a transaction the statement has aborted it, so let the outer caller
  // roll back and re-fetch using the healthy, non-transactional connection.
  if (identityUniqueViolation(error) && executor === db) {
    const bound = await findIdentity({ provider, providerUserId });
    if (bound?.user_id) return bound.user_id;
  }
  throw error;
}

async function secureUnconfirmedAccountAndLink(matched, profile, email) {
  return db.transaction(async (tx) => {
    const { rows } = await tx.query(
      `UPDATE public.users
       SET password_hash = NULL, email_confirmed_at = now()
       WHERE id = $1 AND email_confirmed_at IS NULL
       RETURNING id`,
      [matched.id],
    );
    if (!rows.length) return null;

    await revokeAllSessions(matched.id, tx);
    const { error: tokenError } = await tx.from('auth_tokens')
      .delete()
      .eq('user_id', matched.id)
      .is('used_at', null);
    if (tokenError) throw tokenError;

    return linkIdentity({
      userId: matched.id,
      provider: profile.provider,
      providerUserId: profile.providerUserId,
      email,
    }, tx);
  });
}

async function secureAlreadyBoundUnconfirmedAccount(userId, profile) {
  await db.transaction(async (tx) => {
    const bound = await findIdentity(profile, tx);
    if (bound?.user_id !== userId) return;

    const { rows } = await tx.query(
      `UPDATE public.users
       SET password_hash = NULL, email_confirmed_at = now()
       WHERE id = $1 AND email_confirmed_at IS NULL
       RETURNING id`,
      [userId],
    );
    if (!rows.length) return;

    await revokeAllSessions(userId, tx);
    const { error } = await tx.from('auth_tokens')
      .delete()
      .eq('user_id', userId)
      .is('used_at', null);
    if (error) throw error;
  });
}

async function userForIdentityConflict(error, matchedId, profile) {
  if (!identityUniqueViolation(error)) throw error;
  const bound = await findIdentity(profile);
  if (!bound?.user_id) throw error;

  if (bound.user_id === matchedId) {
    const current = await findUserById(matchedId);
    if (current?.email_confirmed_at === null) {
      await secureAlreadyBoundUnconfirmedAccount(matchedId, profile);
    }
  }

  const user = await findUserById(bound.user_id);
  if (!user) throw error;
  return user;
}

async function linkMatchedAccount(matched, profile, email, retry = 0) {
  if (matched.email_confirmed_at === null) {
    try {
      const linkedUserId = await secureUnconfirmedAccountAndLink(matched, profile, email);
      if (linkedUserId) {
        const linkedUser = await findUserById(linkedUserId);
        if (linkedUser) return linkedUser;
      }
    } catch (error) {
      return userForIdentityConflict(error, matched.id, profile);
    }

    const racedIdentity = await findIdentity(profile);
    if (racedIdentity?.user_id) {
      return userForIdentityConflict(
        { code: '23505', constraint: IDENTITY_UNIQUE_CONSTRAINT },
        matched.id,
        profile,
      );
    }
    const latest = await findUserByEmail(email);
    if (latest && retry < 1) return linkMatchedAccount(latest, profile, email, retry + 1);
    throw new Error('OAuth account changed while linking; retry the sign-in');
  }

  if (matched.email_confirmed_at !== null && matched.password_hash !== null) {
    // A concurrent callback might have linked this exact identity after the
    // initial lookup. Honor that binding; otherwise require explicit proof.
    const racedIdentity = await findIdentity(profile);
    if (racedIdentity?.user_id) {
      const boundUser = await findUserById(racedIdentity.user_id);
      if (boundUser) return boundUser;
    }
    throw accountLinkRequiredError();
  }

  const linkedUserId = await linkIdentity({
    userId: matched.id,
    provider: profile.provider,
    providerUserId: profile.providerUserId,
    email,
  });
  const linkedUser = await findUserById(linkedUserId);
  return linkedUser ?? { id: matched.id, email: matched.email, role: matched.role };
}

export async function resolveOAuthUser(profile) {
  const email = String(profile.email).trim().toLowerCase();
  const normalizedProfile = { ...profile, email };

  const identity = await findIdentity(normalizedProfile);
  if (identity?.user_id) {
    const existingUser = await findUserById(identity.user_id);
    if (existingUser) return existingUser;
  }

  const matched = await findUserByEmail(email);
  if (matched) return linkMatchedAccount(matched, normalizedProfile, email);

  const baseHandle = sanitizeHandle(profile.handleHint || email.split('@')[0]);
  const displayName = cleanText(profile.name || baseHandle, { max: 80, multiline: false }) || baseHandle;
  const avatarUrl = safeAvatarUrl(profile.avatarUrl);
  const nowIso = new Date().toISOString();

  for (let attempt = 0; attempt < 5; attempt += 1) {
    const suffix = attempt === 0 ? '' : `_${Math.random().toString(36).slice(2, 6)}`;
    const candidateHandle = `${baseHandle.slice(0, 32 - suffix.length)}${suffix}`;

    const { data: created, error: insertError } = await db
      .from('users')
      .insert({
        email,
        password_hash: null,
        email_confirmed_at: nowIso,
        handle: candidateHandle,
        name: displayName,
        role: 'student',
        avatar_url: avatarUrl,
      })
      .select('id, email, role')
      .single();

    if (!insertError && created) {
      try {
        const linkedUserId = await linkIdentity({
          userId: created.id,
          provider: profile.provider,
          providerUserId: profile.providerUserId,
          email,
        });
        if (linkedUserId === created.id) return created;

        await db.from('users').delete().eq('id', created.id);
        const boundUser = await findUserById(linkedUserId);
        if (boundUser) return boundUser;
        throw new Error('OAuth provider identity is bound to a missing account');
      } catch (error) {
        if (identityUniqueViolation(error)) return userForIdentityConflict(error, created.id, normalizedProfile);
        throw error;
      }
    }

    if (insertError?.code === '23505') {
      if (String(insertError?.constraint ?? '').includes('email')) {
        const racedIdentity = await findIdentity(normalizedProfile);
        if (racedIdentity?.user_id) {
          const boundUser = await findUserById(racedIdentity.user_id);
          if (boundUser) return boundUser;
        }
        const racedUser = await findUserByEmail(email);
        if (racedUser) return linkMatchedAccount(racedUser, normalizedProfile, email);
      }
      continue;
    }

    throw insertError;
  }

  throw new Error('could not allocate unique handle for oauth user');
}
