import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import express from 'express';

process.env.NODE_ENV = 'test';
process.env.RATE_LIMIT_STORE = 'memory';
process.env.DATABASE_URL = 'postgres://test:test@127.0.0.1:5432/icpc_test';
process.env.JWT_SECRET = 's'.repeat(40);
process.env.JUDGE_SERVICE_TOKEN = 'j'.repeat(32);
process.env.ALLOWED_ORIGINS = 'http://localhost:5199';
process.env.TRUST_PROXY = '0';

const USER_OWNER = {
  id: '10000000-0000-4000-8000-000000000001',
  email: 'owner@icpc.test',
  handle: 'owner',
  name: 'Owner',
  role: 'student',
};
const USER_TEAMMATE = {
  id: '10000000-0000-4000-8000-000000000002',
  email: 'mate@icpc.test',
  handle: 'mate',
  name: 'Mate',
  role: 'student',
};
const USER_OUTSIDER = {
  id: '10000000-0000-4000-8000-000000000003',
  email: 'outsider@icpc.test',
  handle: 'outsider',
  name: 'Outsider',
  role: 'student',
};

test('SEC-1: GET /api/reviews prevents IDOR submission-existence enumeration and fast-fails malformed UUIDs', async (t) => {
  const { db } = await import('../src/lib/db.js');
  const { reviewsRouter } = await import('../src/routes/reviews.js');
  const { signAccessToken } = await import('../src/lib/authService.js');
  const { errorHandler } = await import('../src/lib/errors.js');

  const SUB_SEALED = '20000000-0000-4000-8000-000000000001';
  const SUB_SHARED = '20000000-0000-4000-8000-000000000002';
  const SUB_MISSING = '20000000-0000-4000-8000-000000000999';
  const TEAM_ID = '30000000-0000-4000-8000-000000000001';

  const users = [USER_OWNER, USER_TEAMMATE, USER_OUTSIDER];
  const submissions = [
    { id: SUB_SEALED, user_id: USER_OWNER.id, shared_with_team: false },
    { id: SUB_SHARED, user_id: USER_OWNER.id, shared_with_team: true },
  ];
  const teamMembers = [
    { team_id: TEAM_ID, user_id: USER_OWNER.id },
    { team_id: TEAM_ID, user_id: USER_TEAMMATE.id },
  ];

  let dbCalls = 0;
  const origFrom = db.from;
  t.after(() => {
    db.from = origFrom;
  });

  db.from = (table) => {
    dbCalls += 1;
    const filters = [];
    const api = {
      select() { return api; },
      eq(col, val) { filters.push((r) => r[col] === val); return api; },
      in(col, vals) { const set = new Set(vals); filters.push((r) => set.has(r[col])); return api; },
      order() { return api; },
      limit() { return api; },
      range() { return Promise.resolve({ data: [], count: 0, error: null }); },
      insert() { return Promise.resolve({ data: null, error: null }); },
      maybeSingle() {
        const src = table === 'users' ? users : table === 'submissions' ? submissions : table === 'team_members' ? teamMembers : [];
        const match = src.find((r) => filters.every((f) => f(r))) ?? null;
        return Promise.resolve({ data: match, error: null });
      },
      then(resolve, reject) {
        const src = table === 'users' ? users : table === 'submissions' ? submissions : table === 'team_members' ? teamMembers : [];
        const data = src.filter((r) => filters.every((f) => f(r)));
        return Promise.resolve({ data, error: null }).then(resolve, reject);
      },
    };
    return api;
  };

  const app = express();
  app.use(express.json());
  app.use('/api/reviews', reviewsRouter);
  app.use(errorHandler);

  const server = http.createServer(app);
  server.listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  t.after(() => new Promise((r) => server.close(r)));
  const base = `http://127.0.0.1:${server.address().port}/api/reviews`;

  const outsiderToken = signAccessToken(USER_OUTSIDER).token;
  const mateToken = signAccessToken(USER_TEAMMATE).token;
  const ownerToken = signAccessToken(USER_OWNER).token;

  // 1) Malformed UUID fast-fails 400 with only requireAuth lookup (0 submission queries)
  const callsBeforeMalformed = dbCalls;
  const badIdRes = await fetch(`${base}?submission_id=not-a-uuid`, {
    headers: { authorization: `Bearer ${outsiderToken}` },
  });
  assert.equal(badIdRes.status, 400);
  assert.equal(dbCalls - callsBeforeMalformed, 1, 'only requireAuth user lookup runs; no submission query');

  // 2) Outsider probing existing unshared/shared vs nonexistent UUID gets identical 404
  const outsiderExisting = await fetch(`${base}?submission_id=${SUB_SEALED}`, {
    headers: { authorization: `Bearer ${outsiderToken}` },
  });
  const outsiderShared = await fetch(`${base}?submission_id=${SUB_SHARED}`, {
    headers: { authorization: `Bearer ${outsiderToken}` },
  });
  const outsiderMissing = await fetch(`${base}?submission_id=${SUB_MISSING}`, {
    headers: { authorization: `Bearer ${outsiderToken}` },
  });
  assert.equal(outsiderExisting.status, 404);
  assert.equal(outsiderShared.status, 404);
  assert.equal(outsiderMissing.status, 404);
  const existingErr = (await outsiderExisting.json()).error;
  const missingErr = (await outsiderMissing.json()).error;
  assert.equal(existingErr.code, missingErr.code);
  assert.equal(existingErr.message, missingErr.message);

  // 3) Verified teammate gets 403 on unshared and 200 on shared; owner gets 200 on own
  const mateUnshared = await fetch(`${base}?submission_id=${SUB_SEALED}`, {
    headers: { authorization: `Bearer ${mateToken}` },
  });
  assert.equal(mateUnshared.status, 403);

  const mateShared = await fetch(`${base}?submission_id=${SUB_SHARED}`, {
    headers: { authorization: `Bearer ${mateToken}` },
  });
  assert.equal(mateShared.status, 200);

  const ownerSealed = await fetch(`${base}?submission_id=${SUB_SEALED}`, {
    headers: { authorization: `Bearer ${ownerToken}` },
  });
  assert.equal(ownerSealed.status, 200);
});

