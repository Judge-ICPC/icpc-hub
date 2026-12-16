/**
 * الموزّع: أي محرك تصحيح نستخدم؟
 *
 *   docker  → الـ judge service على الـ VPS (الأساسي، الإعدادات الأمنية الكاملة)
 *   piston  → خدمة عامة (emkc.org) — مقفولة افتراضيًا، وبتتفتح بإعداد صريح بس
 *
 * الترتيب بيتحدد من JUDGE_BACKEND، ومن JUDGE_FALLBACK_TO_PISTON. القاعدة
 * الأمنية: طول ما الـ fallback مقفول، مفيش أي كود طالب أو تست بيتبعت لخدمة
 * برّه — فشل الـ judge service بيبقى judge_error واضح (شوف judge/policy.js).
 *
 * ولما يتفتح: كل استخدام بيتسجل (judge.piston_enabled عند التحميل،
 * judge.fallback_used لكل مرة) ومحدود بميزانية عدد نداءات في نافذة وقت.
 */
import { config } from '../config.js';
import { log } from '../lib/logger.js';
import { runOnJudgeService, judgeServiceHealthy } from './judgeService.js';
import { runOnPiston } from './piston.js';
import { runOnJudge0, runOnJudge0Extra } from './judge0.js';
import { runOnGodbolt } from './godbolt.js';
import { runOnWandbox } from './wandbox.js';
import { planBackends, createCallBudget, pistonAllowed, judge0Allowed, publicJudgeAllowed } from './policy.js';
import { createDurableJudge0Budget } from '../lib/judge0Budget.js';

let healthCache = { at: 0, ok: false };
const HEALTH_TTL_MS = 30 * 1000;

const pistonBudget = createCallBudget({
  maxCalls: config.PISTON_MAX_CALLS,
  windowMs: config.PISTON_WINDOW_MS,
});

// كل تسليم = دفعة واحدة عند Judge0 مهما كان عدد تستاته (الدفعة بتاخد 20 تست).
const judge0Budget = createDurableJudge0Budget({
  maxCalls: config.JUDGE0_MAX_CALLS,
  windowMs: config.JUDGE0_WINDOW_MS,
});

const judge0ExtraBudget = createCallBudget({
  maxCalls: config.JUDGE0_MAX_CALLS,
  windowMs: config.JUDGE0_WINDOW_MS,
});

const godboltBudget = createCallBudget({
  maxCalls: config.GODBOLT_MAX_CALLS,
  windowMs: config.GODBOLT_WINDOW_MS,
});

const wandboxBudget = createCallBudget({
  maxCalls: config.WANDBOX_MAX_CALLS,
  windowMs: config.WANDBOX_WINDOW_MS,
});

/** Piston مفعّل صريح من الإعدادات؟ (مش افتراضي في أي وضع) */
export const pistonEnabled = config.JUDGE_BACKEND === 'piston' || config.JUDGE_FALLBACK_TO_PISTON;

/** Judge0 مفعّل صريح؟ (JUDGE_BACKEND=judge0 = الشكل اللي بيشتغل من غير سيرفر) */
export const judge0Enabled =
  config.JUDGE_BACKEND === 'judge0' || config.JUDGE_FALLBACK_TO_JUDGE0;

export const judge0ExtraEnabled = config.JUDGE_FALLBACK_TO_JUDGE0_EXTRA;
export const godboltEnabled = config.JUDGE_FALLBACK_TO_GODBOLT;
export const wandboxEnabled = config.JUDGE_FALLBACK_TO_WANDBOX;

const BACKEND_FLAGS = [
  ['judge0_extra', judge0ExtraEnabled, { url: config.JUDGE0_FALLBACK_URL }],
  ['godbolt', godboltEnabled, { url: config.GODBOLT_URL }],
  ['wandbox', wandboxEnabled, { url: config.WANDBOX_URL }],
];
for (const [name, on, meta] of BACKEND_FLAGS) {
  if (on) log.warn(`judge.${name}_enabled`, meta);
}

if (judge0Enabled) {
  log.warn('judge.judge0_enabled', {
    judge_backend: config.JUDGE_BACKEND,
    judge0_url: config.JUDGE0_URL,
    hidden_tests_allowed: config.JUDGE0_ALLOW_HIDDEN_TESTS,
    budget_calls: config.JUDGE0_MAX_CALLS,
    budget_window_ms: config.JUDGE0_WINDOW_MS,
  });
}

if (pistonEnabled) {
  // بيتسجل مرة عند التحميل: أي حد يقرا اللوج يعرف إن كود الطالب ممكن يطلع لخدمة
  // عامة، وإيه حدودها.
  log.warn('judge.piston_enabled', {
    judge_backend: config.JUDGE_BACKEND,
    hidden_tests_allowed: config.PISTON_ALLOW_HIDDEN_TESTS,
    budget_calls: config.PISTON_MAX_CALLS,
    budget_window_ms: config.PISTON_WINDOW_MS,
  });
}

