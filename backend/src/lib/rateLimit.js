/**
 * حدود الاستخدام (Rate limiting) — البند 4 في دليل الأمان.
 *
 *   • التسليم: 10 طلبات في الدقيقة لكل مستخدم (من config).
 *   • الدخول: 5 محاولات فاشلة لكل (إيميل + IP) وبعدها قفل مؤقت.
 *   • الإيميل لوحده: تأخير متزايد بعد عدد من الفشل، من غير قفل كامل.
 *   • حد عام لكل IP على كل الـ API.
 *   • التجديد (refresh): لكل IP، عشان مايتضربش بلا حد.
 *
 * القيود دي بتتخزن في قاعدة البيانات لما RATE_LIMIT_STORE=db (الافتراضي):
 * جدول rate_limit_hits + دوال rate_limit_hit/peek/clear، وقفل الدخول في
 * login_attempts/login_lockouts. كده العدّاد واحد لكل النسخ على Vercel،
 * ومهاجم مش بياخد حد جديد من كل نسخة. لو الداتابيز وقعت، بيرجع للذاكرة
 * (الحد بيخف، والموقع بيفضل شغال). الاختبارات بتشتغل في الذاكرة دايمًا.
 */
// الاستيراد بالاسم مش الافتراضي: الافتراضي اتشال في express-rate-limit 8
// (والتسمية موجودة من 7)، فالاسم بيخلّي الترقية تنفع من غير تحذيرات.
import { rateLimit } from 'express-rate-limit';
import { config } from '../config.js';
import { tooMany } from './errors.js';
import { log, securityEvent } from './logger.js';
import { clientIp, rateLimitIp } from './sanitize.js';
import * as durable from './durableStore.js';

function handlerFactory(name) {
  return (req, res, next, options) => {
    log.warn('ratelimit.blocked', {
      request_id: req.id,
      limiter: name,
      user_id: req.user?.id,
      ip: clientIp(req),
      path: req.path,
    });
    securityEvent('ratelimit.exceeded', { limiter: name, user_id: req.user?.id, ip: clientIp(req) });
    next(tooMany('عدد الطلبات كتير، استنى شوية وجرّب تاني', { retry_after_ms: options.windowMs }));
  };
}

/**
 * مخزن express-rate-limit على قاعدة البيانات.
 * العقد: init(options) + increment(key) → {totalHits, resetTime}.
 * لو الداتابيز وقعت، بيرجع لعدّاد في ذاكرة العملية **مش** لعدّاد 1.
 *
 * ليه؟ قبل كده كان بيرجّع `{totalHits: 1}` كل مرة، وده معناه إن الحد
 * بيتلغي بالكامل وقت أي عطل في الداتابيز (كل طلب بيبقى «الأول»). العميل
 * ماكانش بياخد 429 خالص. دلوقتي العدّاد بيفضل شغال محليًا (أضعف من المشترك
 * لأن كل نسخة بتحسب لوحدها، لكنه مش مفتوح)، ومحاولات الدخول ليها كمان
 * fallback في الذاكرة في DbLoginThrottle.
 */
export class DbStore {
  constructor(bucket) {
    this.bucket = bucket;
    this.windowMs = 60_000;
    this.localKeys = false;
    // عدّاد احتياطي في الذاكرة، بيتستخدم بس لما الـRPC يفشل.
    this.local = new Map();
  }

  init(options) {
    this.windowMs = options?.windowMs ?? this.windowMs;
  }

  async increment(key) {
    const result = await durable.hit(this.bucket, key, this.windowMs);
    if (result) return { totalHits: result.hits, resetTime: result.resetAt };
    return this.incrementLocal(key);
  }

  /** عدّاد نافذة ثابتة في الذاكرة — نفس حساب النافذة اللي في الدالة على الداتابيز. */
  incrementLocal(key) {
    const windowMs = this.windowMs || 60_000;
    const start = Math.floor(Date.now() / windowMs) * windowMs;
    const entry = this.local.get(key);
    const hits = entry && entry.start === start ? entry.hits + 1 : 1;
    this.local.set(key, { start, hits });
    // تنظيف دوري: المفاتيح اللي نافذتها خلصت مالهاش لازمة.
    if (this.local.size > 5000) {
      for (const [k, v] of this.local) if (v.start !== start) this.local.delete(k);
    }
    return { totalHits: hits, resetTime: new Date(start + windowMs) };
  }

  async decrement() {}

