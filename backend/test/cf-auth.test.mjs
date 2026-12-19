import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import express from 'express';
import {
  analyzeCfDna,
  createCfChallenge,
  matchesCfProfileChallenge,
  safeCfAvatarUrl,
  signCfApiRequest,
  verifyCfChallengeToken,
} from '../src/lib/cfAuth.js';
import { createCodeforcesClient } from '../src/lib/codeforcesProxy.js';
import { createCodeforcesRouter } from '../src/routes/codeforces.js';
import { errorHandler } from '../src/lib/errors.js';
import { noStoreForUsers } from '../src/lib/cache.js';

function cfJson(result, { httpStatus = 200, status = 'OK', comment = '' } = {}) {
  return new Response(JSON.stringify({ status, result, comment }), {
    status: httpStatus,
    headers: { 'content-type': 'application/json' },
  });
}

test('signCfApiRequest بيوقع حسب مواصفة Codeforces SHA-512 ويرفض المدخلات الغلط من غير تسريب', () => {
  const apiKey = 'key12345678';
  const apiSecret = 'sec987654321';
  const signed = signCfApiRequest(
    'contest.status',
    { from: 1, count: 50, contestId: 1999 },
    { apiKey, apiSecret, rand: '123456', nowSec: 1700000000 },
  );

  const expectedQuery = `apiKey=${apiKey}&contestId=1999&count=50&from=1&time=1700000000`;
  const expectedHash = createHash('sha512')
    .update(`123456/contest.status?${expectedQuery}#${apiSecret}`)
    .digest('hex');

  assert.equal(signed.apiSig, `123456${expectedHash}`);
  assert.equal(
    signed.url,
    `https://codeforces.com/api/contest.status?${expectedQuery}&apiSig=123456${expectedHash}`,
  );

  assert.throws(
    () => signCfApiRequest('user.blogEntries', {}, { apiKey, apiSecret }),
    (err) => err.status === 400,
  );
  assert.throws(
    () => signCfApiRequest('contest.list', {}, { apiKey: 'short', apiSecret: 'badSecretValue123' }),
    (err) => err.status === 400 && !String(err.message).includes('badSecretValue123'),
  );
});

test('createCfChallenge وverifyCfChallengeToken وmatchesCfProfileChallenge شغالين بدقة', () => {
  const secret = 'test-hmac-secret-value';
  const challenge = createCfChallenge({
    userId: 'user-42',
    handle: 'tourist',
    secret,
    nowMs: 1_000_000,
    ttlMs: 60_000,
  });

  assert.match(challenge.code, /^ICPCHUB-[A-F0-9]{6}$/);

  const valid = verifyCfChallengeToken(challenge.challengeToken, {
    expectedUserId: 'user-42',
    secret,
    nowMs: 1_010_000,
  });
  assert.equal(valid.handle, 'tourist');
  assert.equal(valid.code, challenge.code);

  assert.equal(
    verifyCfChallengeToken(challenge.challengeToken, { expectedUserId: 'user-99', secret, nowMs: 1_010_000 }),
    null,
  );
  assert.equal(
    verifyCfChallengeToken(challenge.challengeToken, { expectedUserId: 'user-42', secret, nowMs: 1_070_000 }),
    null,
  );
  assert.equal(
    verifyCfChallengeToken(`${challenge.challengeToken}tamper`, { expectedUserId: 'user-42', secret, nowMs: 1_010_000 }),
    null,
  );

  assert.equal(matchesCfProfileChallenge({ firstName: `Gennady ${challenge.code}` }, challenge.code), true);
  assert.equal(matchesCfProfileChallenge({ organization: challenge.code.toLowerCase() }, challenge.code), true);
  assert.equal(matchesCfProfileChallenge({ firstName: 'Other' }, challenge.code), false);
});

