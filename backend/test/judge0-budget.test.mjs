import test from 'node:test';
import assert from 'node:assert/strict';
import { createDurableJudge0Budget } from '../src/lib/judge0Budget.js';
import { executePlan } from '../src/judge/index.js';

test('ميزانية Judge0 الدائمة ذرّية: طلب واحد بس ياخد آخر مكان', async () => {
  let hits = 0;
  const calls = [];
  const budget = createDurableJudge0Budget({
    maxCalls: 2,
    windowMs: 60000,
    durableEnabled: () => true,
    hitImpl: async (bucket, key, windowMs) => {
      calls.push({ bucket, key, windowMs });
      hits += 1;
      return { hits };
    },
    peekImpl: async () => hits,
  });

  const consumed = await Promise.all([
    budget.tryConsume(),
    budget.tryConsume(),
    budget.tryConsume(),
  ]);

  assert.deepEqual(consumed, [true, true, false]);
  assert.equal(await budget.remaining(), 0);
  assert.deepEqual(calls, [
    { bucket: 'judge0-budget', key: 'global', windowMs: 60000 },
    { bucket: 'judge0-budget', key: 'global', windowMs: 60000 },
    { bucket: 'judge0-budget', key: 'global', windowMs: 60000 },
  ]);
});

test('سقوط التخزين الدائم بيرجع لميزانية الذاكرة من غير إسقاط التصحيح', async () => {
  const budget = createDurableJudge0Budget({
    maxCalls: 1,
    durableEnabled: () => true,
    hitImpl: async () => null,
    peekImpl: async () => null,
  });

  assert.equal(await budget.tryConsume(), true);
  assert.equal(await budget.tryConsume(), false);
  assert.equal(await budget.remaining(), 0);
});

test('executePlan بيستنى الاستهلاك الذري قبل نداء Judge0', async () => {
  let hits = 0;
  let externalCalls = 0;
  const budget = createDurableJudge0Budget({
    maxCalls: 1,
    durableEnabled: () => true,
    hitImpl: async () => ({ hits: ++hits }),
    peekImpl: async () => hits,
  });
  const job = { tests: [{ is_sample: true }] };

  await executePlan(['judge0'], job, {
    judge0Budget: budget,
    runJudge0: async () => {
      externalCalls += 1;
      return { backend: 'judge0', status: 'ok', tests: [] };
    },
  });
  await assert.rejects(
    () => executePlan(['judge0'], job, {
      judge0Budget: budget,
      runJudge0: async () => {
        externalCalls += 1;
        return { backend: 'judge0', status: 'ok', tests: [] };
      },
    }),
    (error) => error.code === 'judge0_budget_exhausted',
  );

  assert.equal(externalCalls, 1);
});
