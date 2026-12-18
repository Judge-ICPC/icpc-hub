/**
 * حراسة حدود الـsandbox: عزل البيئة، حد المخرجات، والقتل الكامل للشجرة.
 *
 * التيستات الحية بتشغّل runner.py الحقيقي بنفس طريقة judge-integrity،
 * وبتتخطى على ويندوز لأن الـrunner بيعتمد على POSIX (wait4/rlimit) —
 * CI على ubuntu بيشغلها كلها.
 */
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { dockerArgs } from '../../security/dockerArgs.mjs';
import { verifyReply } from '../../security/verify.mjs';

const RUNNER = fileURLToPath(new URL('../../security/runner.py', import.meta.url));

function resolvePython() {
  for (const cand of ['python3', 'python']) {
    const r = spawnSync(cand, ['--version'], { encoding: 'utf8' });
    if (r.status === 0) return cand;
  }
  return null;
}
const PYTHON = resolvePython();
const RUNNER_USABLE = process.platform !== 'win32' && PYTHON !== null;
const liveTest = RUNNER_USABLE ? test : test.skip;
const JUDGE_TMP_ROOT = mkdtempSync(join(tmpdir(), 'icpc-sandbox-test-'));
after(() => rmSync(JUDGE_TMP_ROOT, { recursive: true, force: true }));

function runLive(code, { expected = '1', timeLimitMs = 2000, memMb = 64 } = {}) {
  const key = randomBytes(32).toString('hex');
  const job = {
    language: 'python',
    code,
    tests: [{ input: '', expected_output: expected, is_sample: true }],
    time_limit_ms: timeLimitMs,
    memory_limit_mb: memMb,
    signing_key: key,
  };
  const started = Date.now();
  const proc = spawnSync(PYTHON, [RUNNER], {
    input: JSON.stringify(job),
    encoding: 'utf8',
    timeout: 60000,
    env: {
      ...process.env,
      JUDGE_TMP_ROOT,
      DATABASE_URL: 'postgres://canary-should-never-leak',
      JWT_SECRET: 'canary-jwt-secret-value-0123456789',
      CANARY_SECRET_XYZ: 'leak-me-not',
    },
  });
  const elapsedMs = Date.now() - started;
  const verdict = verifyReply({ exitCode: proc.status, stdout: proc.stdout ?? '', keyHex: key });
  return { verdict, elapsedMs, stderr: (proc.stderr ?? '').slice(0, 500) };
}

// ---- فحوص ثابتة (بتشتغل في أي مكان) ----

test('dockerArgs: مفيش تمرير لأسرار الهوست (HOME/TMPDIR بس)', () => {
  const args = dockerArgs({ name: 't1', image: 'python:3.12-slim', memMb: 256 });
  const envs = args.filter((a, i) => args[i - 1] === '--env').sort();
  assert.deepEqual(envs, ['HOME=/tmp', 'TMPDIR=/tmp']);
  assert.ok(!args.some((a) => /DATABASE_URL|JWT_SECRET|_SECRET|_TOKEN|API_KEY/.test(a)));
});

test('dockerArgs: أعلام العزل الأساسية موجودة ومفيش --privileged/--cap-add', () => {
  const args = dockerArgs({ name: 't2', image: 'gcc:13', memMb: 256 });
  const has = (flag, val) =>
    args.some((a, i) => a === flag && (val === undefined || args[i + 1] === val));
  assert.ok(has('--network', 'none'));
  assert.ok(has('--read-only'));
  assert.ok(has('--cap-drop', 'ALL'));
  assert.ok(!args.includes('--privileged'));
  assert.ok(!args.includes('--cap-add'));
  assert.ok(has('--security-opt', 'no-new-privileges'));
  assert.ok(has('--rm'));
  assert.ok(has('--pids-limit'));
  assert.ok(has('--ipc', 'none'));
});

