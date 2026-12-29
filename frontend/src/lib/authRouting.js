/**
 * قرارات التوجيه المرتبطة بالجلسة — مصدر واحد للحقيقة، من غير JSX عشان
 * الاختبارات تستورده مباشرة (نفس نمط safeNext.js و roles.js).
 *
 * الصفحة الرئيسية للعمل (Workspace Home) لكل دور بيتعرّفها workspaceHomeFor
 * في safeNext.js: الأدمن /admin، المدرب /coach، والطالب /problems.
 * أي تحويل بعد دخول أو OAuth أو لزائر مسجّل على / أو /login بيعدّي هنا
 * عشان المسار الافتراضي مايرجعش لـ /profile تاني.
 */

import { safeNextPath, workspaceHomeFor } from './safeNext.js';
import { afterRegisterPath } from './roles.js';

/**
 * علامة «الحساب لسه اتعمل» — بتتفادى سباق بين الصفحة والحارس.
 *
 * بعد التسجيل، صفحة الدخول بتودّي الطالب لـ«ابدأ من هنا» (postLoginPath مع
 * fresh)، بس صفحة الدخول ملفوفة في RequireGuest: أول ما الجلسة تتخزن، الحارس
 * بيعمل ريدايركت للبيت الرئيسي (/problems) ويلغي التوجيه الصح. النتيجة إن
 * الحساب الجديد مايشوفش صفحة البداية أبدًا.
 *
 * الحل: الصفحة بتسجّل الوجهة هنا قبل ما الجلسة تتخزن، والحارس بيقراها بدل ما
 * يخمّن. العلامة عمرها قصير جدًا (دقيقة) وبتتمسح أول ما صفحة البداية تفتح،
 * فمابتأثرش على أي دخول تاني.
 */
export const FRESH_LANDING_TTL_MS = 60 * 1000;
const FRESH_LANDING_KEY = 'icpc.freshLanding';

/** يسجّل وجهة الحساب الجديد قبل حفظ الجلسة. */
export function markFreshLanding(storage, path, now = Date.now()) {
  if (!storage || !path) return;
  try {
    storage.setItem(FRESH_LANDING_KEY, JSON.stringify({ path, at: now }));
  } catch {
    // التخزين مقفول (وضع خاص/كوتا) — الحارس هيرجع للسلوك القديم، مش مشكلة.
  }
}

/** وجهة الحساب الجديد لو العلامة لسه سارية، وإلا null. */
export function freshLandingPath(storage, now = Date.now()) {
  if (!storage) return null;
  try {
    const raw = storage.getItem(FRESH_LANDING_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed.path !== 'string') return null;
    if (!Number.isFinite(parsed.at) || now - parsed.at > FRESH_LANDING_TTL_MS) return null;
    // نفس فلتر الـnext: مسار داخلي بس، عشان العلامة ماتبقاش باب لـopen redirect.
    return safeNextPath(parsed.path);
  } catch {
    return null;
  }
}

/** بعد ما الطالب يوصل، العلامة مالهاش لازمة. */
export function clearFreshLanding(storage) {
  if (!storage) return;
  try {
    storage.removeItem(FRESH_LANDING_KEY);
  } catch {
    // نفس السبب فوق: لو التخزين مقفول مفيش حاجة نمسحها.
  }
}

export const SIGNED_OUT = 'signed-out';
export const HYDRATING = 'hydrating';
export const SIGNED_IN = 'signed-in';

/**
 * حالة الجلسة من النسخة المخزّنة:
 *   • signed-in: فيه مستخدم معروف من الجلسة المخزّنة (القراءة متزامنة،
 *     فأول رندر بعد الريلود بيعرّف الحالة من غير وميض لاندنج/فورم).
 *   • hydrating: فيه توكنات مخزّنة لكن بيانات المستخدم لسه مش موجودة
 *     (جلسة جزئية) — القرار بيستنّى نداء /api/auth/me بدل ما يخمّن.
 *   • signed-out: مفيش جلسة أصلًا.
 */
export function sessionPhase(session) {
  if (session?.user) return SIGNED_IN;
  if (session?.access_token || session?.refresh_token) return HYDRATING;
  return SIGNED_OUT;
}

/**
 * الوجهة بعد تسجيل دخول ناجح (باسورد أو OAuth أو تأكيد إيميل):
 * `next` داخلي صالح ومتظبّط صراحةً بيتحترم، وأي حاجة تانية (مفيش next،
 * رابط خارجي، '/'، أو مسار مصادقة) بترجع للصفحة الرئيسية للعمل — مش /profile.
 * تُستدعى بمستخدم الجلسة الجديدة مباشرة، مش بالجلسة المخزّنة.
 */
export function postLoginPath(user, next, { fresh = false } = {}) {
  const target = safeNextPath(next);
  if (target && target !== '/') return target;
  // حساب لسه اتعمل: «ابدأ من هنا» بدل البيت الرئيسي (نفس قرار main
  // في goToApp بنسخة fresh) — بس الـ next الصالح لسه بيكسب.
  if (fresh) return afterRegisterPath(user?.role);
  return workspaceHomeFor(user?.role);
}

/**
 * تحويل المستخدم المسجّل لو زار صفحة الضيوف ('/' أو '/login'):
 * بيرجع مسار التحويل لو الجلسة signed-in، وnull غير كده — null في حالة
 * hydrating معناها «استنّى اكتمال الهيدريشن» مش «اعرض الصفحة».
 */
export function redirectForAuthenticated({ session, next } = {}) {
  if (sessionPhase(session) !== SIGNED_IN) return null;
  return postLoginPath(session.user, next);
}