  async resetKey(key) {
    this.local.delete(key);
    await durable.clear(this.bucket, key);
  }
}

const storeFor = (bucket) => (durable.durableLimitsEnabled() ? new DbStore(bucket) : undefined);

const shared = {
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  // في الاختبارات بنطفي العدّاد عشان الاختبارات متتصادمش مع بعضها
  skip: () => config.NODE_ENV === 'test',
};

/** حد التسليم: لكل مستخدم مسجّل (والـ IP لو مش مسجّل). */
export const submissionLimiter = rateLimit({
  ...shared,
  windowMs: config.SUBMISSION_RATE_WINDOW_MS,
  limit: config.SUBMISSION_RATE_LIMIT,
  store: storeFor('submissions'),
  keyGenerator: (req) => (req.user ? `u:${req.user.id}` : `ip:${rateLimitIp(req)}`),
  handler: handlerFactory('submissions'),
});

/** حد الدخول على مستوى الـ IP — طبقة أولى ضد التخمين الموزّع. */
// إعادة تصحيح تسليم معلّق: حد أعلى من التسليم نفسه لأنها بتتكرر والطالب
// مستني، وأقل من إنها تبقى وسيلة ضغط على الـ judge.
export const recheckLimiter = rateLimit({
  ...shared,
  windowMs: 60000,
  limit: 20,
  store: storeFor('recheck'),
  keyGenerator: (req) => (req.user ? `u:${req.user.id}` : `ip:${rateLimitIp(req)}`),
  handler: handlerFactory('recheck'),
});

/** المدرب الذكي: طلب مكلف خارجيًا، فله حصة مستقلة لكل مستخدم. */
export const coachLimiter = rateLimit({
  ...shared,
  windowMs: 15 * 60 * 1000,
  limit: 15,
  store: storeFor('coach'),
  keyGenerator: (req) => (req.user ? `u:${req.user.id}` : `ip:${rateLimitIp(req)}`),
  handler: handlerFactory('coach'),
});

/** مصادر المذاكرة: بحث وفحص روابط خارجي لكل IP. */
export const resourcesLimiter = rateLimit({
  ...shared,
  windowMs: 15 * 60 * 1000,
  limit: 20,
  store: storeFor('resources'),
  keyGenerator: (req) => `ip:${rateLimitIp(req)}`,
  handler: handlerFactory('resources'),
});

/** Codeforces proxy: كل الطلبات عامة ومحددة بالـ IP، والعداد مشترك بين النسخ. */
export const cfLimiter = rateLimit({
  ...shared,
  windowMs: 15 * 60 * 1000,
  limit: 30,
  store: storeFor('cf-proxy'),
  keyGenerator: (req) => `ip:${rateLimitIp(req)}`,
  handler: handlerFactory('cf-proxy'),
});

/** Codeforces auth-studio: مفاتيح موقّعة، لازم دخول وحد لكل مستخدم. */
export const cfAuthStudioLimiter = rateLimit({
  ...shared,
  windowMs: 15 * 60 * 1000,
  limit: 10,
  store: storeFor('cf-auth-studio'),
  keyGenerator: (req) => (req.user ? `u:${req.user.id}` : `ip:${rateLimitIp(req)}`),
  handler: handlerFactory('cf-auth-studio'),
});

export const loginIpLimiter = rateLimit({
  ...shared,
  windowMs: config.LOGIN_WINDOW_MS,
  limit: config.LOGIN_MAX_ATTEMPTS * 4,
  store: storeFor('login-ip'),
  keyGenerator: (req) => `login:${rateLimitIp(req)}`,
  handler: handlerFactory('login-ip'),
});

/**
 * مفتاح الحد على البريد نفسه: `lower(trim(email))`.
 *
 * ليه؟ حد الـ IP بيمسك مهاجم من عنوان واحد. اللي بيوزّع المحاولات على IPs
 * (proxies/botnet) كان بياخد حصة جديدة من كل IP، وحد الـ IP ماكانش بيشوفه.
 * المفتاح هنا هو الحساب المستهدف نفسه، فهو ثابت مهما بدّل الـ IP.
 *
 * التطبيع إلزامي: A@X و a@x و " a@x " نفس الحساب في القاعدة
 * (users_email_key على lower(email))، فلازم يبقوا نفس الخانة هنا كمان،
 * وإلا المهاجم بيلف على أشكال كتابة الإيميل وياخد حصة جديدة كل مرة.
 *
 * لو الطلب من غير إيميل (أو مش نص)، بنرجع لمفتاح الـ IP بدل مفتاح فاضي —
 * مفتاح فاضي معناه كل الطلبات المشوهة تتشارك خانة واحدة وتقفل بعضها.
 */