test('runner.py: env الطالب allowlist صريح، مفيش shell، وفيه killpg وclamps', () => {
  const src = readFileSync(RUNNER, 'utf8');
  assert.ok(!src.includes('shell=True'), 'runner must never use a shell');
  assert.ok(src.includes('os.killpg'), 'timeout must kill the whole process group');
  assert.ok(src.includes('RLIMIT_FSIZE'), 'output file size must be capped by rlimit');
  assert.ok(src.includes('JUDGE_TMP_ROOT'), 'tmp root override expected');
  assert.ok(src.includes('min(60000') && src.includes('max(50'), 'job limits must be clamped');
  const envBlock = src.match(/env = \{([\s\S]*?)\n    \}/)?.[1] ?? '';
  const keys = [...envBlock.matchAll(/"([A-Z_]+)":/g)].map((m) => m[1]);
  assert.ok(keys.length > 0, 'student env block not found');
  const allowed = new Set(['PATH', 'HOME', 'TMPDIR', 'LANG', 'PYTHONIOENCODING']);
  for (const k of keys) assert.ok(allowed.has(k), `unexpected student env key: ${k}`);
});

// ---- فحوص حية على الـrunner الحقيقي (POSIX) ----

liveTest('عزل البيئة: كود الطالب ما بيشوفش أي سر من بيئة السيرفر', () => {
  const code = 'import os, json\nprint(json.dumps(sorted(os.environ.keys())))\n';
  const { verdict } = runLive(code);
  assert.equal(verdict.ok, true);
  const preview = verdict.result.tests[0].actual_preview ?? '';
  for (const secret of ['DATABASE_URL', 'JWT_SECRET', 'CANARY_SECRET_XYZ', 'leak-me-not', 'canary']) {
    assert.ok(!preview.includes(secret), `leaked into student env: ${secret}`);
  }
  const keys = JSON.parse(preview);
  const allowed = new Set(['PATH', 'HOME', 'TMPDIR', 'LANG', 'PYTHONIOENCODING']);
  for (const k of keys) assert.ok(allowed.has(k), `unexpected env key in student env: ${k}`);
});

liveTest('حد المخرجات: طباعة 20MB بتتقتل عند حد الملف (runtime_error) مش OOM للرنر', () => {
  const { verdict, elapsedMs } = runLive("print('x' * 20000000, end='')\n");
  assert.equal(verdict.ok, true, 'signed reply must still come back');
  assert.equal(verdict.result.tests[0].status, 'runtime_error');
  assert.ok(elapsedMs < 15000, `runner took too long: ${elapsedMs}ms`);
});

liveTest('المهلة: نوم طويل بيتقتل في ميعاده ويرجع time_limit', () => {
  const { verdict, elapsedMs } = runLive('import time\ntime.sleep(30)\n', { timeLimitMs: 300 });
  assert.equal(verdict.ok, true);
  assert.equal(verdict.result.tests[0].status, 'time_limit');
  assert.ok(elapsedMs < 8000, `timeout kill took too long: ${elapsedMs}ms`);
});

liveTest('شجرة العمليات: الحفيد بيتقتل مع أبوه عند المهلة (killpg)', async () => {
  const sentinel = join(JUDGE_TMP_ROOT, 'grandchild-sentinel.txt');
  // الحفيد بـos.fork() مباشرة (عملية واحدة خفيفة، من غير exec لبايثون تاني):
  // الـfork_exec بتاع subprocess كان بيختنق تحت RLIMIT_AS في CI ويموّت الابن
  // قبل المهلة (runtime_error بدل time_limit) — رُصد مرتين في CI الحقيقي.
  // مهلة 800ms: الابن بيولّد الحفيد فورًا تقريبًا، والحفيد كان هيكتب بعد
  // 2.5s، والقتل الكلي (killpg) عند 1.1s — هامش مريح للجهتين.
  const code =
    'import os, time\n' +
    'try:\n' +
    '    pid = os.fork()\n' +
    'except Exception as e:\n' +
    "    print('GRANDCHILD_SPAWN_FAILED', repr(e), flush=True)\n" +
    '    raise\n' +
    'if pid == 0:\n' +
    '    time.sleep(2.5)\n' +
    `    open(${JSON.stringify(sentinel)}, 'w').write('x')\n` +
    '    os._exit(0)\n' +
    'time.sleep(30)\n';
  const { verdict, stderr } = runLive(code, { timeLimitMs: 800, memMb: 512 });
  const preview = verdict.result?.tests?.[0]?.actual_preview ?? '';
  assert.equal(verdict.ok, true, `signed reply missing; stderr: ${stderr}; preview: ${preview}`);
  assert.equal(verdict.result.tests[0].status, 'time_limit', `stderr: ${stderr}; preview: ${preview}`);
  await new Promise((r) => setTimeout(r, 2000));
  assert.equal(existsSync(sentinel), false, 'grandchild survived the timeout kill');
});
