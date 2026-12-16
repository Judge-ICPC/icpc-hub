/**
 * Compiler Explorer (godbolt.org) — محرك تصحيح احتياطي مجاني بدون مفتاح.
 *
 * يدعم C++17 (g141)، Python 3 (python312)، وJava 17+ (java2100) مع تمرير stdin
 * كاملًا لكل اختبار. مقفول افتراضيًا ولا يشتغل إلا عند تفعيل
 * JUDGE_FALLBACK_TO_GODBOLT (ولا يمرر التستات المخفية إلا بـ GODBOLT_ALLOW_HIDDEN_TESTS).
 */
import { config } from '../config.js';
import { assertLanguage } from './languages.js';
import { outputsMatch, buildTestResultEntry } from './verdict.js';

const ANSI_RE = /\x1b\[[0-9;]*[A-Za-z]/g;

function godboltError(message, code) {
  const err = new Error(message);
  err.code = code;
  return err;
}

function joinLines(entries) {
  if (!Array.isArray(entries)) return '';
  return entries
    .map((entry) => (typeof entry?.text === 'string' ? entry.text : String(entry ?? '')))
    .join('\n')
    .replace(ANSI_RE, '');
}

/** Godbolt يجمّع Java داخل ملف واحد غير مسمى باسم Main.java، فنزيل public قبل class Main. */
export function normalizeJavaForSingleFile(code) {
  return String(code ?? '').replace(/\bpublic\s+class\s+Main\b/g, 'class Main');
}

async function runSingleTest({ compiler, userArguments, source, stdin, baseUrl, timeoutMs }) {
  let res;
  try {
    res = await fetch(`${baseUrl}/api/compiler/${encodeURIComponent(compiler)}/compile`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        source,
        options: {
          userArguments: userArguments || '',
          compilerOptions: { executorRequest: true },
          executeParameters: { stdin: stdin ?? '', args: [] },
          filters: { execute: true },
        },
      }),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (err) {
    throw godboltError(`مش قادر أوصل Godbolt: ${String(err?.message ?? err)}`, 'godbolt_unreachable');
  }
  if (res.status === 429) throw godboltError('Godbolt رفض الطلبات (rate limit)', 'godbolt_rate_limited');
  if (!res.ok) throw godboltError(`godbolt execute ${res.status}`, `godbolt_http_${res.status}`);

  const data = await res.json();
  if (!data || typeof data !== 'object') {
    throw godboltError('رد Godbolt مش مفهوم', 'godbolt_bad_response');
  }
  return data;
}

export async function runOnGodbolt(job) {
  const meta = assertLanguage(job.language);
  const spec = meta.godbolt;
  if (!spec?.compiler) {
    throw godboltError(`Godbolt مش بيدعم ${job.language}`, 'godbolt_language_unavailable');
  }

  const baseUrl = String(config.GODBOLT_URL).replace(/\/+$/, '');
  const source = job.language === 'java' ? normalizeJavaForSingleFile(job.code) : String(job.code ?? '');
  const jobTests = Array.isArray(job.tests) ? job.tests : [];
  const results = [];

  for (const [index, test] of jobTests.entries()) {
    const started = Date.now();
    const data = await runSingleTest({
      compiler: spec.compiler,
      userArguments: spec.userArguments,
      source,
      stdin: test.input ?? '',
      baseUrl,
      timeoutMs: config.GODBOLT_TIMEOUT_MS,
    });

    const buildFailed = data.buildResult && Number(data.buildResult.code) !== 0;
    const isJavaOrPySyntaxFailure =
      !data.didExecute &&
      !data.timedOut &&
      (job.language === 'java' || job.language === 'cpp') &&
      Number(data.code) !== 0;

    if (buildFailed || isJavaOrPySyntaxFailure) {
      const errLines = data.buildResult?.stderr?.length ? data.buildResult.stderr : data.stderr;
      const errText = joinLines(errLines) || joinLines(data.buildResult?.stdout);
      return {
        backend: 'godbolt',
        status: 'compilation_error',
        compile_output: errText.slice(0, 4000),
        tests: [],
      };
    }

    const stdout = joinLines(data.stdout);
    const stderr = joinLines(data.stderr);
    const timeMs = Number.isFinite(Number(data.execTime)) ? Math.round(Number(data.execTime)) : Date.now() - started;

    let status = 'pass';
    if (data.timedOut || data.buildResult?.timedOut) status = 'time_limit';
    else if (Number(data.code) !== 0) status = 'runtime_error';
    else if (!job.customRun && !outputsMatch(stdout, test.expected_output)) status = 'wrong_answer';

    results.push(
      buildTestResultEntry({
        index,
        status,
        stdout,
        stderr,
        timeMs,
        memoryKb: null,
        test,
        job,
      }),
    );

    if (status !== 'pass' && !job.includeSampleOutput) break;
  }

  return { backend: 'godbolt', status: 'ok', tests: results };
}
