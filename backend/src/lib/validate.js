/**
 * فاليديشن كل مدخل بيوصل للـ API — قبل أي لمس لقاعدة البيانات.
 * كل نص جاي من العميل هنا "مدخل غير موثوق" افتراضًا.
 */
import { z } from 'zod';
import { config } from '../config.js';
import { badRequest } from './errors.js';

export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const handle = z
  .string()
  .regex(/^[a-z0-9_]{3,32}$/, 'الـ handle بحروف إنجليزي صغيرة وأرقام و _ بس (3-32 حرف)');

export const registerSchema = z.strictObject({
  email: z.string().email().max(200),
  password: z
    .string()
    .min(10, 'الباسورد 10 حروف على الأقل')
    .max(200)
    // مش بنمنع رموز معينة، بس بنمنع الفراغات والأسطر الجديدة
    .refine((v) => !/[\s]/.test(v), 'الباسورد مينفعش فيه مسافات'),
  name: z.string().trim().min(1).max(80),
  handle: handle.optional(),
  // الدور المسموح من التسجيل طالب أو مدرب بس — أي قيمة تانية (بما فيها admin أو undefined) بترجع student.
  role: z.unknown().optional().transform((v) => (v === 'coach' ? 'coach' : 'student')),
  university: z.string().trim().max(120).optional(),
});

/** تعديل الملف الشخصي للمستخدم نفسه — حقول معروفة بس. */
export const profileUpdateSchema = z.strictObject({
  name: z.string().trim().min(1, 'الاسم مطلوب').max(80).optional(),
  handle: handle.optional(),
  university: z.string().trim().max(120).nullable().optional(),
  faculty: z.string().trim().max(120).nullable().optional(),
  avatar_url: z.string().max(68000).nullable().optional(),
  role: z.enum(['student', 'coach'], 'الدور لازم يكون student أو coach').optional(),
});

/** تغيير دور مستخدم — أدمن بس (الراوتر بيفرضه). */
export const adminUserRoleSchema = z.strictObject({
  role: z.enum(['student', 'coach', 'admin'], 'الدور لازم يكون student أو coach أو admin'),
});

export const loginSchema = z.strictObject({
  email: z.string().email().max(200),
  password: z.string().min(1).max(200),
});

// نسيت كلمة المرور: نفس فاليديشن الإيميل، ومفيش أي كشف إن كان مسجّل ولا لأ.
export const forgotPasswordSchema = z.strictObject({
  email: z.string().email().max(200),
});

// تعيين كلمة مرور جديدة برابط الاستعادة: نفس قواعد التسجيل بالحرف.
export const resetPasswordSchema = z.strictObject({
  access_token: z.string().min(10).max(4096),
  refresh_token: z.string().min(10).max(4096),
  password: z
    .string()
    .min(10, 'الباسورد 10 حروف على الأقل')
    .max(200)
    .refine((v) => !/[\s]/.test(v), 'الباسورد مينفعش فيه مسافات'),
});

export const refreshSchema = z.strictObject({
  refresh_token: z.string().min(10).max(4096),
});

export const submissionSchema = z.strictObject({
  problem_id: z.string().uuid(),
  contest_id: z.string().uuid().optional(),
  language: z.enum(['cpp', 'python', 'java']),
  // أعلى تلميح اتفتح. النقاط بتتحسب في السيرفر من problem_hints.penalty_pct،
  // فالعميل بيبعت رقم التلميح بس — مش النقاط.
  hint_level: z.coerce.number().int().min(0).max(5).default(0),
  code: z
    .string()
    .min(1, 'الكود فاضي')
    .max(config.MAX_CODE_BYTES, `الكود أكبر من ${config.MAX_CODE_BYTES} بايت`)
    // البايت الصفري بيكسر أدوات كتير وملوش لازمة في كود مصدري
    .refine((v) => !v.includes('\u0000'), 'الكود فيه بايت صفري'),
});