export function emailKey(req, prefix) {
  const raw = req?.body?.email;
  const email = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  if (!email || !email.includes('@')) return `${prefix}:ip:${rateLimitIp(req)}`;
  return `${prefix}:email:${email}`;
}

/**
 * مصنع حد مرتبط بالبريد (express-rate-limit). الاختبارات بتبني نسخة منه
 * بـ skip مفتوح عشان تتحقق من الربط الفعلي؛ النسخ اللي تحت بتستخدم skip
 * المشترك (مقفول في NODE_ENV=test) زي باقي الحدود.
 */
export function emailLimiter({
  bucket,
  name,
  windowMs,
  limit,
  prefix,
  skip,
}) {
  return rateLimit({
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    skip: skip ?? shared.skip,
    windowMs,
    limit,
    store: storeFor(bucket),
    keyGenerator: (req) => emailKey(req, prefix),
    handler: handlerFactory(name),
  });
}

/**
 * عدّاد محاولات الدخول الفاشلة على مستوى الحساب نفسه (F-02).
 *
 * ليه مش express-rate-limit زي الباقي؟ لأن العدّاد ده لازم يعدّ **الفشل بس**
 * على المخزنين بنفس السلوك. express-rate-limit بينفّذ skipSuccessfulRequests
 * عن طريق store.decrement، و DbStore.decrement (المخزن الإنتاجي) مش منفّذ:
 * فلو اعتمدنا عليه، كل دخول ناجح في الإنتاج كان هيفضل محسوب على الحساب،
 * وصاحب الحساب يتقفل من كتر استخدامه الصح. العدّاد هنا بيتزوّد في مكان
 * واحد صريح (بعد فشل التحقق) فمفيش اعتماد على decrement خالص.
 *
 * الحد على الحساب مش على الـ IP: مهما بدّل المهاجم عنوانه، الحساب المستهدف
 * له سقف واحد. من غير كده، مهاجم بـ IPs متغيّرة بياخد حصة جديدة كل محاولة.
 */
export class LoginAccountLimiter {
  constructor({
    limit = config.LOGIN_EMAIL_RATE_LIMIT,
    windowMs = config.LOGIN_EMAIL_RATE_WINDOW_MS,
    now = () => Date.now(),
    // مخزن العدّادات الدائم. قابل للحقن عشان الاختبار يتحقق من مسار الإنتاج
    // (durable=true) من غير قاعدة بيانات حقيقية — ده المسار اللي بيشتغل
    // فعليًا على Vercel (RATE_LIMIT_STORE=db).
    store = durable,
    durableEnabled = undefined,
  } = {}) {
    this.limit = limit;
    this.windowMs = windowMs;
    this.now = now;
    this.entries = new Map();
    this.store = store;
    this.durable = durableEnabled ?? durable.durableLimitsEnabled();
  }

  key(email) {
    return `account:${String(email ?? '').trim().toLowerCase()}`;
  }

  /** {limited, retryAfterMs} — من غير ما يزوّد العدّاد. */
  async check(email) {
    const key = this.key(email);
    if (this.durable) {
      const hits = await this.store.peek('login-account', key, this.windowMs);
      if (hits !== null) return { limited: hits >= this.limit, retryAfterMs: this.windowMs, hits };
    }
    const t = this.now();
    const attempts = (this.entries.get(key) ?? []).filter((ts) => t - ts < this.windowMs);
    this.entries.set(key, attempts);
    return { limited: attempts.length >= this.limit, retryAfterMs: this.windowMs, hits: attempts.length };
  }

  /** يتنادى بعد محاولة فاشلة بس. بيرجّع الحالة بعد الزيادة. */
  async fail(email) {
    const key = this.key(email);
    if (this.durable) {
      const result = await this.store.hit('login-account', key, this.windowMs);
      if (result) {
        return { limited: result.hits >= this.limit, retryAfterMs: this.windowMs, hits: result.hits };
      }
    }
    const t = this.now();
    const attempts = (this.entries.get(key) ?? []).filter((ts) => t - ts < this.windowMs);
    attempts.push(t);
    this.entries.set(key, attempts);
    return { limited: attempts.length >= this.limit, retryAfterMs: this.windowMs, hits: attempts.length };
  }

