import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { createCodeforcesClient } from '../src/lib/codeforcesClient.js';
import { createCodeforcesOfficialRouter } from '../src/routes/codeforces.js';
import { errorHandler } from '../src/lib/errors.js';

test('user.status بيبعت handle مش handles (Codeforces API spec)', async () => {
  const urls = [];
  const client = createCodeforcesClient({
    minIntervalMs: 0,
    fetchImpl: async (url) => {
      urls.push(String(url));
      return new Response(JSON.stringify({ status: 'OK', result: [] }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    },
  });
  await client.getUserStatus('tourist', { from: 1, count: 200 });
  assert.equal(urls.length, 1);
  const url = new URL(urls[0]);
  assert.equal(url.pathname, '/api/user.status');
  assert.equal(url.searchParams.get('handle'), 'tourist');
  assert.equal(url.searchParams.has('handles'), false);
});

test('sync بيحفظ participant_type من s.author.participantType', async (t) => {
  const upserts = [];
  const account = { user_id: 'user-1', handle: 'tourist', last_synced_at: null, last_submission_id: 0 };
  const dbClient = {
    from(table) {
      const chain = {
        select: () => chain,
        eq: () => chain,
        maybeSingle: async () => ({ data: account, error: null }),
        upsert: async (rows) => { upserts.push({ table, rows }); return { error: null }; },
        update: () => chain,
        then: (resolve) => resolve({ error: null }),
      };
      return chain;
    },
  };
  const client = {
    async getUserInfo() { return { rating: 3800, maxRating: 4000, rank: 'legendary grandmaster', maxRank: 'legendary grandmaster' }; },
    async getUserStatus() {
      return [{
        id: 12345,
        verdict: 'OK',
        passedTestCount: 10,
        programmingLanguage: 'GNU C++17',
        creationTimeSeconds: 1700000000,
        author: { participantType: 'CONTESTANT' },
        problem: { contestId: 1730, index: 'A', name: 'Planar Reflections', rating: 800, tags: ['dp'] },
      }];
    },
  };
  const app = express();
  app.use(express.json());
  app.use('/api/codeforces', createCodeforcesOfficialRouter({
    client,
    dbClient,
    authMiddleware: (req, _res, next) => { req.user = { id: 'user-1' }; next(); },
  }));
  app.use(errorHandler);
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  t.after(() => new Promise((resolve) => server.close(resolve)));

  const res = await fetch(`http://127.0.0.1:${server.address().port}/api/codeforces/sync`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: '{}',
  });
  assert.equal(res.status, 200);
  assert.equal(upserts.length, 1);
  assert.equal(upserts[0].table, 'cf_submissions');
  assert.equal(upserts[0].rows[0].participant_type, 'CONTESTANT');
});

test('user.rating بيبعت handle مش handles (Codeforces API spec)', async () => {
  const { createCodeforcesClient } = await import('../src/lib/codeforcesClient.js');
  const urls = [];
  const client = createCodeforcesClient({
    minIntervalMs: 0,
    fetchImpl: async (url) => {
      urls.push(String(url));
      return new Response(JSON.stringify({ status: 'OK', result: [] }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    },
  });
  await client.getUserRating('tourist');
  assert.equal(urls.length, 1);
  const url = new URL(urls[0]);
  assert.equal(url.pathname, '/api/user.rating');
  assert.equal(url.searchParams.get('handle'), 'tourist');
  assert.equal(url.searchParams.has('handles'), false);
});
