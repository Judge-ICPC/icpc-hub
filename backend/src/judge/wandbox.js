/**
 * Wandbox (wandbox.org) — محرك تصحيح احتياطي مجاني بدون مفتاح.
 *
 * يدعم C++17 (gcc)، Python 3 (cpython)، وJava (openjdk) مع تمرير stdin.
 * مقفول افتراضيًا ولا يشتغل إلا عند تفعيل JUDGE_FALLBACK_TO_WANDBOX
 * (ولا يمرر التستات المخفية إلا بـ WANDBOX_ALLOW_HIDDEN_TESTS).
 */
import { config } from '../config.js';
import { assertLanguage } from './languages.js';
import { outputsMatch, buildTestResultEntry } from './verdict.js';

let listCache = null;
let listCacheAt = 0;
const LIST_TTL_MS = 30 * 60 * 1000;

export function resetWandboxCache() {
  listCache = null;
  listCacheAt = 0;
}

function wandboxError(message, code) {
  const err = new Error(message);
  err.code = code;
  return err;
}

/** Wandbox بيحفظ الملف باسم prog.java، فنزيل public من class Main لتفادي خطأ اسم الملف. */
export function normalizeJavaForWandbox(code) {
  return String(code ?? '').replace(/\bpublic\s+class\s+Main\b/g, 'class Main');
}

export async function pickWandboxCompiler(language) {
  const meta = assertLanguage(language);
  const spec = meta.wandbox;
  if (!spec) throw wandboxError(`Wandbox مش بيدعم ${language}`, 'wandbox_language_unavailable');

  const baseUrl = String(config.WANDBOX_URL).replace(/\/+$/, '');
  const now = Date.now();
  if (!listCache || now - listCacheAt > LIST_TTL_MS) {
    try {
      const res = await fetch(`${baseUrl}/api/list.json`, {
        signal: AbortSignal.timeout(Math.min(config.WANDBOX_TIMEOUT_MS, 8000)),
      });
      if (res.ok) {
        const list = await res.json();
        if (Array.isArray(list)) {
          listCache = list;
          listCacheAt = now;
        }
      }
    } catch {
      // لو قائمة النسخ فشلت مؤقتًا، بنكمّل بالنسخة الاحتياطية المثبتة.
    }
  }

  if (Array.isArray(listCache)) {
    const match = listCache.find(
      (entry) =>
        entry?.language === spec.language &&
        spec.namePattern?.test(String(entry?.name ?? '')) &&
        !String(entry?.name ?? '').includes('head'),
    );
    if (match?.name) return match.name;
  }
  return spec.fallbackCompiler;
}

async function compileOnce({ compiler, code, stdin, options, baseUrl, timeoutMs }) {
  let res;
  try {
    res = await fetch(`${baseUrl}/api/compile.json`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        compiler,
        code,
        stdin: stdin ?? '',
        ...(options ? { options } : {}),
      }),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (err) {
    throw wandboxError(`مش قادر أوصل Wandbox: ${String(err?.message ?? err)}`, 'wandbox_unreachable');
  }
  if (res.status === 429) throw wandboxError('Wandbox رفض الطلبات (rate limit)', 'wandbox_rate_limited');
  if (!res.ok) throw wandboxError(`wandbox compile ${res.status}`, `wandbox_http_${res.status}`);

  const data = await res.json();
  if (!data || typeof data !== 'object') {
    throw wandboxError('رد Wandbox مش مفهوم', 'wandbox_bad_response');
  }
  return data;
}

export async function runOnWandbox(job) {
  const meta = assertLanguage(job.language);
  const spec = meta.wandbox;
  const compiler = await pickWandboxCompiler(job.language);
  const baseUrl = String(config.WANDBOX_URL).replace(/\/+$/, '');
  const code = job.language === 'java' ? normalizeJavaForWandbox(job.code) : String(job.code ?? '');
  const jobTests = Array.isArray(job.tests) ? job.tests : [];
  const results = [];

  for (const [index, test] of jobTests.entries()) {
    const started = Date.now();
    const data = await compileOnce({
      compiler,
      code,
      stdin: test.input ?? '',
      options: spec.options,
      baseUrl,
      timeoutMs: config.WANDBOX_TIMEOUT_MS,
    });

    const isCompileFailure =
      Boolean(data.compiler_error) &&
      !data.program_output &&
      !data.program_error &&
      String(data.status ?? '') !== '0';

    if (isCompileFailure) {
      return {
        backend: 'wandbox',
        status: 'compilation_error',
        compile_output: String(data.compiler_error).slice(0, 4000),
        tests: [],
      };
    }

    const stdout = String(data.program_output ?? '');
    const stderr = String(data.program_error ?? '');
    const signal = String(data.signal ?? '');
    const exitStatus = String(data.status ?? '0');
    const timeMs = Date.now() - started;

    let status = 'pass';
    if (/kill|xcpu/i.test(signal)) status = 'time_limit';
    else if (signal || exitStatus !== '0') status = 'runtime_error';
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

  return { backend: 'wandbox', status: 'ok', tests: results };
}
