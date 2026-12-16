import test from 'node:test';
import assert from 'node:assert/strict';
import { parse, runCodeSchema } from '../src/lib/validate.js';
import { executeCodeRun } from '../src/lib/codeRunner.js';
import { runOnJudge0 } from '../src/judge/judge0.js';

const PROBLEM_ID = '11111111-1111-4111-8111-111111111111';
const USER = { id: '22222222-2222-4222-8222-222222222222', role: 'student' };

function fakeDb({
  problem = { id: PROBLEM_ID, time_limit_ms: 1000, memory_limit_mb: 256, is_published: true },
  samples = [
    { ordinal: 1, input: '2 3\n', expected_output: '5\n', is_sample: true },
    { ordinal: 2, input: '10 20\n', expected_output: '30\n', is_sample: true },
  ],
  contests = [],
} = {}) {
  const inserted = [];
  return {
    inserted,
    from(table) {
      const chain = {
        select() {
          return chain;
        },
        eq() {
          return chain;
        },
        gt() {
          return chain;
        },
        in() {
          return chain;
        },
        order() {
          return chain;
        },
        limit() {
          if (table === 'problem_tests') {
            return Promise.resolve({ data: samples, error: null });
          }
          return Promise.resolve({ data: [], error: null });
        },
        maybeSingle() {
          if (table === 'problems') {
            return Promise.resolve({ data: problem, error: null });
          }
          if (table === 'team_members') {
            return Promise.resolve({ data: null, error: null });
          }
          return Promise.resolve({ data: null, error: null });
        },
        insert(row) {
          inserted.push({ table, row });
          return Promise.resolve({ data: row, error: null });
        },
        then(resolve) {
          if (table === 'contests') {
            return Promise.resolve({ data: contests, error: null }).then(resolve);
          }
          if (table === 'contest_problems') {
            return Promise.resolve({ data: [], error: null }).then(resolve);
          }
          return Promise.resolve({ data: [], error: null }).then(resolve);
        },
      };
      return chain;
    },
  };
}

test('runCodeSchema: يقبل الأمثلة والمدخل المخصص ويرفض الحقول الزيادة', () => {
  const okSamples = parse(runCodeSchema, {
    problem_id: PROBLEM_ID,
    language: 'cpp',
    code: 'int main() { return 0; }',
  });
  assert.equal(okSamples.custom_input, undefined);

  const okCustom = parse(runCodeSchema, {
    problem_id: PROBLEM_ID,
    language: 'python',
    code: 'print(42)',
    custom_input: '1 2 3\n',
  });
  assert.equal(okCustom.custom_input, '1 2 3\n');

  assert.throws(() =>
    parse(runCodeSchema, {
      problem_id: PROBLEM_ID,
      language: 'cpp',
      code: 'int main() {}',
      verdict: 'AC',
    }),
  );
});

test('executeCodeRun (samples): يشغّل العينات بس ومابيكتبش في جدول submissions', async () => {
  const db = fakeDb();
  let capturedJob = null;
  const outcome = await executeCodeRun({
    db,
    user: USER,
    judgeBackend: 'judge0',
    body: {
      problem_id: PROBLEM_ID,
      language: 'python',
      code: 'a,b = map(int, input().split()); print(a+b)',
    },
    judge: async (job) => {
      capturedJob = job;
      return {
        backend: 'judge0',
        status: 'ok',
        tests: [
          { index: 0, status: 'pass', time_ms: 14, memory_kb: 4200, is_sample: true, stdout_preview: '5\n', stderr_preview: '', expected_preview: '5\n' },
          { index: 1, status: 'wrong_answer', time_ms: 18, memory_kb: 4300, is_sample: true, stdout_preview: '99\n', stderr_preview: '', expected_preview: '30\n' },
        ],
      };
    },
  });

  assert.equal(capturedJob.includeSampleOutput, true);
  assert.equal(capturedJob.customRun, false);
  assert.equal(outcome.mode, 'samples');
  assert.equal(outcome.verdict, 'WA');
  assert.equal(outcome.passed, 1);
  assert.equal(outcome.total, 2);
  assert.equal(outcome.runtime_ms, 18);
  assert.equal(outcome.memory_kb, 4300);
  assert.equal(outcome.cases[0].stdout_preview, '5\n');
  assert.equal(outcome.cases[1].stdout_preview, '99\n');
  assert.equal(outcome.cases[1].expected_preview, '30\n');
  assert.deepEqual(
    db.inserted.filter((x) => x.table === 'submissions'),
    [],
    'التجربة التفاعلية عمرها ما بتسجّل صف في submissions',
  );
});

test('executeCodeRun (custom_input): بيرجّع مخرجات البرنامج بحالة RAN من غير مقارنة متوقعة', async () => {
  const db = fakeDb();
  const outcome = await executeCodeRun({
    db,
    user: USER,
    judgeBackend: 'judge0',
    body: {
      problem_id: PROBLEM_ID,
      language: 'cpp',
      code: '#include <iostream>\nint main(){ std::cout << 777; }',
      custom_input: 'custom stdin\n',
    },
    judge: async (job) => {
      assert.equal(job.customRun, true);
      assert.equal(job.tests.length, 1);
      assert.equal(job.tests[0].input, 'custom stdin\n');
      return {
        backend: 'judge0',
        status: 'ok',
        tests: [
          {
            index: 0,
            status: 'pass',
            time_ms: 9,
            memory_kb: 3100,
            is_sample: true,
            stdout_preview: '777',
            stderr_preview: 'debug note',
          },
        ],
      };
    },
  });

  assert.equal(outcome.mode, 'custom');
  assert.equal(outcome.verdict, 'RAN');
  assert.equal(outcome.passed, 1);
  assert.equal(outcome.total, 1);
  assert.equal(outcome.cases[0].status, 'ran');
  assert.equal(outcome.cases[0].stdout_preview, '777');
  assert.equal(outcome.cases[0].stderr_preview, 'debug note');
  assert.equal(outcome.cases[0].expected_preview, null);
});

test('runOnJudge0 مع includeSampleOutput و customRun: بيرجّع stdout_preview حتى عند النجاح', async () => {
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url, init = {}) => {
    const u = String(url);
    const method = (init.method ?? 'GET').toUpperCase();
    if (method === 'GET' && u.endsWith('/languages')) {
      return new Response(JSON.stringify([{ id: 71, name: 'Python (3.8.1)' }]), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    }
    if (method === 'POST' && u.includes('/submissions/batch')) {
      return new Response(JSON.stringify([{ token: 'tok1' }]), {
        status: 201,
        headers: { 'content-type': 'application/json' },
      });
    }
    if (method === 'GET' && u.includes('/submissions/batch')) {
      return new Response(
        JSON.stringify({
          submissions: [
            {
              token: 'tok1',
              status: { id: 3, description: 'Accepted' },
              stdout: 'hello judge\n',
              stderr: 'trace\n',
              time: '0.015',
              memory: 3584,
            },
          ],
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      );
    }
    return new Response('not found', { status: 404 });
  };

  try {
    const res = await runOnJudge0({
      language: 'python',
      code: 'print("hello judge")',
      tests: [{ input: 'x\n', expected_output: '', is_sample: true }],
      time_limit_ms: 2000,
      memory_limit_mb: 256,
      includeSampleOutput: true,
      customRun: true,
    });
    assert.equal(res.status, 'ok');
    assert.equal(res.tests[0].status, 'pass');
    assert.equal(res.tests[0].stdout_preview, 'hello judge\n');
    assert.equal(res.tests[0].stderr_preview, 'trace\n');
  } finally {
    globalThis.fetch = realFetch;
  }
});