/** حالة ميزانية Piston — بتتعرّض في /healthz للأدمن. */
export function pistonBudgetStatus() {
  return {
    enabled: pistonEnabled,
    budget_calls: pistonBudget.limit,
    budget_window_ms: pistonBudget.windowMs,
    budget_left: pistonBudget.remaining(),
  };
}

/** حالة ميزانية Judge0 — نفس الشكل. */
export async function judge0BudgetStatus() {
  return {
    enabled: judge0Enabled,
    url: config.JUDGE0_URL,
    hidden_tests_allowed: config.JUDGE0_ALLOW_HIDDEN_TESTS,
    budget_calls: judge0Budget.limit,
    budget_window_ms: judge0Budget.windowMs,
    budget_left: await judge0Budget.remaining(),
  };
}

/** حالة المحركات المجانية الاحتياطية (Extra CE / Godbolt / Wandbox) لـ /healthz. */
export function fallbackJudgesStatus() {
  return {
    judge0_extra: {
      enabled: judge0ExtraEnabled,
      url: config.JUDGE0_FALLBACK_URL,
      hidden_tests_allowed: config.JUDGE0_ALLOW_HIDDEN_TESTS,
      budget_left: judge0ExtraBudget.remaining(),
    },
    godbolt: {
      enabled: godboltEnabled,
      url: config.GODBOLT_URL,
      hidden_tests_allowed: config.GODBOLT_ALLOW_HIDDEN_TESTS,
      budget_left: godboltBudget.remaining(),
    },
    wandbox: {
      enabled: wandboxEnabled,
      url: config.WANDBOX_URL,
      hidden_tests_allowed: config.WANDBOX_ALLOW_HIDDEN_TESTS,
      budget_left: wandboxBudget.remaining(),
    },
  };
}

export async function judgeBackendStatus() {
  const now = Date.now();
  if (now - healthCache.at < HEALTH_TTL_MS) return healthCache;
  const ok = await judgeServiceHealthy();
  healthCache = { at: now, ok };
  return healthCache;
}

export function hasHiddenTests(job) {
  const tests = Array.isArray(job?.tests) ? job.tests : [];
  return tests.some((t) => t.is_sample !== true);
}

/**
 * Piston مسموح؟ شرطين:
 *   1) الـ admin فعّله (JUDGE_BACKEND=piston أو JUDGE_FALLBACK_TO_PISTON=1)،
 *   2) ومفيش تستات مخفية في الـ job — أو الـ admin فتح
 *      PISTON_ALLOW_HIDDEN_TESTS صريح.
 * السبب: Piston خدمة عامة (emkc.org)؛ أي حاجة بتوصلها مش تحت سيطرتنا،
 * والتستات المخفية هي أسئلة المسابقة نفسها.
 */
export function pistonAllowedFor(job) {
  return pistonAllowed({
    enabled: pistonEnabled,
    hasHiddenTests: hasHiddenTests(job),
    allowHiddenTests: config.PISTON_ALLOW_HIDDEN_TESTS,
  });
}

/**
 * Judge0 مسموح؟ نفس شرطين Piston: الأدمن فعّله، ومفيش تستات مخفية إلا
 * بمفتاح JUDGE0_ALLOW_HIDDEN_TESTS. ce.judge0.com خدمة عامة — أي تست بيوصلها
 * خرج من تحت سيطرتنا، والتستات المخفية هي أسئلة المسابقة نفسها.
 */
export function judge0AllowedFor(job) {
  return judge0Allowed({
    enabled: judge0Enabled,
    hasHiddenTests: hasHiddenTests(job),
    allowHiddenTests: config.JUDGE0_ALLOW_HIDDEN_TESTS,
  });
}

export function judge0ExtraAllowedFor(job) {
  return publicJudgeAllowed({
    enabled: judge0ExtraEnabled,
    hasHiddenTests: hasHiddenTests(job),
    allowHiddenTests: config.JUDGE0_ALLOW_HIDDEN_TESTS,
  });
}

export function godboltAllowedFor(job) {
  return publicJudgeAllowed({
    enabled: godboltEnabled,
    hasHiddenTests: hasHiddenTests(job),
    allowHiddenTests: config.GODBOLT_ALLOW_HIDDEN_TESTS,
  });
}

export function wandboxAllowedFor(job) {
  return publicJudgeAllowed({
    enabled: wandboxEnabled,
    hasHiddenTests: hasHiddenTests(job),
    allowHiddenTests: config.WANDBOX_ALLOW_HIDDEN_TESTS,
  });
}

/**
 * تنفيذ قايمة المحركات بالترتيب. الميزانية والتسجيل هنا، والمحركات نفسها
 * بتتمرر كـ deps عشان تتختبر من غير شبكة.
 */
