/**
 * Judge0 CE — محرك تصحيح مستضاف مجاني، من غير أي سيرفر عندنا.
 *
 * ليه ده موجود؟ الـ judge service بتاعنا (Docker على VPS) هو الأساسي وقت
 * التحكيم: إحنا اللي بنتحكم في العزل. بس مش كل نشر عنده VPS، و Piston العام
 * بقى whitelist-only (كل /execute بيرجّع 401 من ٢/٢٠٢٦). Judge0 CE العام
 * (ce.judge0.com) بيدّي verdict حقيقي، وقت وذاكرة، من غير مفتاح ومن غير سيرفر.
 *
 * اللي لازم يكون واضح:
 *   • الخدمة عامة. أي كود طالب أو تست بيوصلها خرج من تحت سيطرتنا — عشان كده
 *     التستات المخفية مش بتعدي إلا بمفتاح JUDGE0_ALLOW_HIDDEN_TESTS الصريح
 *     (نفس قاعدة Piston في judge/policy.js).
 *   • سقف الاستخدام مش موثّق برقم ثابت، فمفيش أي اعتماد عليه: كل نداء محسوب
 *     في ميزانية (JUDGE0_MAX_CALLS/JUDGE0_WINDOW_MS)، ولما تخلص بنرجّع خطأ
 *     تصحيح واضح بدل ما نصحح على العمياني.
 *   • مقارنة المخرجات بتتعمل عندنا (verdict.js) مش عندهم، عشان نفس الحل
 *     ياخد نفس النتيجة على كل محرك.
 *
 * الشكل: كل تست = submission واحدة عندهم، بس النداء واحد. بنستخدم
 * /submissions/batch (حد أقصى 20 في الدفعة) عشان مشكلة بـ 11 تست تخلص في
 * POST واحد + GET واحد بدل 11 نداء.
 */
import { config } from '../config.js';
import { LANGUAGES, assertLanguage } from './languages.js';
import { outputsMatch, buildTestResultEntry } from './verdict.js';

/** أقصى عدد submissions في الدفعة الواحدة (max_submission_batch_size عندهم). */
const BATCH_LIMIT = 20;
const POLL_INTERVAL_MS = 400;
/** أول status نهائي في Judge0: 3 = Accepted، وكل اللي بعده نهائي كمان. */
const FIRST_TERMINAL_STATUS = 3;

const STATUS = {
  IN_QUEUE: 1,
  PROCESSING: 2,
  ACCEPTED: 3,
  WRONG_ANSWER: 4,
  TIME_LIMIT: 5,
  COMPILATION_ERROR: 6,
  // 7..12 = أخطاء تشغيل (SIGSEGV, SIGXFSZ, ...)
  INTERNAL_ERROR: 13,
  EXEC_FORMAT_ERROR: 14,
};

const languageCacheByUrl = new Map();
const LANGUAGE_TTL_MS = 30 * 60 * 1000;

/** مسح كاش اللغات — للاختبارات بس (الخدمة بتغيّر نسخها من غير إعلان). */
export function resetLanguageCache() {
  languageCacheByUrl.clear();
}

function judge0Error(message, code) {
  const err = new Error(message);
  err.code = code;
  return err;
}

function resolveTarget(target = {}) {
  const baseUrl = String(target.baseUrl ?? config.JUDGE0_URL).replace(/\/+$/, '');
  const apiKey = target.apiKey ?? config.JUDGE0_API_KEY;
  const backendName = target.backendName ?? 'judge0';
  return { baseUrl, apiKey, backendName };
}

function authHeaders(apiKey) {
  const headers = { 'content-type': 'application/json' };
  // بعض نسخ Judge0 بتطلب مفتاح. النسخة العامة على ce.judge0.com مش بتطلبه.
  if (apiKey) headers['X-Auth-Token'] = apiKey;
  return headers;
}

function versionTuple(name) {
  const m = String(name ?? '').match(/(\d+)\.(\d+)\.(\d+)/);
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : [0, 0, 0];
}

function newerVersion(a, b) {
  const x = versionTuple(a?.name);
  const y = versionTuple(b?.name);
  for (let i = 0; i < 3; i += 1) {
    if (x[i] !== y[i]) return x[i] - y[i];
  }
  return 0;
}

/**
 * اختيار نسخة اللغة من قايمة Judge0 — دالة نقية عشان تتختبر من غير شبكة.
 *
 * الأولوية: النسخة المثبتة في languages.js (pin) لو موجودة، وإلا أحدث نسخة
 * بتطابق النمط. التثبيت مقصود: خدمة عامة بتضيف نسخ جديدة من غير إعلان،
 * وإحنا عايزين نفس الحل ياخد نفس الحكم النهاردة وبعد شهر. لو النسخة المثبتة
 * اتشالت من عندهم، بنرجع لأحدث نسخة بدل ما نوقف التصحيح.
 */