  /** الدخول الناجح بيصفّر العدّاد. */
  async reset(email) {
    const key = this.key(email);
    this.entries.delete(key);
    if (this.durable) await this.store.clear('login-account', key);
  }

  sweep() {
    const t = this.now();
    for (const [k, attempts] of this.entries) {
      if (attempts.every((ts) => t - ts > this.windowMs)) this.entries.delete(k);
    }
  }
}

export const loginAccountLimiter = new LoginAccountLimiter();

/**
 * حد على البريد في /api/auth/forgot-password. كل ردود المسار 202، فمفيش
 * «نجاح» يتخطى — كل طلب بيتحسب. الحد هنا ضد إغراق بريد الضحية برسائل
 * استعادة (وتكلفة الإرسال) لاكتشاف الحسابات أو إزعاجها.
 */
export const forgotEmailLimiter = emailLimiter({
  bucket: 'forgot-email',
  name: 'forgot-email',
  windowMs: config.FORGOT_EMAIL_RATE_WINDOW_MS,
  limit: config.FORGOT_EMAIL_RATE_LIMIT,
  prefix: 'forgot',
});

/** حد التسجيل — لكل IP. من غير حد، أي حد يعمل حسابات بالجملة. */
export const registerLimiter = rateLimit({
  ...shared,
  windowMs: config.REGISTER_RATE_WINDOW_MS,
  limit: config.REGISTER_RATE_LIMIT,
  store: storeFor('register'),
  keyGenerator: (req) => `register:${rateLimitIp(req)}`,
  handler: handlerFactory('register'),
});

/** حد التجديد (/api/auth/refresh) — لكل IP. الطلب ده من غير توكن، فمن غيره أي حد يقدر يضربه بلا سقف. */
export const refreshLimiter = rateLimit({
  ...shared,
  windowMs: config.REFRESH_RATE_WINDOW_MS,
  limit: config.REFRESH_RATE_LIMIT,
  store: storeFor('refresh'),
  keyGenerator: (req) => `refresh:${rateLimitIp(req)}`,
  handler: handlerFactory('refresh'),
});

/** حد المراجعات: 20 مراجعة في الساعة لكل مستخدم — ضد سبام الكتابة على حلول الزملاء. */
export const reviewLimiter = rateLimit({
  ...shared,
  windowMs: 60 * 60 * 1000,
  limit: 20,
  store: storeFor('reviews'),
  keyGenerator: (req) => (req.user ? `u:${req.user.id}` : `ip:${rateLimitIp(req)}`),
  handler: handlerFactory('reviews'),
});

/**
 * حد عمليات الفرق (إنشاء فريق / انضمام / خروج): 15 في الساعة لكل مستخدم.
 * من غير حد، حد يقدر يلف على فرق ويحاول ينضم/يخرج بلا سقف، وكل محاولة
 * بتكتب في قاعدة البيانات.
 */
export const teamActionLimiter = rateLimit({
  ...shared,
  windowMs: 60 * 60 * 1000,
  limit: 15,
  store: storeFor('team-actions'),
  keyGenerator: (req) => (req.user ? `u:${req.user.id}` : `ip:${rateLimitIp(req)}`),
  handler: handlerFactory('team-actions'),
});

/**
 * حد عمليات التحدي المباشر (إنشاء/انضمام/إلغاء/انسحاب): 30 في الساعة لكل
 * مستخدم. من غير حد، حد يقدر يفتح تحديات بالمئات ويغرق قايمة التحديات
 * المفتوحة ويكتب صفوف بلا سقف.
 */
export const duelLimiter = rateLimit({
  ...shared,
  windowMs: 60 * 60 * 1000,
  limit: 30,
  store: storeFor('duels'),
  keyGenerator: (req) => (req.user ? `u:${req.user.id}` : `ip:${rateLimitIp(req)}`),
  handler: handlerFactory('duels'),
});

/**
 * حد عام لكل الـ API — ضد الغرق (DoS) البسيط.
 * بيتركّب قبل optionalAuth في app.js، فـ req.user لسه مش متحدد هنا:
 * المفتاح IP بس. (لو الترتيب اتغيّر، لازم المفتاح يتحدّث معاه.)
 */
