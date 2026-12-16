import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAuthorizeUrl,
  callbackUrlFor,
  configuredOAuthProviders,
  parseCookie,
  safeAvatarUrl,
  sanitizeHandle,
  signOAuthState,
  verifyOAuthState,
} from '../src/lib/oauth.js';

test('configuredOAuthProviders يحدد المفعل فقط بدقة', () => {
  assert.deepEqual(configuredOAuthProviders({}), { google: false, github: false });
  assert.deepEqual(
    configuredOAuthProviders({ GOOGLE_CLIENT_ID: 'gid', GOOGLE_CLIENT_SECRET: 'gsec' }),
    { google: true, github: false },
  );
  assert.deepEqual(
    configuredOAuthProviders({ GOOGLE_CLIENT_ID: 'gid', GITHUB_CLIENT_ID: 'ghid', GITHUB_CLIENT_SECRET: 'ghsec' }),
    { google: false, github: true },
  );
});

test('signOAuthState و verifyOAuthState يرفضون التلاعب وانتهاء الصلاحية وتبديل المزود', () => {
  const secret = 'test-secret-that-is-long-enough-32chars';
  const state = signOAuthState({ provider: 'google', nonce: 'abc123', ttlSeconds: 60 }, secret);

  assert.equal(verifyOAuthState(state, { expectedProvider: 'google', expectedNonce: 'abc123' }, secret), true);
  assert.equal(verifyOAuthState(state, { expectedProvider: 'github', expectedNonce: 'abc123' }, secret), false);
  assert.equal(verifyOAuthState(state, { expectedProvider: 'google', expectedNonce: 'other' }, secret), false);
  assert.equal(verifyOAuthState(`${state.slice(0, -2)}xx`, { expectedProvider: 'google', expectedNonce: 'abc123' }, secret), false);

  const expired = signOAuthState({ provider: 'google', nonce: 'abc123', ttlSeconds: -10 }, secret);
  assert.equal(verifyOAuthState(expired, { expectedProvider: 'google', expectedNonce: 'abc123' }, secret), false);
});

test('parseCookie يقرأ الكوكي المطلوب بأمان', () => {
  assert.equal(parseCookie('a=1; icpc_oauth_nonce=hello%20world; b=2', 'icpc_oauth_nonce'), 'hello world');
  assert.equal(parseCookie('a=1; b=2', 'icpc_oauth_nonce'), null);
  assert.equal(parseCookie('', 'icpc_oauth_nonce'), null);
});

test('sanitizeHandle و safeAvatarUrl ينتجوا قيما مطابقة لقيود قاعدة البيانات', () => {
  assert.match(sanitizeHandle('Ahmed.Eid+2026!'), /^[a-z0-9_]{3,32}$/);
  assert.match(sanitizeHandle('a'), /^[a-z0-9_]{3,32}$/);
  assert.match(sanitizeHandle('___'), /^[a-z0-9_]{3,32}$/);
  assert.equal(safeAvatarUrl('https://avatars.githubusercontent.com/u/1?v=4'), 'https://avatars.githubusercontent.com/u/1?v=4');
  assert.equal(safeAvatarUrl('http://insecure.example.com/a.png'), null);
  assert.equal(safeAvatarUrl('javascript:alert(1)'), null);
});

test('buildAuthorizeUrl يبني روابط Google و GitHub الصحيحة', () => {
  const cfg = {
    GOOGLE_CLIENT_ID: 'google-client-123',
    GITHUB_CLIENT_ID: 'github-client-456',
  };

  const googleUrl = new URL(
    buildAuthorizeUrl('google', {
      redirectUri: 'https://api.example.com/api/auth/oauth/google/callback',
      state: 'st1',
      cfg,
    }),
  );
  assert.equal(googleUrl.origin, 'https://accounts.google.com');
  assert.equal(googleUrl.searchParams.get('client_id'), 'google-client-123');
  assert.equal(googleUrl.searchParams.get('redirect_uri'), 'https://api.example.com/api/auth/oauth/google/callback');
  assert.equal(googleUrl.searchParams.get('scope'), 'openid email profile');
  assert.equal(googleUrl.searchParams.get('state'), 'st1');

  const githubUrl = new URL(
    buildAuthorizeUrl('github', {
      redirectUri: 'https://api.example.com/api/auth/oauth/github/callback',
      state: 'st2',
      cfg,
    }),
  );
  assert.equal(githubUrl.origin, 'https://github.com');
  assert.equal(githubUrl.searchParams.get('client_id'), 'github-client-456');
  assert.equal(githubUrl.searchParams.get('redirect_uri'), 'https://api.example.com/api/auth/oauth/github/callback');
  assert.equal(githubUrl.searchParams.get('scope'), 'read:user user:email');
  assert.equal(githubUrl.searchParams.get('state'), 'st2');
});

test('callbackUrlFor يفضّل OAUTH_CALLBACK_BASE_URL ويرجع لطلب الـhost عند غيابه', () => {
  const fakeReq = {
    protocol: 'https',
    get: (h) => (h.toLowerCase() === 'host' ? 'p01--icpc-hub-api--ycqzd97pn9fs.code.run' : ''),
  };
  assert.equal(
    callbackUrlFor(fakeReq, 'google', { OAUTH_CALLBACK_BASE_URL: 'https://icpc-hub.vercel.app/' }),
    'https://icpc-hub.vercel.app/api/auth/oauth/google/callback',
  );
  assert.equal(
    callbackUrlFor(fakeReq, 'github', { OAUTH_CALLBACK_BASE_URL: '' }),
    'https://p01--icpc-hub-api--ycqzd97pn9fs.code.run/api/auth/oauth/github/callback',
  );
});