/** تجربة الكود على الأمثلة أو مدخل مخصص — بدون تسجيل تسليم رسمي في الداتابيز. */
export const runCodeSchema = z.strictObject({
  problem_id: z.string().uuid(),
  language: z.enum(['cpp', 'python', 'java']),
  code: z
    .string()
    .min(1, 'الكود فاضي')
    .max(config.MAX_CODE_BYTES, `الكود أكبر من ${config.MAX_CODE_BYTES} بايت`)
    .refine((v) => !v.includes('\u0000'), 'الكود فيه بايت صفري'),
  custom_input: z
    .string()
    .max(16384, 'المدخل المخصص أكبر من 16 كيلوبايت')
    .refine((v) => !v.includes('\u0000'), 'المدخل فيه بايت صفري')
    .optional(),
});

/** السماح للزمايل: boolean صريح، من غير أي حقول تانية. */
export const sharingSchema = z.strictObject({
  shared: z.boolean({ message: 'shared لازم يكون true أو false' }),
});

export const reviewSchema = z.strictObject({
  submission_id: z.string().uuid(),
  comment: z.string().trim().min(1).max(2000),
  rating: z.coerce.number().int().min(1).max(5),
});

/** منشور في نقاش مسألة: سؤال (من غير parent_id) أو رد (بـ parent_id). */
export const postSchema = z.strictObject({
  problem_id: z.string().uuid(),
  parent_id: z.string().uuid().optional(),
  body: z.string().trim().min(2, 'النص قصير جدًا').max(4000, 'النص أطول من 4000 حرف'),
});

/** إعلان في لوحة المجتمع — للمدرب والأدمن بس. */
export const announcementSchema = z.strictObject({
  title: z.string().trim().min(3, 'العنوان قصير جدًا').max(140),
  body: z.string().trim().min(2, 'النص قصير جدًا').max(4000, 'النص أطول من 4000 حرف'),
});

/** تعديل منشور: النص دايمًا، والعنوان للإعلانات بس. */
export const postPatchSchema = z.strictObject({
  body: z.string().trim().min(2, 'النص قصير جدًا').max(4000, 'النص أطول من 4000 حرف'),
  title: z.string().trim().min(3, 'العنوان قصير جدًا').max(140).optional(),
});

export const joinTeamSchema = z.strictObject({
  invite_code: z.string().trim().min(4).max(64),
});

/** إنشاء فريق — للمدرب (أو الأدمن). نفس حدود جدول teams. */
export const createTeamSchema = z.strictObject({
  name: z.string().trim().min(2, 'اسم الفريق حرفين على الأقل').max(80),
  university: z.string().trim().max(120).optional(),
});

export const paginationSchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(20),
  offset: z.coerce.number().int().min(0).max(100000).default(0),
});

// سجل تسليمات المستخدم: بيقدر يطلب تسليمات مسألة واحدة بس (الـ id من الـ API).
export const mineSubmissionsSchema = paginationSchema.extend({
  problem_id: z.string().uuid('معرّف المسألة لازم يكون UUID').optional(),
  contest_id: z.string().uuid('معرّف المسابقة لازم يكون UUID').optional(),
});

export const problemFilterSchema = paginationSchema.extend({
  topic: z.string().trim().max(40).optional(),
  difficulty: z.enum(['Easy', 'Medium', 'Hard']).optional(),
  q: z.string().trim().max(100).optional(),
  solved: z.enum(['yes', 'no']).optional(),
});

/** بيحوّل نتيجة zod لخطأ 400 مفهوم، وبيشيل أي حقل مش في السكيما. */
export function parse(schema, input) {
  const result = schema.safeParse(input);
  if (!result.success) {
    throw badRequest(
      'البيانات المرسلة فيها مشكلة',
      result.error.issues.map((i) => ({ field: i.path.join('.'), message: i.message })),
    );
  }
  return result.data;
}

/* ============ لوحة الإدارة ============ */

const isoDate = z.string().refine((v) => !Number.isNaN(Date.parse(v)), 'تاريخ غير صالح');

/**
 * تعديل مسألة من لوحة الإدارة.
 * strictObject: أي حقل مش هنا (id، slug، created_by…) بيترفض بخطأ 400 بدل ما
 * يتشال بصمت — عشان ما يبقاش فيه طريق لتغيير حاجة مش مقصودة.
 */
