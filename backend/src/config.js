/**
 * إعدادات السيرفر — كل حاجة من متغيرات البيئة، ومفيش أي قيمة سرية في الكود.
 * لو أي متغير ناقص أو غلط، السيرفر بيرفض يبدأ (fail fast) بدل ما يشتغل نصّ شغل.
 */
import 'dotenv/config';
import { z } from 'zod';

const bool = (def) =>
  z
    .string()
    .optional()
    .transform((v) => (v === undefined || v === '' ? def : ['1', 'true', 'yes', 'on'].includes(v.toLowerCase())));

const csv = (def) =>
  z
    .string()
    .default(def)
    .transform((v) => v.split(',').map((s) => s.trim()).filter(Boolean));

/**
 * trust proxy بتاع Express — بيحدد مين الـ proxy الموثوق اللي كلامه عن IP
 * العميل بيتقبل. false = مفيش proxy (req.ip = عنوان الـ peer).
 * رقم = عدد الهوبات، أو قايمة CIDR/أسماء.
 *
 * ⚠️ الأمان هنا مش شكلي. رقم هوبات أكبر من الحقيقة معناه إن العميل يقدر
 * يكتب X-Forwarded-For بنفسه وكل حدود المعدل وقفل الدخول يتلغوا (تقرير
 * الاختراق F-02). عشان كده:
 *   • الافتراضي false دايمًا — مفيش أي ثقة ضمنية.
 *   • القايمة CIDR (مثال: 10.0.0.0/8,127.0.0.1) هي الشكل المفضّل، لأنها
 *     بتربط الثقة بعنوان الـ peer نفسه مش بعدد الهيدرز.
 *   • الرقم مسموح لحد 8 هوبات بس (أي رقم أكبر غالبًا غلط في الإعداد).
 * ولو TRUST_PROXY مفعّل، لازم الـ proxy اللي قدامنا يمسح أي هيدر
 * X-Forwarded-* جاي من العميل ويكتب هو قيمته (تفاصيل في .env.example)،
 * ولازم الـ Node listener مايكونش مكشوف للإنترنت مباشرة.
 */
const trustProxy = z
  .string()
  .optional()
  .transform((v) => {
    const raw = String(v ?? '').trim();
    if (!raw || ['0', 'false', 'no', 'off'].includes(raw.toLowerCase())) return false;
    // الرقم = عدد الهوبات الموثوقة. صفر اتغطى فوق. أي رقم فوق 8 أو سالب
    // إعداد غلط بيفتح تزوير الهيدر، فبنرفضه هنا بدل ما نعدّيه.
    if (/^-?\d+$/.test(raw)) {
      const hops = Number(raw);
      if (!Number.isInteger(hops) || hops < 1 || hops > 8) {
        throw new Error('TRUST_PROXY كرقم لازم يكون بين 1 و 8 هوبات، أو قايمة CIDR للـ proxy الموثوق');
      }
      return hops;
    }
    const list = raw.split(',').map((s) => s.trim()).filter(Boolean);
    return list.length ? list : false;
  });

/** هل أي مزوّد OAuth متظبط بالكامل (client id + secret)؟ */
function anyOAuthProviderEnabled(cfg) {
  return Boolean(
    (cfg.GOOGLE_CLIENT_ID && cfg.GOOGLE_CLIENT_SECRET) ||
      (cfg.GITHUB_CLIENT_ID && cfg.GITHUB_CLIENT_SECRET),
  );
}

/**
 * قواعد OAUTH_CALLBACK_BASE_URL: في الإنتاج، لو أي مزوّد OAuth مفعّل، لازم
 * تكون أصل ثابت https من غير مسار/كويري/هاش. بدونها راوت الـ OAuth بيرجع
 * لـ Host هيدر بتاع الطلب — وهيدر ده أي عميل بيتحكم فيه (F-03).
 */
