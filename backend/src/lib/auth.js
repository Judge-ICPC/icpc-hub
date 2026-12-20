/**
 * المصادقة: JWT خاص بينا (authService) بعد النقل من Supabase Auth إلى Neon.
 *
 * requireAuth بيعمل 3 حاجات بالترتيب:
 *   1) يقرأ التوكن من هيدر Authorization: Bearer
 *   2) يتحقق من توقيع الـ JWT وصلاحيته محليًا.
 *   3) يجيب الدور من جدول users ويحطه على req.user.
 *
 * مفيش RLS بعد النقل: العميل مالوش وصول مباشر لقاعدة البيانات، فالفحص
 * هنا هو خط الدفاع الأساسي وكل استعلام لازم يعدي عليه.
 */
import { db } from './db.js';
import { verifyAccessTokenClaims } from './authService.js';
import { forbidden, unauthorized } from './errors.js';
import { log } from './logger.js';

function bearer(req) {
  const header = req.get('authorization') || '';
  const [scheme, token] = header.split(' ');
  if (scheme?.toLowerCase() !== 'bearer' || !token) return null;
  return token;
}

export async function optionalAuth(req, _res, next) {
  const token = bearer(req);
  if (!token) return next();
  try {
    req.user = await resolveUser(token);
  } catch {
    /* توكن غلط = زائر، مش خطأ 500 */
  }
  next();
}

export async function requireAuth(req, _res, next) {
  const token = bearer(req);
  if (!token) return next(unauthorized());
  try {
    req.user = await resolveUser(token);
    next();
  } catch (err) {
    next(err);
  }
}

/**
 * الخطأ الصح لما التوكن صحيح لكن صاحبه مش موجود في users.
 *
 * الحالة دي معناها إن الحساب اتحذف (أو الجلسة اتلغت) — مش «جرّب تاني».
 * الفرق مش شكلي: العميل بيمسح الجلسة ويطلّع المستخدم للدخول على 401 بس؛
 * على 403 كان بيفضل ماسك جلسة ميتة ويعرض واجهة فاضية من غير أي مخرج.
 *
 * الاستثناء الوحيد: توكن عمره ثواني — بعد التسجيل مباشرة ممكن التريجر لسه
 * بيجهّز صف البروفايل، وساعتها «جرّب تاني» صح فعلًا.
 */
export const PROFILE_GRACE_MS = 15_000;

export function missingProfileError(claims, now = Date.now()) {
  const issuedAtMs = Number(claims?.iat || 0) * 1000;
  const ageMs = issuedAtMs ? now - issuedAtMs : Number.POSITIVE_INFINITY;
  if (ageMs < PROFILE_GRACE_MS) return forbidden('البروفايل مش جاهز، جرّب تاني');
  return unauthorized('الجلسة انتهت — سجّل الدخول تاني');
}

export function isTokenRevokedByCutoff(claims, sessionsValidAfter) {
  if (!sessionsValidAfter) return false;
  const cutoffMs = Date.parse(sessionsValidAfter);
  if (!Number.isFinite(cutoffMs)) return false;
  const issuedAtMs = typeof claims?.iat === 'number' ? claims.iat * 1000 : 0;
  return issuedAtMs < cutoffMs;
}

async function resolveUser(token) {
  const claims = verifyAccessTokenClaims(token);
  if (!claims) throw unauthorized('التوكن غلط أو انتهت صلاحيته');

  const { data: profile, error: profileError } = await db
    .from('users')
    .select('id, email, handle, name, role, university, faculty, avatar_url, created_at, sessions_valid_after')
    .eq('id', claims.id)
    .maybeSingle();

  if (profileError) throw profileError;
  if (!profile) throw missingProfileError(claims);
  if (isTokenRevokedByCutoff(claims, profile.sessions_valid_after)) {
    throw unauthorized('الجلسة انتهت — سجّل الدخول تاني');
  }

  return {
    id: profile.id,
    email: profile.email,
    handle: profile.handle,
    name: profile.name,
    role: profile.role,
    university: profile.university,
    faculty: profile.faculty,
    avatar_url: profile.avatar_url ?? null,
    created_at: profile.created_at,
    token,
  };
}

/** requireRole('coach','admin') — بيترفض قبل ما أي كود تاني يشتغل. */
export function requireRole(...roles) {
  return (req, _res, next) => {
    if (!req.user) return next(unauthorized());
    if (!roles.includes(req.user.role)) {
      log.warn('auth.role_denied', {
        request_id: req.id,
        user_id: req.user.id,
        need: roles,
        have: req.user.role,
        path: req.path,
      });
      return next(forbidden('الدور بتاعك مش مسموح له بالعملية دي'));
    }
    next();
  };
}

export const isAdmin = (user) => user?.role === 'admin';
