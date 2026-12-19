import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { createCodeforcesRouter } from '../src/routes/codeforces.js';
import { classifyError } from '../src/lib/errors.js';
import { getDuel } from '../src/lib/duelStore.js';
import { errorHandler } from '../src/lib/errors.js';

test('auth-studio من غير دخول بيرجع 401', async (t) => {
  const app = express();
  app.use(express.json());
  app.use('/api/cf', createCodeforcesRouter({
    client: { async runAuthenticatedStudio() { throw new Error('must not run'); } },
    dbClient: {},
    authMiddleware: (_req, res) => res.status(401).json({ error: { code: 'unauthorized' } }),
  }));
  app.use(errorHandler);
  const server = app.listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  t.after(() => new Promise((r) => server.close(r)));
  const res = await fetch(`http://127.0.0.1:${server.address().port}/api/cf/auth-studio`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}',
  });
  assert.equal(res.status, 401);
});

test('Postgres 22P02 بيتصنف 404 مش 500', () => {
  const err = new Error('invalid input syntax for type uuid');
  err.code = '22P02';
  assert.equal(classifyError(err).status, 404);
});

test('getDuel بمعرف مش UUID بيرجع null من غير ما يضرب الداتابيز', async () => {
  assert.equal(await getDuel('demo-duel'), null);
});
