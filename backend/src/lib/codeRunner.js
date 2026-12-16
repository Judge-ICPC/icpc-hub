/**
 * تجربة الكود التفاعلية (Run) — بدون تسجيل صف في `submissions` أو عقوبة وقت في المسابقات.
 *
 * بتنفّذ الكود على:
 *   1) الأمثلة المعلنة للمسألة (`is_sample = true`، بحد أقصى 6 أمثلة)، أو
 *   2) مدخل مخصص (`custom_input`) يكتبه المتسابق لتجربة الحالات الحدية.
 *
 * التستات المخفية (`is_sample = false`) عمرها ما بتتقري هنا ولا بتتنفذ في المسار ده.
 */
import { config } from '../config.js';
import { judgeSubmission } from '../judge/index.js';
import { effectiveLimits } from '../judge/limits.js';
import { judgingEnabled } from '../judge/policy.js';
import { isAdmin } from './auth.js';
import { SEALED_MESSAGE, loadSealedProblemIds, problemSealDecision } from './contestSeal.js';
import { conflict, forbidden, notFound, tooMany, unavailable } from './errors.js';
import { log, securityEvent } from './logger.js';

const MAX_SAMPLE_CASES = 6;
const PREVIEW_LIMIT = 1200;

function statusToVerdict(status, { isCustom = false } = {}) {
  if (isCustom && (status === 'pass' || status === 'ran')) return 'RAN';
  switch (status) {
    case 'pass':
      return 'AC';
    case 'wrong_answer':
      return 'WA';
    case 'time_limit':
      return 'TLE';
    case 'memory_limit':
      return 'MLE';
    case 'runtime_error':
      return 'RE';
    default:
      return 'IE';
  }
}

export async function executeCodeRun({
  db,
  user,
  body,
  judge = judgeSubmission,
  judgeBackend = config.JUDGE_BACKEND,
}) {
  if (!judgingEnabled(judgeBackend)) {
    throw unavailable(
      'judge_disabled',
      'التصحيح مش متفعل على السيرفر ده لسه. التجربة هتتاح أول ما محرك التصحيح يتوصل.',
    );
  }

  const { data: problem, error: problemError } = await db
    .from('problems')
    .select('id, time_limit_ms, memory_limit_mb, is_published')
    .eq('id', body.problem_id)
    .maybeSingle();
  if (problemError) throw problemError;
  if (!problem || !problem.is_published) throw notFound('المسألة مش موجودة');

  if (!isAdmin(user)) {
    const sealedIds = await loadSealedProblemIds(db, { userId: user.id });
    if (problemSealDecision({ problemId: problem.id, sealedIds }).sealed) {
      await securityEvent('problem.sealed_run', {
        user_id: user.id,
        problem_id: problem.id,
      });
      throw forbidden(SEALED_MESSAGE);
    }
  }

  const isCustom = typeof body.custom_input === 'string';
  let tests = [];

  if (isCustom) {
    tests = [
      {
        ordinal: 1,
        input: body.custom_input,
        expected_output: '',
        is_sample: true,
      },
    ];
  } else {
    const { data: sampleRows, error: testsError } = await db
      .from('problem_tests')
      .select('ordinal, input, expected_output, is_sample')
      .eq('problem_id', problem.id)
      .eq('is_sample', true)
      .order('ordinal', { ascending: true })
      .limit(MAX_SAMPLE_CASES);
    if (testsError) throw testsError;
    tests = sampleRows ?? [];
    if (tests.length === 0) {
      throw conflict('المسألة دي مالهاش أمثلة متاحة للتجربة — استخدم المدخل المخصص');
    }
  }

  const limits = effectiveLimits({
    language: body.language,
    time_limit_ms: problem.time_limit_ms,
    memory_limit_mb: problem.memory_limit_mb,
  });

  let result;
  try {
    result = await judge({
      language: body.language,
      code: body.code,
      tests,
      time_limit_ms: limits.time_limit_ms,
      memory_limit_mb: limits.memory_limit_mb,
      includeSampleOutput: true,
      customRun: isCustom,
    });
  } catch (err) {
    const code = String(err?.code ?? '');
    log.warn('submission.run_failed', {
      user_id: user.id,
      problem_id: problem.id,
      language: body.language,
      mode: isCustom ? 'custom' : 'samples',
      code,
      message: err?.message,
    });
    if (code.endsWith('_budget_exhausted') || code === 'judge0_rate_limited') {
      throw tooMany('محرك التجربة مضغوط دلوقتي، جرّب تاني بعد ثواني');
    }
    throw unavailable('judge_unavailable', 'محرك التجربة مش متاح دلوقتي، جرّب تاني بعد شوية');
  }

  if (result.status === 'compilation_error') {
    return {
      mode: isCustom ? 'custom' : 'samples',
      verdict: 'CE',
      compile_output: String(result.compile_output ?? '').slice(0, 4000),
      passed: 0,
      total: tests.length,
      runtime_ms: 0,
      memory_kb: null,
      cases: [],
    };
  }

  const cases = tests.map((t, idx) => {
    const r = result.tests?.[idx] ?? { status: 'internal_error', time_ms: null, memory_kb: null };
    const normalizedStatus = isCustom && r.status === 'pass' ? 'ran' : r.status;
    return {
      ordinal: t.ordinal ?? idx + 1,
      status: normalizedStatus,
      time_ms: r.time_ms ?? null,
      memory_kb: r.memory_kb ?? null,
      input_preview: String(t.input ?? '').slice(0, PREVIEW_LIMIT),
      stdout_preview: String(r.stdout_preview ?? r.actual_preview ?? '').slice(0, PREVIEW_LIMIT),
      stderr_preview: String(r.stderr_preview ?? '').slice(0, PREVIEW_LIMIT),
      expected_preview: isCustom
        ? null
        : String(r.expected_preview ?? t.expected_output ?? '').slice(0, PREVIEW_LIMIT),
    };
  });

  const passed = isCustom
    ? cases.filter((c) => c.status === 'ran').length
    : cases.filter((c) => c.status === 'pass').length;
  const firstFail = isCustom
    ? cases.find((c) => c.status !== 'ran')
    : cases.find((c) => c.status !== 'pass');
  const verdict = firstFail
    ? statusToVerdict(firstFail.status, { isCustom })
    : isCustom
      ? 'RAN'
      : 'AC';

  const runtime_ms = cases.reduce((max, c) => Math.max(max, Number(c.time_ms ?? 0)), 0);
  const memValues = cases
    .map((c) => c.memory_kb)
    .filter((v) => typeof v === 'number' && Number.isFinite(v) && v > 0);
  const memory_kb = memValues.length > 0 ? Math.max(...memValues) : null;

  log.info('submission.ran', {
    user_id: user.id,
    problem_id: problem.id,
    language: body.language,
    mode: isCustom ? 'custom' : 'samples',
    verdict,
    passed,
    total: cases.length,
    runtime_ms,
  });

  return {
    mode: isCustom ? 'custom' : 'samples',
    verdict,
    compile_output: null,
    passed,
    total: cases.length,
    runtime_ms,
    memory_kb,
    cases,
  };
}
