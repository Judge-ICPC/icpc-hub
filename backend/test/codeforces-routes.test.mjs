import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { createCodeforcesRouter } from '../src/routes/codeforces.js';
import { errorHandler } from '../src/lib/errors.js';
import { noStoreForUsers } from '../src/lib/cache.js';

test('CF routes بتحقق المدخلات وتحط Edge cache للزائر بس', async (t) => {
  const calls = [];
  const client = {
    async getPostMortem(input) {
      calls.push({ method: 'postmortem', input });
      return { contest: { id: 100 }, problems: [], submissions: [], missingHandles: [] };
    },
    async getTeamRadar(input) {
      calls.push({ method: 'radar', input });
      return { members: [], missingHandles: [], topics: [], owners: {}, blindSpots: [], pcStrategy: [], prescribedProblems: [] };
    },
  };
  const dbClient = { marker: 'db' };
  const app = express();
  app.use((req, _res, next) => {
    if (req.get('x-test-user')) req.user = { id: req.get('x-test-user') };
    next();
  });
  app.use(noStoreForUsers);
  app.use('/api/cf', createCodeforcesRouter({ client, dbClient }));
  app.use(errorHandler);

  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}/api/cf`;

  const postmortem = await fetch(`${base}/postmortem?contestId=100&handles=alpha,beta`);
  assert.equal(postmortem.status, 200);
  assert.equal(postmortem.headers.get('cache-control'), 'public, s-maxage=600, stale-while-revalidate=60');
  assert.deepEqual(calls[0], { method: 'postmortem', input: { contestId: '100', handles: ['alpha', 'beta'] } });

  const radar = await fetch(`${base}/team-radar?handles=alpha`);
  assert.equal(radar.status, 200);
  assert.equal(radar.headers.get('cache-control'), 'public, s-maxage=600, stale-while-revalidate=60');
  assert.deepEqual(calls[1], { method: 'radar', input: { handles: ['alpha'], db: dbClient } });

  const authed = await fetch(`${base}/team-radar?handles=alpha`, { headers: { 'x-test-user': 'user-1' } });
  assert.match(authed.headers.get('cache-control'), /^no-store/);

  const invalid = await fetch(`${base}/postmortem?contestId=100%3Bdrop&handles=alpha`);
  assert.equal(invalid.status, 400);
  assert.equal((await invalid.json()).error.code, 'bad_request');
});