export function chooseLanguageId(list, meta) {
  const rows = Array.isArray(list) ? list : [];
  const pattern = meta?.judge0?.namePattern;
  let matches = rows.filter((entry) => (pattern ? pattern.test(String(entry?.name ?? '')) : false));
  if (!matches.length && meta?.judge0?.fallbackPattern) {
    matches = rows.filter((entry) => meta.judge0.fallbackPattern.test(String(entry?.name ?? '')));
  }
  if (!matches.length) return null;

  const pin = meta?.judge0?.pin;
  if (pin) {
    const pinned = matches.find((entry) => String(entry?.name ?? '') === pin);
    if (pinned) return pinned.id;
  }

  const sorted = [...matches].sort(newerVersion);
  return sorted[sorted.length - 1].id;
}

/**
 * اختيار language_id من قايمة اللغات اللي النسخة المستضافة بتعلنها — مش من
 * رقم محفوظ في الكود، عشان النسخة اللي مش عندها Python 3.13 تفضل شغالة.
 */
export async function pickLanguageId(language, target = {}) {
  const meta = assertLanguage(language);
  const { baseUrl, apiKey } = resolveTarget(target);
  const now = Date.now();
  let cached = languageCacheByUrl.get(baseUrl);
  if (!cached || now - cached.at > LANGUAGE_TTL_MS) {
    let res;
    try {
      res = await fetch(`${baseUrl}/languages`, {
        headers: authHeaders(apiKey),
        signal: AbortSignal.timeout(Math.min(config.JUDGE0_TIMEOUT_MS, 15000)),
      });
    } catch (err) {
      throw judge0Error(`مش قادر أوصل Judge0: ${String(err?.message ?? err)}`, 'judge0_unreachable');
    }
    if (!res.ok) throw judge0Error(`judge0 languages ${res.status}`, `judge0_http_${res.status}`);
    const list = await res.json();
    if (!Array.isArray(list)) throw judge0Error('قايمة لغات Judge0 مش مفهومة', 'judge0_bad_response');
    cached = { list, at: now };
    languageCacheByUrl.set(baseUrl, cached);
  }

  const id = chooseLanguageId(cached.list, meta);
  if (id === null) {
    // اللغة مش متسطّبة على النسخة دي: خطأ تصحيح واضح، مش "جواب غلط".
    throw judge0Error(`Judge0 مش بيدعم ${language}`, 'judge0_language_unavailable');
  }
  return id;
}

function submissionFor(job, languageId, test) {
  return {
    source_code: job.code,
    language_id: languageId,
    stdin: test.input ?? '',
    // مش بنبعت expected_output: المقارنة عندنا في verdict.js، عشان نفس
    // التسامح مع المسافات على كل المحركات، والتست المخفي مايتسربش كامل.
    cpu_time_limit: Math.max(1, Number(job.time_limit_ms ?? 2000) / 1000),
    wall_time_limit: Math.max(5, (Number(job.time_limit_ms ?? 2000) / 1000) * 3),
    memory_limit: Math.max(16 * 1024, Number(job.memory_limit_mb ?? 256) * 1024),
    max_processes_and_or_threads: 120,
  };
}

async function createBatch(items, deadline, target = {}) {
  const { baseUrl, apiKey } = resolveTarget(target);
  const timeout = Math.max(1000, deadline - Date.now());
  let res;
  try {
    res = await fetch(`${baseUrl}/submissions/batch?base64_encoded=false`, {
      method: 'POST',
      headers: authHeaders(apiKey),
      body: JSON.stringify({ submissions: items }),
      signal: AbortSignal.timeout(Math.min(timeout, config.JUDGE0_TIMEOUT_MS)),
    });
  } catch (err) {
    throw judge0Error(`مش قادر أبعت لـ Judge0: ${String(err?.message ?? err)}`, 'judge0_unreachable');
  }
  if (res.status === 429) throw judge0Error('Judge0 رفض الطلبات (rate limit)', 'judge0_rate_limited');
  if (!res.ok) throw judge0Error(`judge0 batch create ${res.status}`, `judge0_http_${res.status}`);
  const data = await res.json();
  if (!Array.isArray(data) || data.length !== items.length || data.some((row) => !row?.token)) {
    throw judge0Error('رد Judge0 مش فيه tokens', 'judge0_bad_response');
  }
  return data.map((row) => row.token);
}

