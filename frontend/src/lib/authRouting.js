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