test('analyzeCfDna بيحسب التشخيص والمسائل الفايتة ويربطها ببنك المنصة', () => {
  const dna = analyzeCfDna({
    userInfo: {
      handle: 'coder_eg',
      rating: 1380,
      maxRating: 1450,
      rank: 'pupil',
      maxRank: 'specialist',
      titlePhoto: '//userpic.codeforces.org/123/title.jpg',
    },
    ratingHistory: [
      { contestId: 1900, contestName: 'Round 1900', oldRating: 1200, newRating: 1320, rank: 1400, ratingUpdateTimeSeconds: 1000 },
      { contestId: 1901, contestName: 'Round 1901', oldRating: 1320, newRating: 1380, rank: 1200, ratingUpdateTimeSeconds: 2000 },
    ],
    submissions: [
      {
        id: 1,
        creationTimeSeconds: 1700000000,
        verdict: 'WRONG_ANSWER',
        problem: { contestId: 1900, index: 'C', name: 'DP Tree', rating: 1500, tags: ['dp', 'trees'] },
      },
      {
        id: 2,
        creationTimeSeconds: 1700000200,
        verdict: 'TIME_LIMIT_EXCEEDED',
        problem: { contestId: 1900, index: 'C', name: 'DP Tree', rating: 1500, tags: ['dp', 'trees'] },
      },
      {
        id: 3,
        creationTimeSeconds: 1700086400,
        verdict: 'WRONG_ANSWER',
        problem: { contestId: 1901, index: 'B', name: 'Greedy Coin', rating: 1200, tags: ['greedy'] },
      },
      {
        id: 4,
        creationTimeSeconds: 1700086800,
        verdict: 'OK',
        problem: { contestId: 1901, index: 'B', name: 'Greedy Coin', rating: 1200, tags: ['greedy'] },
      },
    ],
    bankProblems: [
      { id: 'b1', slug: 'dp-easy', title: 'دي بي سهل', title_en: 'DP Easy', topic: 'DP', difficulty: 'Easy', points: 100 },
      { id: 'b2', slug: 'dp-med', title: 'دي بي متوسط', title_en: 'DP Med', topic: 'DP', difficulty: 'Medium', points: 200 },
      { id: 'b3', slug: 'gr-med', title: 'جراف متوسط', title_en: 'Graphs Med', topic: 'Graphs', difficulty: 'Medium', points: 200 },
    ],
  });

  assert.equal(dna.user.avatar, 'https://userpic.codeforces.org/123/title.jpg');
  assert.equal(safeCfAvatarUrl('javascript:alert(1)'), null);
  assert.equal(dna.stats.uniqueSolved, 1);
  assert.equal(dna.stats.activeStreakDays, 2);
  assert.equal(dna.verdictPathology.counts.OK, 1);
  assert.equal(dna.verdictPathology.counts.WRONG_ANSWER, 2);
  assert.equal(dna.verdictPathology.dominantFailure, 'WRONG_ANSWER');
  assert.equal(dna.bestDelta, 120);
  // B solved later so only C remains in missedUpsolves
  assert.equal(dna.missedUpsolves.length, 1);
  assert.equal(dna.missedUpsolves[0].index, 'C');
  assert.equal(dna.missedUpsolves[0].attempts, 2);
  assert.equal(dna.missedUpsolves[0].lastVerdict, 'TIME_LIMIT_EXCEEDED');
  // Rating 1380 -> prefers Medium DP/Graphs problems first
  assert.equal(dna.recommendedBankProblems[0].slug, 'dp-med');
});