function oauthCallbackBaseIssue(cfg) {
  if (cfg.NODE_ENV !== 'production' || !anyOAuthProviderEnabled(cfg)) return null;
  const raw = String(cfg.OAUTH_CALLBACK_BASE_URL ?? '').trim();
  if (!raw) {
    return 'OAUTH_CALLBACK_BASE_URL مطلوب في الإنتاج لما أي مزوّد OAuth مفعّل (https، مثال: https://api.example.com). ممنوع الارجاع لهوست الطلب.';
  }
  let parsed;
  try {
    parsed = new URL(raw);
  } catch {
    return 'OAUTH_CALLBACK_BASE_URL لازم يكون رابط صحيح';
  }
  if (parsed.protocol !== 'https:') {
    return 'OAUTH_CALLBACK_BASE_URL لازم يكون https في الإنتاج';
  }
  if (parsed.username || parsed.password || parsed.search || parsed.hash || (parsed.pathname && parsed.pathname !== '/')) {
    return 'OAUTH_CALLBACK_BASE_URL لازم يكون أصل بس (origin) من غير مسار أو كويري أو بيانات دخول';
  }
  return null;
}

const HOSTNAME = /^[a-zA-Z0-9.:[\]-]{1,255}$/;

const schema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().min(1).max(65535).default(8787),
    // عنوان الاستماع. فاضي = كل الواجهات (سلوك express القديم). في الإنتاج
    // ورا proxy محلي، حط 127.0.0.1 عشان الـ Node listener مايتوصّلش له مباشرة
    // ويتخطّى الـ proxy (وده اللي بيخلي تزوير X-Forwarded-For ممكن).
    HOST: z
      .string()
      .optional()
      .transform((v) => String(v ?? '').trim())
      .refine((v) => v === '' || HOSTNAME.test(v), 'HOST لازم يكون عنوان صالح زي 127.0.0.1'),
    TRUST_PROXY: trustProxy,

    DATABASE_URL: z.string().min(10, 'DATABASE_URL لازم يكون رابط Postgres صحيح'),
    // مهلة أي استعلام على الداتابيز. بدونها الطلب بيفضل معلّق لما الداتابيز
    // بطيت، والمستخدم بيشوف الموقع واقع بدل خطأ سريع (عطل ١٧ ديسمبر).
    DB_TIMEOUT_MS: z.coerce.number().int().min(500).max(60000).default(8000),
    // مهلة فحص الصحة على الداتابيز — أقصر عشان /healthz يرد بسرعة دايمًا.
    HEALTH_DB_TIMEOUT_MS: z.coerce.number().int().min(200).max(10000).default(2500),
    JWT_SECRET: z.string().min(32, 'JWT_SECRET لازم 32 حرف على الأقل'),

    ALLOWED_ORIGINS: csv('http://localhost:5199'),

    // عنوان الموقع العام اللي لينكات استعادة كلمة المرور وتأكيد الإيميل بترجع له.
    PUBLIC_SITE_URL: z.string().url().default('https://icpc-hub.vercel.app'),

    JUDGE_BACKEND: z.enum(['auto', 'docker', 'piston', 'judge0', 'none']).default('auto'),
    JUDGE_SERVICE_URL: z.string().url().default('http://127.0.0.1:2358'),
    JUDGE_SERVICE_TOKEN: z.string().min(16, 'توكن الـ judge service لازم 16 حرف على الأقل').optional().or(z.literal('')),
    JUDGE_TIMEOUT_MS: z.coerce.number().int().min(1000).max(300000).default(60000),
    // الافتراضي false: أي فشل في الـ judge = judge_error واضح، ومفيش إرسال
    // تستات لأي خدمة برّه. حتى لو اتفتح، التستات المخفية مش بتعدي (شوف
    // judge/index.js → pistonAllowedFor).
    JUDGE_FALLBACK_TO_PISTON: bool(false),
    // مفتاح هروب صريح للأدمن بس: لو اتحط، التستات المخفية تروح Piston كمان.
    // معناه إن أسئلة المسابقة بتطلع لخدمة عامة — مش بيتفعّل إلا بقرار واعي.
    PISTON_ALLOW_HIDDEN_TESTS: bool(false),
    PISTON_URL: z.string().url().default('https://emkc.org/api/v2/piston'),
    PISTON_TIMEOUT_MS: z.coerce.number().int().min(1000).max(120000).default(20000),
    // ميزانية استخدام Piston لما يتفتح: أقصى عدد نداءات في النافذة. بعدها
    // النداء مايتعملش (التسليم بيرجع judge_error) — عشان عطل في الـ VPS ما
    // يحوّلش كل التسليمات لخدمة عامة.
    PISTON_MAX_CALLS: z.coerce.number().int().min(1).max(10000).default(30),
    PISTON_WINDOW_MS: z.coerce.number().int().min(1000).max(24 * 60 * 60 * 1000).default(60 * 60 * 1000),

    // ---- Judge0 CE (مستضاف مجاني، من غير سيرفر) --------------------------
    // الأساسي لما مفيش VPS: ce.judge0.com بيرجّع verdict حقيقي ووقت وذاكرة.
    // نفس قواعد Piston: مفيش استخدام إلا بتفعيل صريح، والتستات المخفية مقفولة
    // إلا بمفتاح JUDGE0_ALLOW_HIDDEN_TESTS.
    JUDGE_FALLBACK_TO_JUDGE0: bool(false),
    JUDGE0_URL: z.string().url().default('https://ce.judge0.com'),
    // مفتاح اختياري: نسخ Judge0 اللي بتطلب X-Auth-Token (RapidAPI أو نسخة
    // مستضافة بنفسها). ce.judge0.com العام مش بيطلبه.
    JUDGE0_API_KEY: z.string().optional().or(z.literal('')),
    // SerpApi (بحث جوجل لمصادر المذاكرة). اختياري: من غيره الميزة بتختفي بهدوء.
    SERPAPI_KEY: z.string().min(10).optional().or(z.literal('')),
    // Browserless: التحقق من لينكات مصادر المذاكرة بمتصفح حقيقي. اختياري:
    // من غيره التحقق بيتخطى والكارت بيفضل شغال زي ما هو.
    BROWSERLESS_TOKEN: z.string().min(10).optional().or(z.literal('')),
    BROWSERLESS_URL: z.string().url().optional().or(z.literal('')),
    // سقف زمني لنداء واحد (الدفعة كلها بتستنى جوه النداء الواحد).
    JUDGE0_TIMEOUT_MS: z.coerce.number().int().min(1000).max(120000).default(45000),
    // مفتاح هروب صريح: يبعت التستات المخفية لخدمة عامة. معناه إن أسئلة
    // المسابقة بتطلع لجهة مش تحت سيطرتنا — مش بيتفعّل إلا بقرار واعي.
    JUDGE0_ALLOW_HIDDEN_TESTS: bool(false),
    // ميزانية: أقصى عدد دفعات في النافذة. كل تسليم = دفعة واحدة مهما كان
    // عدد تستاته (الدفعة الواحدة بتاخد 20 تست).
    JUDGE0_MAX_CALLS: z.coerce.number().int().min(1).max(100000).default(600),
    JUDGE0_WINDOW_MS: z.coerce.number().int().min(1000).max(24 * 60 * 60 * 1000).default(60 * 60 * 1000),
    // ---- محركات تصحيح مجانية احتياطية (مقفولة افتراضيًا) -----------------
    JUDGE_FALLBACK_TO_JUDGE0_EXTRA: bool(false),
    JUDGE0_FALLBACK_URL: z.string().url().default('https://extra-ce.judge0.com'),
    JUDGE0_FALLBACK_API_KEY: z.string().optional().or(z.literal('')),
    JUDGE_FALLBACK_TO_GODBOLT: bool(false),
    GODBOLT_URL: z.string().url().default('https://godbolt.org'),
    GODBOLT_TIMEOUT_MS: z.coerce.number().int().min(1000).max(120000).default(15000),
    GODBOLT_ALLOW_HIDDEN_TESTS: bool(false),
    GODBOLT_MAX_CALLS: z.coerce.number().int().min(1).max(10000).default(120),
    GODBOLT_WINDOW_MS: z.coerce.number().int().min(1000).max(24 * 60 * 60 * 1000).default(60 * 60 * 1000),
    JUDGE_FALLBACK_TO_WANDBOX: bool(false),
    WANDBOX_URL: z.string().url().default('https://wandbox.org'),
    WANDBOX_TIMEOUT_MS: z.coerce.number().int().min(1000).max(120000).default(20000),
    WANDBOX_ALLOW_HIDDEN_TESTS: bool(false),
    WANDBOX_MAX_CALLS: z.coerce.number().int().min(1).max(10000).default(120),
    WANDBOX_WINDOW_MS: z.coerce.number().int().min(1000).max(24 * 60 * 60 * 1000).default(60 * 60 * 1000),
    // توكن قراءة تفاصيل /healthz (حالة الـ docker والطابور). الزائر بياخد {ok}.
    JUDGE_STATUS_TOKEN: z.string().min(16).optional().or(z.literal('')),

    // serverless (Vercel): ميزانية التصحيح جوه الطلب نفسه. أي تسليم عدّى
    // الميزانية بيفضل pending وبتاخده دالة الكنس. على سيرفر طويل العمر
    // القيمة دي مش مستعملة (الطابور شغال في الخلفية).
    JUDGE_INLINE_BUDGET_MS: z.coerce.number().int().min(1000).max(60000).default(20000),
    // توكن مسار الكنس /api/internal/judge/sweep. على Vercel بيبقى نفس قيمة
    // CRON_SECRET، لأن Vercel بيبعت Authorization: Bearer <CRON_SECRET>.
    JUDGE_SWEEP_TOKEN: z.string().min(16).optional().or(z.literal('')),

    SUBMISSION_RATE_LIMIT: z.coerce.number().int().min(1).max(120).default(10),
    SUBMISSION_RATE_WINDOW_MS: z.coerce.number().int().min(1000).default(60000),
    GLOBAL_RATE_LIMIT: z.coerce.number().int().min(1).default(120),
    GLOBAL_RATE_WINDOW_MS: z.coerce.number().int().min(1000).default(60000),
    LOGIN_MAX_ATTEMPTS: z.coerce.number().int().min(1).max(50).default(5),
    LOGIN_WINDOW_MS: z.coerce.number().int().min(1000).default(15 * 60 * 1000),
    // مدة القفل بعد LOGIN_MAX_ATTEMPTS فشل على نفس (إيميل + IP). 3 دقايق:
    // 15 دقيقة كانت بتقفل متسابق بره حسابه طول جولة لو حد على نفس شبكة
    // القاعة ضرب 5 باسوردات غلط. الحماية من التخمين بتيجي من التأخير
    // التدريجي على الإيميل (LOGIN_EMAIL_*) مش من طول القفل.
    LOGIN_LOCKOUT_MS: z.coerce.number().int().min(1000).default(3 * 60 * 1000),
    // أقصى تأخير قبل التحقق من الباسورد لما (إيميل+IP) يبقوا مقفولين.
    // القفل مش بيرفض الباسورد الصح: بيبطّأه بس بالمقدار ده كحد أقصى.
    LOGIN_LOCKED_VERIFY_DELAY_MS: z.coerce.number().int().min(0).max(10000).default(2000),
    // عدّاد على الإيميل لوحده (مهاجم بيوزّع المحاولات على IPs): تأخير تدريجي
    // بعد LOGIN_EMAIL_SOFT_LIMIT فشل، التأخير بيزيد لحد LOGIN_EMAIL_MAX_DELAY_MS (من غير قفل).
    LOGIN_EMAIL_SOFT_LIMIT: z.coerce.number().int().min(1).max(100).default(5),
    LOGIN_EMAIL_MAX_DELAY_MS: z.coerce.number().int().min(0).max(30000).default(5000),
    // حد تاني على البريد نفسه (بغض النظر عن الـ IP). الـ IP limit بيمسك
    // مهاجم من عنوان واحد، والتأخير التدريجي ببطّأ التوزيع على IPs — الحد
    // ده بيقفل السقف الإجمالي لمحاولات الحساب الواحد. الناجح مايتحسبش
    // (skipSuccessfulRequests) عشان صاحب الحساب مايتقفلش من كتر استخدامه.
    LOGIN_EMAIL_RATE_LIMIT: z.coerce.number().int().min(1).max(1000).default(20),
    LOGIN_EMAIL_RATE_WINDOW_MS: z.coerce.number().int().min(1000).default(15 * 60 * 1000),
    FORGOT_EMAIL_RATE_LIMIT: z.coerce.number().int().min(1).max(1000).default(5),
    FORGOT_EMAIL_RATE_WINDOW_MS: z.coerce.number().int().min(1000).default(15 * 60 * 1000),
    // فين بيتخزن عدّاد حدود الاستخدام: db = جدول في قاعدة البيانات (الافتراضي
    // عشان يبقى عدّاد واحد على كل النسخ)، memory = ذاكرة العملية (للتطوير).
    RATE_LIMIT_STORE: z.enum(['db', 'memory']).default('db'),
    // فين بتتخزن التحديات المباشرة: db = جدول duels (الافتراضي)، memory =
    // ذاكرة العملية. لو الجدول مش موجود بننزل للذاكرة تلقائيًا مع تحذير في
    // اللوج، فالميزة ما بتكسرش على بيئة لسه ما اشتغّلتش عليها الـ migration.
    DUEL_STORE: z.enum(['db', 'memory']).default('db'),
    REGISTER_RATE_LIMIT: z.coerce.number().int().min(1).max(100).default(5),
    REGISTER_RATE_WINDOW_MS: z.coerce.number().int().min(1000).default(60 * 60 * 1000),
    REFRESH_RATE_LIMIT: z.coerce.number().int().min(1).max(1000).default(120),
    REFRESH_RATE_WINDOW_MS: z.coerce.number().int().min(1000).default(15 * 60 * 1000),
    MAX_CODE_BYTES: z.coerce.number().int().min(1024).max(1024 * 1024).default(65536),

    SIMILARITY_ENABLED: bool(true),
    SIMILARITY_THRESHOLD: z.coerce.number().min(0).max(100).default(85),
    SIMILARITY_MIN_TEXT_SCORE: z.coerce.number().min(0).max(100).default(55),

    // مراجعة الكود بعد القبول — مقفولة افتراضيًا، والتحليل بيشتغل محليًا
    // على السيرفر (مفيش أي API مدفوع ولا مفتاح).
    AI_REVIEW_ENABLED: bool(false),

    // ---- المدرب الذكي بعد التسليم ----------------------------------------
    // rules = قواعد حتمية دايمًا شغالة. gemini/groq لو فيه مفتاح، وأي فشل
    // بيرجع للقواعد بهدوء. مفيش أي بيانات تستات بتتبعت للموديل.
    COACH_PROVIDER: z.enum(['rules', 'gemini', 'groq']).default('rules'),
    COACH_MODEL: z.string().optional().or(z.literal('')),
    GEMINI_API_KEY: z.string().min(8).optional().or(z.literal('')),
    GROQ_API_KEY: z.string().min(8).optional().or(z.literal('')),

    ALERT_WEBHOOK_URL: z.string().url().optional().or(z.literal('')),

    // ---- إيميلات المسابقات المجدولة ---------------------------------------
    // من غير EMAIL_PROVIDER + مفتاحه، الإرسال بيبقى في وضع جاف (dry run):
    // الرسالة بتتسجل ومبتتبعتش لحد. عشان التجربة تبقى على حساب معتز بس.
    EMAIL_PROVIDER: z.enum(['none', 'resend']).default('none'),
    RESEND_API_KEY: z.string().min(10).optional().or(z.literal('')),
    EMAIL_FROM: z.string().min(5).optional().or(z.literal('')),
    CONTEST_REMINDER_MINUTES: z.coerce.number().int().min(1).max(1440).default(30),
    // توكن مستقل لنداء الـcron بتاع المسابقات (مش نفس توكن الـsweep،
    // عشان تدوير واحد منهم ما يكسرش التاني).
    CONTEST_CRON_TOKEN: z.string().min(16).optional().or(z.literal('')),
    // المستلم الوحيد المسموح في وضع التجربة (إيميل معتز).
    CONTEST_TEST_RECIPIENT: z.string().email().optional().or(z.literal('')),

    // ---- Datadog (مونيتورنج الـAPI) ---------------------------------------
    // اختياري بالكامل: من غير DD_API_KEY الـreporter مقفول ومفيش أي نداء خارجي.
    // المتغيرات دي كانت مستخدمة في metricsMiddleware من غير ما تتعرّف هنا،
    // والـschema بيرمي أي مفتاح مش معرّف — يعني المونيتورنج كان مقفول في
    // الإنتاج مهما اتحط المفتاح في env، من غير أي رسالة.
    DD_API_KEY: z.string().min(10).optional().or(z.literal('')),
    DD_SITE: z
      .string()
      .regex(/^[a-z0-9.-]{3,80}$/i, 'DD_SITE لازم يكون دومين زي datadoghq.com')
      .optional()
      .or(z.literal('')),
    DD_SAMPLE_RATE: z.coerce.number().min(0).max(1).default(0.1),

    // ---- Memgraph (جراف المعرفة) ------------------------------------------
    // اختياري بالكامل: من غير MEMGRAPH_URI الجراف بيتبني من Postgres زي ما هو.
    MEMGRAPH_URI: z.string().min(6).optional().or(z.literal('')),
    MEMGRAPH_USER: z.string().optional().or(z.literal('')),
    MEMGRAPH_PASSWORD: z.string().optional().or(z.literal('')),
    MEMGRAPH_ORG_NAME: z.string().optional().or(z.literal('')),
    MEMGRAPH_ENTERPRISE_LICENSE: z.string().optional().or(z.literal('')),

    // ---- OAuth 2.0 (Google / GitHub) --------------------------------------
    GOOGLE_CLIENT_ID: z.string().min(10).optional().or(z.literal('')),
    GOOGLE_CLIENT_SECRET: z.string().min(10).optional().or(z.literal('')),
    GITHUB_CLIENT_ID: z.string().min(10).optional().or(z.literal('')),
    GITHUB_CLIENT_SECRET: z.string().min(10).optional().or(z.literal('')),
    OAUTH_CALLBACK_BASE_URL: z.string().url().optional().or(z.literal('')),
  })
  .superRefine((cfg, ctx) => {
    if (cfg.ALLOWED_ORIGINS.includes('*')) {
      ctx.addIssue({ code: 'custom', message: 'CORS بـ * ممنوع. حدد الدومين بالاسم.' });
    }
    if (cfg.NODE_ENV === 'production' && cfg.ALLOWED_ORIGINS.some((o) => o.includes('localhost'))) {
      ctx.addIssue({
        code: 'custom',
        message: 'في الإنتاج لازم ALLOWED_ORIGINS تكون دومين حقيقي، مش localhost',
      });
    }
    if (cfg.JUDGE_BACKEND === 'docker' && !cfg.JUDGE_SERVICE_TOKEN) {
      ctx.addIssue({ code: 'custom', message: 'JUDGE_BACKEND=docker محتاج JUDGE_SERVICE_TOKEN' });
    }
    // رقم الهوبات بيتحقق منه في trustProxy transform فوق (1..8 أو CIDR).
    // ⚠️ TRUST_PROXY=false في الإنتاج = كل الطلبات بترجع 400 https_required:
    // بوابة HTTPS في app.js بتعتمد على req.secure، و req.secure مش بيتحسب
    // من الهيدر إلا لو فيه trust proxy موثوق. السيرفر هنا مش بيعمل TLS بنفسه
    // (app.listen عادي)، فمن غير TRUST_PROXY مفيش أي طريقة الطلب يبقى «آمن»
    // — يعني مش إعداد أضعف، ده انقطاع كامل. كان ده صامت (400 لكل طلب)،
    // فبنرفضه عند الإقلاع بدل ما نكتشفه من اللوج بعد النشر.
    // للـ Node المكشوف مباشرة من غير proxy: حط TLS قدامه، مش trust proxy.
    if (cfg.NODE_ENV === 'production' && cfg.TRUST_PROXY === false) {
      ctx.addIssue({
        code: 'custom',
        path: ['TRUST_PROXY'],
        message:
          'TRUST_PROXY لازم يتظبط في الإنتاج (مثال Vercel: 1) — بوابة HTTPS بتعتمد على req.secure ومش بتشتغل من غيره.',
      });
    }
    const oauthIssue = oauthCallbackBaseIssue(cfg);
    if (oauthIssue) {
      ctx.addIssue({ code: 'custom', path: ['OAUTH_CALLBACK_BASE_URL'], message: oauthIssue });
    }
    if (cfg.NODE_ENV === 'production' && cfg.JUDGE_FALLBACK_TO_PISTON && !cfg.PISTON_ALLOW_HIDDEN_TESTS) {
      ctx.addIssue({
        code: 'custom',
        message: 'JUDGE_FALLBACK_TO_PISTON في الإنتاج بلا فايدة: التستات المخفية مش بتعدي لـ Piston. سيبها 0.',
      });
    }
    // Judge0 هو المحرك الأساسي لما مفيش VPS. من غير مفتاح التستات المخفية
    // كل مسألة حقيقية (تستات مش عينة) هتترفض، يعني المنصة مش بتصحح حاجة.
    // عشان كده النشر في الإنتاج لازم يقررها صريح، مش بالغلط.
    if (cfg.NODE_ENV === 'production' && cfg.JUDGE_BACKEND === 'judge0' && !cfg.JUDGE0_ALLOW_HIDDEN_TESTS) {
      ctx.addIssue({
        code: 'custom',
        message:
          'JUDGE_BACKEND=judge0 في الإنتاج محتاج JUDGE0_ALLOW_HIDDEN_TESTS=1، وإلا كل مسألة بتستات مخفية هتترفض. القرار ده معناه إن تستات المسائل بتطلع لخدمة عامة.',
      });
    }
    if (cfg.NODE_ENV === 'production' && cfg.JUDGE_FALLBACK_TO_JUDGE0 && !cfg.JUDGE0_ALLOW_HIDDEN_TESTS) {
      ctx.addIssue({
        code: 'custom',
        message: 'JUDGE_FALLBACK_TO_JUDGE0 في الإنتاج بلا فايدة: التستات المخفية مش بتعدي لـ Judge0. سيبها 0.',
      });
    }
  });

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  console.error('إعدادات ناقصة أو غلط:');
  for (const issue of parsed.error.issues) {
    console.error(` - ${issue.path.join('.')}: ${issue.message}`);
  }
  process.exit(1);
}

export const config = Object.freeze(parsed.data);
export const isProd = config.NODE_ENV === 'production';

/**
 * مزوّد الإيميل جاهز للإرسال الحقيقي؟
 *
 * لازم التلاتة مع بعض: EMAIL_PROVIDER=resend + RESEND_API_KEY + EMAIL_FROM.
 *
 * ليه دالة مركزية: قبل كده كل ملف كان بيحسبها بطريقته — routes/auth.js بصّ
 * على المفتاح والـ from بس، وroutes/internal.js بصّ على EMAIL_PROVIDER.
 * يعني سيرفر عليه EMAIL_PROVIDER=none ومفتاح قديم متسيّب في env كان بيبعت
 * رسائل تأكيد حقيقية، وفي نفس الوقت إيميلات المسابقات على نفس السيرفر
 * بتفضل dry run. مصدر واحد للحقيقة أحسن.
 */
export function emailProviderReady(cfg = config) {
  return cfg.EMAIL_PROVIDER === 'resend' && Boolean(cfg.RESEND_API_KEY && cfg.EMAIL_FROM);
}