export const globalLimiter = rateLimit({
  ...shared,
  windowMs: config.GLOBAL_RATE_WINDOW_MS,
  limit: config.GLOBAL_RATE_LIMIT,
  store: storeFor('global'),
  keyGenerator: (req) => `ip:${rateLimitIp(req)}`,
  handler: handlerFactory('global'),
});

/**
 * قفل الحساب بعد محاولات دخول فاشلة.
 * المفتاح = إيميل + IP، عشان محاولات المهاجم ما تقفلش حساب الضحية الحقيقي
 * (قفل بالإيميل بس = حرمان خدمة سهل جدًا لأي حد يعرف إيميلك).
 */
export class LoginThrottle {
  constructor({
    maxAttempts = config.LOGIN_MAX_ATTEMPTS,
    windowMs = config.LOGIN_WINDOW_MS,
    lockoutMs = config.LOGIN_LOCKOUT_MS,
    now = () => Date.now(),
  } = {}) {
    this.maxAttempts = maxAttempts;
    this.windowMs = windowMs;
    this.lockoutMs = lockoutMs;
    this.now = now;
    this.entries = new Map();
  }

  key(email, ip) {
    return `${String(email).toLowerCase()}|${ip}`;
  }

  /** {locked: boolean, retryAfterMs: number} */
  check(email, ip) {
    const entry = this.entries.get(this.key(email, ip));
    if (!entry) return { locked: false, retryAfterMs: 0 };
    if (entry.lockedUntil && entry.lockedUntil > this.now()) {
      return { locked: true, retryAfterMs: entry.lockedUntil - this.now() };
    }
    return { locked: false, retryAfterMs: 0 };
  }

  fail(email, ip) {
    const k = this.key(email, ip);
    const t = this.now();
    const entry = this.entries.get(k) ?? { attempts: [], lockedUntil: 0 };
    entry.attempts = entry.attempts.filter((ts) => t - ts < this.windowMs);
    entry.attempts.push(t);
    if (entry.attempts.length >= this.maxAttempts) {
      entry.lockedUntil = t + this.lockoutMs;
      entry.attempts = [];
    }
    this.entries.set(k, entry);
    return this.check(email, ip);
  }

  reset(email, ip) {
    this.entries.delete(this.key(email, ip));
  }

  /** تنظيف دوري عشان الـ Map ما تكبرش من غير حدود. */
  sweep() {
    const t = this.now();
    for (const [k, e] of this.entries) {
      const stale = e.attempts.every((ts) => t - ts > this.windowMs);
      if (stale && (!e.lockedUntil || e.lockedUntil < t)) this.entries.delete(k);
    }
  }
}

/**
 * عدّاد تاني على الإيميل لوحده، مستقل عن الـ IP.
 *
 * ليه؟ قفل (إيميل + IP) بيمسك المهاجم اللي بيضرب من IP واحد. اللي بيوزّع
 * المحاولات على IPs (proxies/botnet) كان بياخد 5 محاولات من كل IP ومايتقفلش
 * أبدًا. العدّاد ده بيمشي على الإيميل نفسه:
 *   • بعد softLimit فشل: تأخير تدريجي (250ms ثم بيتضاعف لحد maxDelayMs).
 *
 * مفيش قفل كامل على الإيميل هنا: القفل الكامل بيخلّي أي حد يعرف إيميل الضحية
 * يقفل حسابها ويمنعها تدخل حتى بالباسورد الصح. بدله التأخير بيبطّأ التخمين
 * من غير ما يرفض الدخول للمستخدم الحقيقي.
 */
export class EmailThrottle {
  constructor({
    softLimit = config.LOGIN_EMAIL_SOFT_LIMIT,
    windowMs = config.LOGIN_WINDOW_MS,
    maxDelayMs = config.LOGIN_EMAIL_MAX_DELAY_MS,
    baseDelayMs = 250,
    now = () => Date.now(),
  } = {}) {
    this.softLimit = softLimit;
    this.windowMs = windowMs;
    this.maxDelayMs = maxDelayMs;
    this.baseDelayMs = baseDelayMs;
    this.now = now;
    this.entries = new Map();
  }

  key(email) {
    return String(email || '').trim().toLowerCase();
  }

  /** {delayMs} — delayMs بيتنفّذ قبل محاولة الدخول. */
  check(email) {
    const entry = this.entries.get(this.key(email));
    if (!entry) return { delayMs: 0 };
    const t = this.now();
    const attempts = entry.attempts.filter((ts) => t - ts < this.windowMs);
    if (attempts.length < this.softLimit) return { delayMs: 0 };
    const over = attempts.length - this.softLimit;
    const delayMs = Math.min(this.maxDelayMs, this.baseDelayMs * 2 ** over);
    return { delayMs };
  }