test('routes: /dna و/auth-studio (no-store) و/verify/* شغالين ومتأمنين', async (t) => {
  const client = createCodeforcesClient({
    gapMs: 0,
    fetchImpl: async (url) => {
      const u = new URL(url);
      if (u.pathname.endsWith('/user.info')) {
        const h = u.searchParams.get('handles');
        if (h === 'baduser') {
          return cfJson(undefined, { httpStatus: 400, status: 'FAILED', comment: 'handles: User with handle baduser not found' });
        }
        return cfJson([{
          handle: h,
          rating: 1550,
          maxRating: 1620,
          rank: 'specialist',
          maxRank: 'expert',
          firstName: `User ${globalThis.__TEST_CF_CODE || ''}`.trim(),
        }]);
      }
      if (u.pathname.endsWith('/user.status')) {
        return cfJson([
          { id: 10, creationTimeSeconds: 1700000000, verdict: 'OK', problem: { contestId: 100, index: 'A', name: 'Test A', rating: 1200, tags: ['dp'] } },
        ]);
      }
      if (u.pathname.endsWith('/user.rating')) {
        return cfJson([]);
      }
      if (u.pathname.endsWith('/contest.list')) {
        assert.equal(u.searchParams.get('gym'), 'true');
        assert.ok(u.searchParams.get('apiSig'));
        return cfJson([{ id: 104000, name: 'BATU Private Mashup #1', type: 'ICPC', phase: 'FINISHED', durationSeconds: 18000 }]);
      }
      throw new Error(`Unexpected URL in test: ${u.pathname}`);
    },
  });

  const savedLinks = new Map();
  const dbClient = {
    from(table) {
      if (table === 'problems') {
        return {
          select() { return this; },
          eq() {
            return Promise.resolve({
              data: [{ id: 'p1', slug: 'intro-dp', title: 'مقدمة DP', title_en: 'Intro DP', topic: 'DP', difficulty: 'Medium', points: 200 }],
              error: null,
            });
          },
        };
      }
      if (table === 'user_cf_links') {
        let userIdFilter = null;
        const api = {
          select() { return api; },
          eq(col, val) {
            if (col === 'user_id') userIdFilter = val;
            return api;
          },
          maybeSingle() {
            return Promise.resolve({ data: savedLinks.get(userIdFilter) ?? null, error: null });
          },
          upsert(row) {
            savedLinks.set(row.user_id, row);
            return {
              select() { return this; },
              single() { return Promise.resolve({ data: row, error: null }); },
            };
          },
          delete() { return api; },
          then(resolve) {
            savedLinks.delete(userIdFilter);
            return Promise.resolve({ data: null, error: null }).then(resolve);
          },
        };
        return api;
      }
      throw new Error(`Unexpected table ${table}`);
    },
  };

  const authMiddleware = (req, _res, next) => {
    if (!req.get('x-test-user')) return next({ status: 401, message: 'unauthorized' });
    req.user = { id: req.get('x-test-user') };
    next();
  };

  const app = express();
  app.use(express.json());
  app.use(noStoreForUsers);
  app.use('/api/cf', createCodeforcesRouter({ client, dbClient, authMiddleware }));
  app.use(errorHandler);

  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}/api/cf`;

  // 1) /dna public edge cache
  const dnaRes = await fetch(`${base}/dna?handle=tourist`);
  assert.equal(dnaRes.status, 200);
  assert.equal(dnaRes.headers.get('cache-control'), 'public, s-maxage=600, stale-while-revalidate=60');
  const dnaJson = await dnaRes.json();
  assert.equal(dnaJson.user.handle, 'tourist');
  assert.equal(dnaJson.recommendedBankProblems[0].slug, 'intro-dp');

  // 2) /auth-studio always no-store + rejects keys in query params
  const queryLeakRes = await fetch(`${base}/auth-studio?apiKey=abc12345`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-test-user': 'user-1' },
    body: JSON.stringify({ apiKey: 'key12345678', apiSecret: 'sec12345678', action: 'gym_contests' }),
  });
  assert.equal(queryLeakRes.status, 400);
  assert.match(queryLeakRes.headers.get('cache-control'), /^no-store/);

  const studioRes = await fetch(`${base}/auth-studio`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-test-user': 'user-1' },
    body: JSON.stringify({ apiKey: 'key12345678', apiSecret: 'sec12345678', action: 'gym_contests', query: 'BATU' }),
  });
  assert.equal(studioRes.status, 200);
  assert.match(studioRes.headers.get('cache-control'), /^no-store/);
  const studioJson = await studioRes.json();
  assert.equal(studioJson.contests[0].id, 104000);

  // 3) /verify/start + /verify/complete challenge-response
  const startRes = await fetch(`${base}/verify/start`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-test-user': 'u1' },
    body: JSON.stringify({ handle: 'tourist' }),
  });
  assert.equal(startRes.status, 200);
  const startJson = await startRes.json();
  assert.match(startJson.code, /^ICPCHUB-/);

  globalThis.__TEST_CF_CODE = '';
  const failComplete = await fetch(`${base}/verify/complete`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-test-user': 'u1' },
    body: JSON.stringify({ challengeToken: startJson.challengeToken }),
  });
  assert.equal(failComplete.status, 400);

  globalThis.__TEST_CF_CODE = startJson.code;
  const okComplete = await fetch(`${base}/verify/complete`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-test-user': 'u1' },
    body: JSON.stringify({ challengeToken: startJson.challengeToken }),
  });
  assert.equal(okComplete.status, 200);
  const okJson = await okComplete.json();
  assert.equal(okJson.verified, true);
  assert.equal(okJson.link.cf_handle, 'tourist');
  delete globalThis.__TEST_CF_CODE;
});
