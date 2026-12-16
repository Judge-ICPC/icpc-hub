/**
 * اختبارات سلسلة الاحتياط المجانية من 4 مستويات:
 *   judge0 (ce.judge0.com) → judge0_extra (extra-ce.judge0.com) → godbolt → wandbox
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { planBackends, createCallBudget } from '../src/judge/policy.js';
import { chooseLanguageId, runOnJudge0Extra, resetLanguageCache } from '../src/judge/judge0.js';
import { LANGUAGES } from '../src/judge/languages.js';
import { runOnGodbolt, normalizeJavaForSingleFile } from '../src/judge/godbolt.js';
import { runOnWandbox, normalizeJavaForWandbox, resetWandboxCache } from '../src/judge/wandbox.js';
import { executePlan } from '../src/judge/index.js';

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

const sampleJob = (overrides = {}) => ({
  language: 'cpp',
  code: '#include <bits/stdc++.h>\nint main(){int a;std::cin>>a;std::cout<<a*2;}',
  tests: [
    { input: '21\n', expected_output: '42\n', is_sample: true },
    { input: '5\n', expected_output: '10\n', is_sample: false },
  ],
  time_limit_ms: 2000,
  memory_limit_mb: 256,
  ...overrides,
});

test('planBackends: يرتّب 4 محركات لما الاحتياط مفعّل، ويحافظ على الافتراضي المقفول', () => {
  assert.deepEqual(planBackends({ backend: 'judge0' }), ['judge0']);
  assert.deepEqual(
    planBackends({
      backend: 'judge0',
      judge0ExtraFallback: true,
      godboltFallback: true,
      wandboxFallback: true,
    }),
    ['judge0', 'judge0_extra', 'godbolt', 'wandbox'],
  );
  assert.deepEqual(
    planBackends({
      backend: 'auto',
      dockerHealthy: false,
      judge0Fallback: true,
      judge0ExtraFallback: true,
      godboltFallback: true,
      wandboxFallback: true,
    }),
    ['judge0', 'judge0_extra', 'godbolt', 'wandbox', 'docker'],
  );
});

test('chooseLanguageId: يطابق قايمة extra-ce.judge0.com (Clang / PyML / OpenJDK)', () => {
  const extraLanguages = [
    { id: 2, name: 'C++ (Clang 10.0.1)' },
    { id: 14, name: 'C++ (Clang 9.0.1)' },
    { id: 32, name: 'Python for ML (3.13.2)' },
    { id: 25, name: 'Python for ML (3.11.2)' },
    { id: 4, name: 'Java (OpenJDK 14.0.1)' },
  ];
  assert.equal(chooseLanguageId(extraLanguages, LANGUAGES.cpp), 2);
  assert.equal(chooseLanguageId(extraLanguages, LANGUAGES.python), 32);
  assert.equal(chooseLanguageId(extraLanguages, LANGUAGES.java), 4);
});

test('runOnJudge0Extra: يبعت على extra-ce ويرجع backend = judge0_extra', async () => {
  resetLanguageCache();
  const realFetch = globalThis.fetch;
  const seenUrls = [];
  globalThis.fetch = async (url, opts = {}) => {
    const href = String(url);
    seenUrls.push(href);
    if (href.endsWith('/languages')) {
      return json([
        { id: 2, name: 'C++ (Clang 10.0.1)' },
        { id: 32, name: 'Python for ML (3.13.2)' },
      ]);
    }
    if (href.includes('/submissions/batch') && (opts.method ?? 'GET') === 'POST') {
      return json([{ token: 'tok-1' }, { token: 'tok-2' }]);
    }
    if (href.includes('/submissions/batch')) {
      return json({
        submissions: [
          { token: 'tok-1', status: { id: 3 }, stdout: '42\n', time: '0.01', memory: 900 },
          { token: 'tok-2', status: { id: 3 }, stdout: '10\n', time: '0.01', memory: 900 },
        ],
      });
    }
    throw new Error(`unexpected fetch: ${href}`);
  };
  try {
    const res = await runOnJudge0Extra(sampleJob());
    assert.equal(res.backend, 'judge0_extra');
    assert.equal(res.status, 'ok');
    assert.equal(res.tests.length, 2);
    assert.ok(seenUrls.every((u) => u.startsWith('https://extra-ce.judge0.com')));
  } finally {
    globalThis.fetch = realFetch;
    resetLanguageCache();
  }
});

test('runOnGodbolt: pass و WA و compilation_error و TLE وتوحيد Java و 500', async () => {
  assert.equal(
    normalizeJavaForSingleFile('public class Main { public static void main(String[] a){} }'),
    'class Main { public static void main(String[] a){} }',
  );

  const realFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async (_url, opts) => {
    calls += 1;
    const payload = JSON.parse(opts.body);
    if (payload.options.executeParameters.stdin === '5\n') {
      return json({ code: 0, didExecute: true, stdout: [{ text: '999' }], stderr: [], execTime: 12 });
    }
    return json({ code: 0, didExecute: true, stdout: [{ text: '42' }], stderr: [], execTime: 8 });
  };
  try {
    const wa = await runOnGodbolt(sampleJob());
    assert.equal(wa.backend, 'godbolt');
    assert.equal(wa.tests[0].status, 'pass');
    assert.equal(wa.tests[1].status, 'wrong_answer');
    assert.equal(wa.tests[1].actual_preview, undefined, 'التست المخفي لا يسرب مخرجاته');
    assert.equal(calls, 2);
  } finally {
    globalThis.fetch = realFetch;
  }

  // compilation_error مع إزالة أكواد الألوان ANSI
  globalThis.fetch = async () =>
    json({
      code: -1,
      didExecute: false,
      buildResult: { code: 1, stderr: [{ text: '\u001b[01m<source>:1:1: error: bad syntax\u001b[m' }] },
    });
  try {
    const ce = await runOnGodbolt(sampleJob());
    assert.equal(ce.status, 'compilation_error');
    assert.match(ce.compile_output, /<source>:1:1: error: bad syntax/);
    assert.doesNotMatch(ce.compile_output, /\u001b\[/);
  } finally {
    globalThis.fetch = realFetch;
  }

  // timedOut -> time_limit
  globalThis.fetch = async () =>
    json({ code: 1, didExecute: true, timedOut: true, stdout: [], stderr: [] });
  try {
    const tle = await runOnGodbolt(sampleJob({ tests: [{ input: '1\n', expected_output: '1\n', is_sample: true }] }));
    assert.equal(tle.tests[0].status, 'time_limit');
  } finally {
    globalThis.fetch = realFetch;
  }

  // HTTP 500 -> يرمي استثناء حتى يكمل executePlan للمحرك التالي
  globalThis.fetch = async () => json({ error: 'down' }, 500);
  try {
    await assert.rejects(() => runOnGodbolt(sampleJob()), (err) => err.code === 'godbolt_http_500');
  } finally {
    globalThis.fetch = realFetch;
  }
});

test('runOnWandbox: pass و WA و compilation_error و TLE وتوحيد Java و 429', async () => {
  assert.equal(
    normalizeJavaForWandbox('public class Main { public static void main(String[] a){} }'),
    'class Main { public static void main(String[] a){} }',
  );

  resetWandboxCache();
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url, opts) => {
    const href = String(url);
    if (href.endsWith('/api/list.json')) {
      return json([{ language: 'C++', name: 'gcc-13.2.0' }]);
    }
    const body = JSON.parse(opts.body);
    if (body.stdin === '5\n') return json({ status: '0', program_output: '10\n', program_error: '' });
    return json({ status: '0', program_output: '42\n', program_error: '' });
  };
  try {
    const ac = await runOnWandbox(sampleJob());
    assert.equal(ac.backend, 'wandbox');
    assert.equal(ac.status, 'ok');
    assert.deepEqual(ac.tests.map((t) => t.status), ['pass', 'pass']);
  } finally {
    globalThis.fetch = realFetch;
    resetWandboxCache();
  }

  // WA + إخفاء التست غير العينة
  globalThis.fetch = async () => json({ status: '0', program_output: '777\n', program_error: '' });
  try {
    const wa = await runOnWandbox(sampleJob({ tests: [{ input: '5\n', expected_output: '10\n', is_sample: false }] }));
    assert.equal(wa.tests[0].status, 'wrong_answer');
    assert.equal(wa.tests[0].actual_preview, undefined);
  } finally {
    globalThis.fetch = realFetch;
    resetWandboxCache();
  }

  // compilation_error
  globalThis.fetch = async () => json({ status: '1', compiler_error: 'error: expected ;', program_output: '', program_error: '' });
  try {
    const ce = await runOnWandbox(sampleJob());
    assert.equal(ce.status, 'compilation_error');
    assert.match(ce.compile_output, /expected ;/);
  } finally {
    globalThis.fetch = realFetch;
    resetWandboxCache();
  }

  // TLE via SIGXCPU
  globalThis.fetch = async () => json({ status: '', signal: 'SIGXCPU', program_output: '' });
  try {
    const tle = await runOnWandbox(sampleJob());
    assert.equal(tle.tests[0].status, 'time_limit');
  } finally {
    globalThis.fetch = realFetch;
    resetWandboxCache();
  }

  // HTTP 429 -> يرمي استثناء للتحويل للمحرك التالي
  globalThis.fetch = async () => json({ error: 'rate limit' }, 429);
  try {
    await assert.rejects(() => runOnWandbox(sampleJob()), (err) => err.code === 'wandbox_rate_limited');
  } finally {
    globalThis.fetch = realFetch;
    resetWandboxCache();
  }
});

test('executePlan: تسلسل 4 مستويات (judge0 → judge0_extra → godbolt → wandbox)', async () => {
  const tried = [];
  const fallbacks = [];
  const result = await executePlan(['judge0', 'judge0_extra', 'godbolt', 'wandbox'], sampleJob(), {
    judge0Budget: createCallBudget({ maxCalls: 10, windowMs: 60000 }),
    judge0ExtraBudget: createCallBudget({ maxCalls: 10, windowMs: 60000 }),
    godboltBudget: createCallBudget({ maxCalls: 10, windowMs: 60000 }),
    wandboxBudget: createCallBudget({ maxCalls: 10, windowMs: 60000 }),
    runJudge0: async () => {
      tried.push('judge0');
      throw new Error('judge0 429');
    },
    runJudge0Extra: async () => {
      tried.push('judge0_extra');
      throw new Error('extra-ce timeout');
    },
    runGodbolt: async () => {
      tried.push('godbolt');
      throw new Error('godbolt 503');
    },
    runWandbox: async () => {
      tried.push('wandbox');
      return { backend: 'wandbox', status: 'ok', tests: [{ index: 0, status: 'pass', is_sample: true }] };
    },
    onFallback: (info) => fallbacks.push(info),
  });

  assert.deepEqual(tried, ['judge0', 'judge0_extra', 'godbolt', 'wandbox']);
  assert.equal(result.backend, 'wandbox');
  assert.equal(fallbacks.length, 1);
  assert.equal(fallbacks[0].backend, 'wandbox');
  assert.equal(fallbacks[0].first_choice, 'judge0');
});