export const adminProblemPatchSchema = z.strictObject({
  title: z.string().trim().min(3).max(200).optional(),
  title_en: z.string().trim().max(200).nullable().optional(),
  topic: z.string().trim().min(2).max(40).optional(),
  difficulty: z.enum(['Easy', 'Medium', 'Hard']).optional(),
  statement_ar: z.string().min(10).max(20000).optional(),
  input_format: z.string().max(5000).nullable().optional(),
  output_format: z.string().max(5000).nullable().optional(),
  constraints: z.array(z.string().max(300)).max(40).optional(),
  points: z.coerce.number().int().min(0).max(10000).optional(),
  time_limit_ms: z.coerce.number().int().min(100).max(15000).optional(),
  memory_limit_mb: z.coerce.number().int().min(16).max(1024).optional(),
  is_published: z.boolean().optional(),
  source: z.string().trim().max(200).nullable().optional(),
  tags: z.array(z.string().max(40)).max(30).optional(),
});

const contestFields = {
  slug: z.string().trim().regex(/^[a-z0-9-]{3,64}$/, 'الـ slug بحروف إنجليزي صغيرة وأرقام و - بس (3-64)'),
  name: z.string().trim().min(3).max(200),
  start_time: isoDate,
  end_time: isoDate,
  // نافذة تجميد ICPC: من ٠ لحد ١٨٠ دقيقة (نفس قيد الداتابيز في 0018).
  freeze_minutes: z.coerce.number().int().min(0).max(180),
  is_public: z.boolean(),
};

/** إنشاء مسابقة: كل الحقول مطلوبة ما عدا التجاهل الافتراضي للتجميد والخصوصية. */
export const adminContestSchema = z
  .strictObject({
    ...contestFields,
    freeze_minutes: contestFields.freeze_minutes.default(60),
    is_public: contestFields.is_public.default(false),
  })
  .refine((v) => Date.parse(v.end_time) > Date.parse(v.start_time), {
    message: 'وقت النهاية لازم يكون بعد وقت البداية',
    path: ['end_time'],
  });

/** تعديل مسابقة: أي مجموعة من الحقول، والـ slug مش بيتغيّر. */
export const adminContestPatchSchema = z
  .strictObject({
    name: contestFields.name.optional(),
    start_time: contestFields.start_time.optional(),
    end_time: contestFields.end_time.optional(),
    freeze_minutes: contestFields.freeze_minutes.optional(),
    is_public: contestFields.is_public.optional(),
  })
  .refine((v) => Object.keys(v).length > 0, { message: 'مفيش حاجة تتعدّل' });

/** ربط مسائل بمسابقة، بترتيبها (أول مسألة A). */
export const adminContestProblemsSchema = z.strictObject({
  problem_ids: z.array(z.string().uuid()).max(100),
});

/* ============ التحدي المباشر ============ */

/**
 * إنشاء تحدي: المسألة + المدة (3 دقايق لحد ساعة) + خصم اختياري بالـ handle.
 * strictObject: أي حقل زيادة (فايز، نتيجة، وقت بداية…) بيترفض 400 بدل ما
 * يتشال بصمت — الفايز بيتحدد في السيرفر من التسليمات، مش من الطلب.
 */
export const createDuelSchema = z.strictObject({
  problem_id: z.string().uuid(),
  duration_seconds: z.coerce.number().int().min(180).max(3600).optional(),
  opponent_handle: z
    .string()
    .trim()
    .regex(/^[a-zA-Z0-9_]{3,32}$/, 'الـ handle بحروف إنجليزي وأرقام و _ بس')
    .optional(),
});