export async function executePlan(usable, job, deps = {}) {
  const {
    budget = pistonBudget,
    judge0Budget: j0Budget = judge0Budget,
    judge0ExtraBudget: j0ExtraBudget = judge0ExtraBudget,
    godboltBudget: gbBudget = godboltBudget,
    wandboxBudget: wbBudget = wandboxBudget,
    runDocker = runOnJudgeService,
    runPiston = runOnPiston,
    runJudge0 = runOnJudge0,
    runJudge0Extra = runOnJudge0Extra,
    runGodbolt = runOnGodbolt,
    runWandbox = runOnWandbox,
    onFallback = (info) => log.warn('judge.fallback_used', info),
    onBudgetExhausted = (info) => log.warn('judge.public_budget_exhausted', info),
  } = deps;

  const budgets = {
    piston: budget,
    judge0: j0Budget,
    judge0_extra: j0ExtraBudget,
    godbolt: gbBudget,
    wandbox: wbBudget,
  };
  const runners = {
    docker: runDocker,
    piston: runPiston,
    judge0: runJudge0,
    judge0_extra: runJudge0Extra,
    godbolt: runGodbolt,
    wandbox: runWandbox,
  };

  let lastError;
  for (const backend of usable) {
    const callBudget = budgets[backend] ?? null;
    if (callBudget && !(await callBudget.tryConsume())) {
      // الميزانية خلصت: مش بنبعت حاجة برّه، وبنكمّل على المحرك التالي لو موجود.
      onBudgetExhausted({
        backend,
        budget_calls: callBudget.limit,
        budget_window_ms: callBudget.windowMs,
      });
      lastError ??= Object.assign(new Error(`ميزانية ${backend} خلصت`), {
        code: `${backend}_budget_exhausted`,
      });
      continue;
    }

    try {
      const runner = runners[backend] ?? runJudge0;
      const result = await runner(job);
      if (backend !== usable[0]) {
        onFallback({
          backend,
          first_choice: usable[0],
          tests: job.tests?.length ?? 0,
          piston_budget_left: await budget.remaining(),
          judge0_budget_left: await j0Budget.remaining(),
        });
      }
      return result;
    } catch (err) {
      lastError = err;
      log.error('judge.backend_failed', { backend, error: String(err?.message ?? err) });
      healthCache = { at: 0, ok: false }; // المرة الجاية نعيد الفحص
    }
  }
  throw lastError ?? new Error('مفيش محرك تصحيح متاح');
}

export async function judgeSubmission(job) {
  if (config.JUDGE_BACKEND === 'none') {
    // السيرفر ده متظبط من غير محرك تصحيح (نشر أولي مثلًا). مش عطل: رسالة
    // واضحة للطالب بدل internal_error.
    const off = new Error('التصحيح مش متفعل على السيرفر ده لسه');
    off.code = 'judge_disabled';
    throw off;
  }
  const health = config.JUDGE_BACKEND === 'auto' ? await judgeBackendStatus() : { ok: false };
  const order = planBackends({
    backend: config.JUDGE_BACKEND,
    fallbackEnabled: config.JUDGE_FALLBACK_TO_PISTON,
    judge0Fallback: config.JUDGE_FALLBACK_TO_JUDGE0,
    judge0ExtraFallback: config.JUDGE_FALLBACK_TO_JUDGE0_EXTRA,
    godboltFallback: config.JUDGE_FALLBACK_TO_GODBOLT,
    wandboxFallback: config.JUDGE_FALLBACK_TO_WANDBOX,
    dockerHealthy: health.ok,
  });

  const allowChecks = {
    piston: pistonAllowedFor,
    judge0: judge0AllowedFor,
    judge0_extra: judge0ExtraAllowedFor,
    godbolt: godboltAllowedFor,
    wandbox: wandboxAllowedFor,
  };

  // التستات المخفية مش بتعدي لأي خدمة عامة مهما كانت الإعدادات (إلا بالمفتاح الصريح لكل محرك).
  const usable = order.filter((backend) => (allowChecks[backend] ? allowChecks[backend](job) : true));
  if (!usable.length) {
    const blocked = new Error(
      order.length
        ? 'التستات المخفية مقفولة على المحركات العامة — التصحيح محتاج محرك خاص أو مفتاح صريح'
        : 'مفيش محرك تصحيح متاح: الـ judge service مش شغال ومفيش محرك عام مفعّل',
    );
    blocked.code = order.length ? 'public_judge_blocked' : 'judge_unavailable';
    log.error('judge.no_backend', {
      reason: blocked.code,
      tests: job.tests?.length ?? 0,
      judge_backend: config.JUDGE_BACKEND,
    });
    throw blocked;
  }

  return executePlan(usable, job);
}
