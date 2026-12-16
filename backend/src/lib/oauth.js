/**
 * مساعدات تسجيل الدخول عبر OAuth 2.0 (Google و GitHub) — بدون مكتبات إضافية.
 */
import { createHmac, timingSafeEqual } from 'node:crypto';
import { config } from '../config.js';
import { db } from './db.js';
import { cleanText } from './sanitize.js';

export const OAUTH_COOKIE_NAME = 'icpc_oauth_nonce';
const OAUTH_TIMEOUT_MS = 10_000;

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

export function signOAuthState({ provider, nonce, ttlSeconds = 600 }, secret = config.JWT_SECRET) {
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
  const origin = explicit || apiOriginFromReq(req);
  return `${origin}/api/auth/oauth/${provider}/callback`;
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

async function linkIdentity({ userId, provider, providerUserId, email }) {
  const { error } = await db.from('user_identities').insert({
    user_id: userId,
    provider,
    provider_user_id: providerUserId,
    email,
  });
  if (error && error.code !== '23505') throw error;
}

export async function resolveOAuthUser(profile) {
  const { data: identity, error: identityError } = await db
    .from('user_identities')
    .select('user_id')
    .eq('provider', profile.provider)
    .eq('provider_user_id', profile.providerUserId)
    .maybeSingle();
  if (identityError) throw identityError;

  if (identity?.user_id) {
    const { data: existingUser, error: userError } = await db
      .from('users')
      .select('id, email, role')
      .eq('id', identity.user_id)
      .maybeSingle();
    if (userError) throw userError;
    if (existingUser) return existingUser;
  }

  const email = String(profile.email).trim().toLowerCase();
  const byEmailRes = await db.query(
    'select id, email, role, email_confirmed_at from public.users where lower(email) = lower($1) limit 1',
    [email],
  );
  const matched = byEmailRes.rows?.[0] ?? null;

  if (matched) {
    await linkIdentity({
      userId: matched.id,
      provider: profile.provider,
      providerUserId: profile.providerUserId,
      email,
    });
    if (!matched.email_confirmed_at) {
      const { error: confirmError } = await db
        .from('users')
        .update({ email_confirmed_at: new Date().toISOString() })
        .eq('id', matched.id);
      if (confirmError) throw confirmError;
    }
    return { id: matched.id, email: matched.email, role: matched.role };
  }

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
      await linkIdentity({
        userId: created.id,
        provider: profile.provider,
        providerUserId: profile.providerUserId,
        email,
      });
      return created;
    }

    if (insertError?.code === '23505') {
      const constraint = String(insertError?.constraint ?? '');
      if (constraint.includes('email')) {
        const retryEmail = await db.query(
          'select id, email, role from public.users where lower(email) = lower($1) limit 1',
          [email],
        );
        const raced = retryEmail.rows?.[0];
        if (raced) {
          await linkIdentity({
            userId: raced.id,
            provider: profile.provider,
            providerUserId: profile.providerUserId,
            email,
          });
          return raced;
        }
      }
      continue;
    }

    throw insertError;
  }

  throw new Error('could not allocate unique handle for oauth user');
}