/** قايمة التحديات: النطاق + العدد. */
export const duelListSchema = z.object({
  scope: z.enum(['open', 'active', 'mine', 'finished']).default('open'),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

/* ============ وضع الفريق ============ */

/**
 * إنشاء مسابقة داخلية للفريق.
 *
 * المدرب بيختار الاسم والبداية والمدة، والمسائل بترتيبها. النهاية بتتحسب
 * من المدة (مش وقت نهاية يكتبه)، لأن مسابقة داخلية بتبدأ وتخلص في نفس
 * الجلسة، و«ساعتين من البداية» أوضح من تاريخين لازم يتطابقوا.
 * strictObject: is_public و team_id و created_by مش من العميل خالص.
 */
export const teamContestSchema = z.strictObject({
  name: z.string().trim().min(3, 'اسم المسابقة 3 حروف على الأقل').max(80),
  start_time: isoDate,
  duration_minutes: z.coerce.number().int().min(10, 'المدة 10 دقايق على الأقل').max(300, 'المدة 5 ساعات كحد أقصى'),
  problem_ids: z
    .array(z.string().uuid())
    .min(1, 'اختار مسألة واحدة على الأقل')
    .max(12, 'مسابقة الفريق 12 مسألة كحد أقصى'),
});

/* ============ Codeforces الرسمي (Wave 1) ============ */

/** بدء تحقق الـhandle: handle واحد بس، وصيغته بتتفصل في العميل الرسمي. */
export const cfVerifyStartSchema = z.strictObject({
  handle: z.string().trim().min(1).max(64),
});

/** إكمال التحقق: معرّف التحدي من رد البدء بس. */
export const cfVerifyCompleteSchema = z.strictObject({
  challengeId: z.string().uuid(),
});

/** المزامنة: مفيش أي حقل — أي زيادة بتترفض. */
export const cfEmptySchema = z.strictObject({});

/** ستوديو Codeforces API الموقّع: مفاتيح مقيدة الطول والمحارف ورفض أي حقل زيادة. */
export const cfAuthStudioSchema = z.strictObject({
  apiKey: z
    .string()
    .trim()
    .min(4, 'مفتاح Codeforces API قصير جدًا')
    .max(128, 'مفتاح Codeforces API طويل جدًا')
    .refine((v) => !/[\s\u0000-\u001F\u007F]/.test(v), 'مفتاح Codeforces API غير صالح'),
  apiSecret: z
    .string()
    .trim()
    .min(4, 'سر Codeforces API قصير جدًا')
    .max(128, 'سر Codeforces API طويل جدًا')
    .refine((v) => !/[\s\u0000-\u001F\u007F]/.test(v), 'سر Codeforces API غير صالح'),
  action: z.enum(['friends', 'gym_contests', 'private_contest'], {
    message: 'اختر عملية صالحة في ستوديو Codeforces API',
  }),
  contestId: z.union([z.string().trim().max(16), z.number().int().positive()]).optional(),
  handles: z.string().trim().max(240, 'قائمة الـ handles طويلة جدًا').optional(),
  query: z.string().trim().max(120, 'نص البحث طويل جدًا').optional(),
});

/** تحقق Codeforces عبر حقل البروفايل (/api/cf/verify/*): strictObject لمنع أي حقول زيادة. */
export const cfLegacyVerifyStartSchema = z.strictObject({
  handle: z.string().trim().min(1).max(64),
});

export const cfLegacyVerifyCompleteSchema = z.strictObject({
  challengeToken: z.string().trim().min(16).max(2048),
});

/* ============ Wave 4: Relay + Team Chemistry ============ */

/** بدء جلسة Relay: المسابقة والفريق اللي هيتداول الكيبورد بتاعهم. */
export const relayStartSchema = z.strictObject({
  contestId: z.string().uuid(),
  teamId: z.string().uuid(),
});

/** تسليم الكيبورد لزميل في نفس الفريق. */
export const relayHandoffSchema = z.strictObject({
  toUserId: z.string().uuid(),
});

/**
 * تحديث الـ scratchpad المشترك مع قفل تفاؤلي: العميل بيبعت النسخة
 * اللي شافها (expectedVersion) والسرير بيكتب بس لو لسه محدش كتب
 * بعدها — 20KB حد أقصى للنص.
 */
export const relayScratchpadSchema = z.strictObject({
  scratchpad: z.string().max(20_000),
  expectedVersion: z.coerce.number().int().min(1),
});

/** تبديل ظهور المستخدم في Team Chemistry (opt-in صريح). */
export const teamChemistryOptInSchema = z.strictObject({
  openForTeam: z.boolean(),
});