  fail(email) {
    const k = this.key(email);
    const t = this.now();
    const entry = this.entries.get(k) ?? { attempts: [] };
    entry.attempts = entry.attempts.filter((ts) => t - ts < this.windowMs);
    entry.attempts.push(t);
    this.entries.set(k, entry);
    return this.check(email);
  }

  reset(email) {
    this.entries.delete(this.key(email));
  }

  sweep() {
    const t = this.now();
    for (const [k, e] of this.entries) {
      if (e.attempts.every((ts) => t - ts > this.windowMs)) this.entries.delete(k);
    }
  }
}

/**
 * نسخة قاعدة البيانات من قفل الدخول: نفس القواعد بالظبط، بس العدّاد في
 * الداتابيز عشان كل النسخ تشوفه. أي فشل في الداتابيز بيرجع للنسخة اللي في
 * الذاكرة بدل ما يمنع الدخول.
 */
export class DbLoginThrottle {
  constructor(options = {}) {
    this.settings = {
      windowMs: options.windowMs ?? config.LOGIN_WINDOW_MS,
      maxAttempts: options.maxAttempts ?? config.LOGIN_MAX_ATTEMPTS,
      lockoutMs: options.lockoutMs ?? config.LOGIN_LOCKOUT_MS,
    };
    this.fallback = new LoginThrottle(options);
  }

  async check(email, ip) {
    const result = await durable.loginCheck(durable.throttleKey(email, ip));
    return result ?? this.fallback.check(email, ip);
  }

  async fail(email, ip) {
    const result = await durable.loginAttempt(durable.throttleKey(email, ip), this.settings);
    if (result) return result;
    return this.fallback.fail(email, ip);
  }

  async reset(email, ip) {
    await durable.loginReset(durable.throttleKey(email, ip));
    this.fallback.reset(email, ip);
  }

  sweep() {
    this.fallback.sweep();
  }
}

/** نفس فكرة التأخير التدريجي على الإيميل، بعدّاد في الداتابيز. */
export class DbEmailThrottle {
  constructor(options = {}) {
    this.settings = {
      softLimit: options.softLimit ?? config.LOGIN_EMAIL_SOFT_LIMIT,
      windowMs: options.windowMs ?? config.LOGIN_WINDOW_MS,
      maxDelayMs: options.maxDelayMs ?? config.LOGIN_EMAIL_MAX_DELAY_MS,
      baseDelayMs: options.baseDelayMs ?? 250,
    };
    this.fallback = new EmailThrottle(options);
  }

  async check(email) {
    const hits = await durable.peek('login-email', durable.throttleKey(email, ''), this.settings.windowMs);
    if (hits === null) return this.fallback.check(email);
    return { delayMs: durable.emailDelayFromHits(hits, this.settings) };
  }

  async fail(email) {
    const result = await durable.hit('login-email', durable.throttleKey(email, ''), this.settings.windowMs);
    if (!result) return this.fallback.fail(email);
    return { delayMs: durable.emailDelayFromHits(result.hits, this.settings) };
  }

  async reset(email) {
    await durable.clear('login-email', durable.throttleKey(email, ''));
    this.fallback.reset(email);
  }

  sweep() {
    this.fallback.sweep();
  }
}

const useDurableThrottles = durable.durableLimitsEnabled();

export const loginThrottle = useDurableThrottles ? new DbLoginThrottle() : new LoginThrottle();
export const loginEmailThrottle = useDurableThrottles ? new DbEmailThrottle() : new EmailThrottle();
// كل 10 دقايق نشيل المدخلات القديمة
const sweepTimer = setInterval(() => {
  loginThrottle.sweep();
  loginEmailThrottle.sweep();
  loginAccountLimiter.sweep();
}, 10 * 60 * 1000);
sweepTimer.unref?.();

/** حد النقاش: 20 منشور في 10 دقايق لكل مستخدم — كفاية للأسئلة، ومانع للسبام. */
export const postLimiter = rateLimit({
  ...shared,
  windowMs: 10 * 60 * 1000,
  limit: 20,
  store: storeFor('posts'),
  keyGenerator: (req) => (req.user ? `post:${req.user.id}` : `post-ip:${rateLimitIp(req)}`),
  handler: handlerFactory('community-posts'),
});