test('SEC-2: POST /api/cf/auth-studio enforces strictObject schema and never echoes apiSecret', async (t) => {
  const { createCodeforcesRouter } = await import('../src/routes/codeforces.js');
  const { errorHandler } = await import('../src/lib/errors.js');

  let upstreamCalls = 0;
  const mockClient = {
    async runAuthenticatedStudio(args) {
      upstreamCalls += 1;
      return { action: args.action, ok: true };
    },
  };
  const authMiddleware = (req, _res, next) => {
    req.user = { id: USER_OWNER.id };
    next();
  };

  const app = express();
  app.use(express.json());
  app.use('/api/cf', createCodeforcesRouter({ client: mockClient, authMiddleware }));
  app.use(errorHandler);

  const server = http.createServer(app);
  server.listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  t.after(() => new Promise((r) => server.close(r)));
  const url = `http://127.0.0.1:${server.address().port}/api/cf/auth-studio`;

  // Extra injected field rejected by strictObject
  const extraField = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      apiKey: 'validKey123',
      apiSecret: 'TOP_SECRET_VALUE_999',
      action: 'friends',
      isAdmin: true,
    }),
  });
  assert.equal(extraField.status, 400);
  const extraText = await extraField.text();
  assert.ok(!extraText.includes('TOP_SECRET_VALUE_999'), 'apiSecret must never be echoed in error payloads');

  // Whitespace / control char in apiSecret rejected without calling upstream
  const badSecret = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      apiKey: 'validKey123',
      apiSecret: 'SECRET_WITH_NEWLINE\nevil',
      action: 'friends',
    }),
  });
  assert.equal(badSecret.status, 400);
  const badSecretText = await badSecret.text();
  assert.ok(!badSecretText.includes('SECRET_WITH_NEWLINE'), 'invalid secret must not leak in validation error');
  assert.equal(upstreamCalls, 0);

  // Oversized query rejected
  const hugeQuery = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      apiKey: 'validKey123',
      apiSecret: 'validSecret123',
      action: 'gym_contests',
      query: 'A'.repeat(500),
    }),
  });
  assert.equal(hugeQuery.status, 400);
  assert.equal(upstreamCalls, 0);
});

test('BE-1: loadGlobalTeamRankInputs deduplicates concurrent 100x bursts and invalidates on forget()', async () => {
  const { loadGlobalTeamRankInputs, TEAM_RANK_CACHE_KEY } = await import('../src/routes/teams.js');
  const { clearMicroCache, forget } = await import('../src/lib/microCache.js');
  clearMicroCache();

  let tableReads = 0;
  const fakeDb = {
    from(table) {
      tableReads += 1;
      const chain = {
        select() { return chain; },
        eq() { return chain; },
        limit() {
          return new Promise((resolve) =>
            setTimeout(() => resolve({ data: [{ user_id: 'u1', problem_id: 'p1', verdict: 'accepted' }] }), 15),
          );
        },
        then(resolve, reject) {
          const rows =
            table === 'problems' ? [{ id: 'p1', topic: 'DP' }]
            : table === 'teams' ? [{ id: 't1' }]
            : [{ team_id: 't1', user_id: 'u1' }];
          return new Promise((r) => setTimeout(() => r({ data: rows }), 15)).then(resolve, reject);
        },
      };
      return chain;
    },
  };

  // Fire 25 concurrent team dashboard ranking loads
  const results = await Promise.all(
    Array.from({ length: 25 }, () => loadGlobalTeamRankInputs({ dbClient: fakeDb, ttlMs: 5_000 })),
  );
  assert.equal(results.length, 25);
  assert.equal(tableReads, 4, 'all 25 concurrent requests share one 4-table snapshot load instead of 100 reads');

  // Subsequent request within TTL performs 0 DB reads
  await loadGlobalTeamRankInputs({ dbClient: fakeDb, ttlMs: 5_000 });
  assert.equal(tableReads, 4);

  // Mutation eviction triggers fresh read
  forget(TEAM_RANK_CACHE_KEY);
  await loadGlobalTeamRankInputs({ dbClient: fakeDb, ttlMs: 5_000 });
  assert.equal(tableReads, 8);
  clearMicroCache();
});
