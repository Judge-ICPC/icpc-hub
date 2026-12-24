import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes, scryptSync } from 'node:crypto';
import { createApp } from '../src/app.js';
import {
  hashPassword,
  verifyPassword,
  needsRehash,
  signAccessToken,
  verifyAccessTokenClaims,
  revokeAllSessions,
  SCRYPT_PARAMS,
} from '../src/lib/authService.js';
import { isTokenRevokedByCutoff } from '../src/lib/auth.js';
import { db } from '../src/lib/db.js';

test('F1: hashPassword uses OWASP scrypt params, stays backward-compatible with legacy hashes, and flags rehash', async () => {
  const stored = await hashPassword('icpc-strong-pass-2026');
  assert.match(stored, new RegExp(`^scrypt:N=${SCRYPT_PARAMS.N},r=8,p=1:`));
  assert.equal(await verifyPassword('icpc-strong-pass-2026', stored), true);
  assert.equal(await verifyPassword('wrong-pass', stored), false);
  assert.equal(needsRehash(stored), false);

  // Legacy 3-part format scrypt:<salt>:<hash> (Node defaults N=16384)
  const salt = randomBytes(16);
  const legacyDerived = scryptSync('legacy-pass', salt, 64);
  const legacyStored = `scrypt:${salt.toString('base64')}:${legacyDerived.toString('base64')}`;
  assert.equal(await verifyPassword('legacy-pass', legacyStored), true);
  assert.equal(await verifyPassword('bad-legacy', legacyStored), false);
  assert.equal(needsRehash(legacyStored), true);

  // Concurrency cap semaphore handles 6 parallel hashes cleanly
  const batch = await Promise.all(Array.from({ length: 6 }, (_, i) => hashPassword(`pass-${i}`)));
  assert.equal(batch.length, 6);
  assert.equal(await verifyPassword('pass-5', batch[5]), true);
});

test('F3: sessions_valid_after revokes previously issued access tokens immediately', async (t) => {
  const { token } = signAccessToken({ id: 'u-1', email: 'u1@example.com' });
  const claims = verifyAccessTokenClaims(token);
  assert.ok(typeof claims.iat === 'number');

  // Token issued before cutoff is rejected
  const futureCutoff = new Date((claims.iat + 5) * 1000).toISOString();
  assert.equal(isTokenRevokedByCutoff(claims, futureCutoff), true);

  // Token issued after cutoff is accepted
  const pastCutoff = new Date((claims.iat - 5) * 1000).toISOString();
  assert.equal(isTokenRevokedByCutoff(claims, pastCutoff), false);
  assert.equal(isTokenRevokedByCutoff(claims, null), false);

  // revokeAllSessions updates both refresh_tokens and users.sessions_valid_after
  const touched = [];
  t.mock.method(db, 'from', (table) => ({
    update(payload) {
      touched.push({ table, payload });
      return this;
    },
    async eq() {
      return { error: null };
    },
  }));

  await revokeAllSessions('u-1');
  assert.deepEqual(touched.map((x) => x.table), ['refresh_tokens', 'users']);
  assert.ok(touched[1].payload.sessions_valid_after);
});

test('P0: PATCH /api/auth/me with role escalation returns 403 Forbidden (not 500 ReferenceError)', async (t) => {
  const user = {
    id: 'u-contestant-1',
    email: 'contestant@example.com',
    handle: 'ahmed_icpc',
    name: 'Ahmed',
    role: 'contestant',
    university: 'BATU',
    faculty: 'IT',
    avatar_url: null,
    created_at: new Date().toISOString(),
    sessions_valid_after: null,
  };

  t.mock.method(db, 'from', (table) => {
    if (table === 'users') {
      return {
        select() { return this; },
        eq() { return this; },
        async maybeSingle() { return { data: user, error: null }; },
      };
    }
    return {
      select() { return this; },
      eq() { return this; },
      async maybeSingle() { return { data: null, error: null }; },
      async insert() { return { error: null }; },
    };
  });

  const app = createApp();
  const server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  const { port } = server.address();

  try {
    const { token } = signAccessToken(user);
    const res = await fetch(`http://127.0.0.1:${port}/api/auth/me`, {
      method: 'PATCH',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ role: 'coach' }),
    });
    assert.equal(res.status, 403, `Expected 403 Forbidden, got ${res.status}`);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