async function fetchBatch(tokens, deadline, { wait = true } = {}, target = {}) {
  const { baseUrl, apiKey } = resolveTarget(target);
  const query = new URLSearchParams({
    tokens: tokens.join(','),
    base64_encoded: 'false',
    fields: 'token,status,stdout,stderr,compile_output,time,memory,message',
  });
  if (wait) query.set('wait', 'true');
  const timeout = Math.max(1000, deadline - Date.now());
  let res;
  try {
    res = await fetch(`${baseUrl}/submissions/batch?${query}`, {
      headers: authHeaders(apiKey),
      signal: AbortSignal.timeout(Math.min(timeout, config.JUDGE0_TIMEOUT_MS)),
    });
  } catch (err) {
    throw judge0Error(`مش قادر أقرا نتيجة Judge0: ${String(err?.message ?? err)}`, 'judge0_unreachable');
  }
  if (res.status === 429) throw judge0Error('Judge0 رفض الطلبات (rate limit)', 'judge0_rate_limited');
  if (!res.ok) throw judge0Error(`judge0 batch get ${res.status}`, `judge0_http_${res.status}`);
  const data = await res.json();
  const rows = Array.isArray(data) ? data : data?.submissions;
  if (!Array.isArray(rows)) throw judge0Error('رد Judge0 مش مفهوم', 'judge0_bad_response');
  return rows;
}

function allTerminal(rows) {
  return rows.every((row) => Number(row?.status?.id) >= FIRST_TERMINAL_STATUS);
}

async function waitForBatch(tokens, deadline, target = {}) {
  let rows = await fetchBatch(tokens, deadline, { wait: true }, target);
  while (!allTerminal(rows)) {
    if (Date.now() >= deadline) {
      throw judge0Error('Judge0 ما خلصش في الوقت المسموح', 'judge0_timeout');
    }
    await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
    rows = await fetchBatch(tokens, deadline, { wait: false }, target);
  }
  return rows;
}

function statusOf(row) {
  const id = Number(row?.status?.id);
  if (id === STATUS.ACCEPTED || id === STATUS.WRONG_ANSWER) return 'ran';
  if (id === STATUS.TIME_LIMIT) return 'time_limit';
  if (id === STATUS.COMPILATION_ERROR) return 'compilation_error';
  if (id >= 7 && id <= 12) return 'runtime_error';
  return 'internal_error';
}

function timeMsOf(row) {
  const seconds = Number(row?.time);
  return Number.isFinite(seconds) ? Math.round(seconds * 1000) : null;
}

function memoryKbOf(row) {
  const kb = Number(row?.memory);
  return Number.isFinite(kb) && kb > 0 ? Math.round(kb) : null;
}

/**
 * تنفيذ الـ job على Judge0 CE. بيرجّع نفس شكل الـ piston/docker backend:
 * { backend, status: 'ok'|'compilation_error', tests[], compile_output? }
 */
export async function runOnJudge0(job, target = {}) {
  const resolved = resolveTarget(target);
  const languageId = await pickLanguageId(job.language, resolved);
  const tests = Array.isArray(job.tests) ? job.tests : [];
  const deadline = Date.now() + config.JUDGE0_TIMEOUT_MS;
  const results = [];

  for (let start = 0; start < tests.length; start += BATCH_LIMIT) {
    const slice = tests.slice(start, start + BATCH_LIMIT);
    const tokens = await createBatch(
      slice.map((test) => submissionFor(job, languageId, test)),
      deadline,
      resolved,
    );
    const rows = await waitForBatch(tokens, deadline, resolved);

    // خطأ كومبايل = نفس الكود فشل في كل التستات: بنرجّعه مرة واحدة.
    const compileFailure = rows.find((row) => Number(row?.status?.id) === STATUS.COMPILATION_ERROR);
    if (compileFailure) {
      return {
        backend: resolved.backendName,
        status: 'compilation_error',
        compile_output: String(compileFailure.compile_output ?? compileFailure.message ?? '').slice(0, 4000),
        tests: [],
      };
    }

    for (let i = 0; i < slice.length; i += 1) {
      const row = rows[i] ?? {};
      const test = slice[i];
      const kind = statusOf(row);
      let status = kind;
      if (kind === 'ran') {
        status = job.customRun
          ? 'pass'
          : outputsMatch(row.stdout, test.expected_output)
            ? 'pass'
            : 'wrong_answer';
      }

      results.push(
        buildTestResultEntry({
          index: start + i,
          status,
          stdout: row.stdout ?? '',
          stderr: row.stderr ?? '',
          timeMs: timeMsOf(row),
          memoryKb: memoryKbOf(row),
          test,
          job,
        }),
      );
    }
  }

  return { backend: resolved.backendName, status: 'ok', tests: results };
}

/** تشغيل احتياطي على نسخة Judge0 ثانية (extra-ce.judge0.com أو نسخة مخصصة). */
export async function runOnJudge0Extra(job) {
  return runOnJudge0(job, {
    baseUrl: config.JUDGE0_FALLBACK_URL,
    apiKey: config.JUDGE0_FALLBACK_API_KEY,
    backendName: 'judge0_extra',
  });
}
