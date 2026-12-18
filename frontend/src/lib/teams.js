/**
 * الانضمام للفريق وإنشاؤه — القواعد اللي الواجهة بتتحقق منها قبل النداء.
 *
 * الـ API هو الحكم النهائي (zod على السيرفر)، لكن التحقق هنا بيوفر رحلة
 * شبكة وبيطلع رسالة عربية مفهومة بدل خطأ 400.
 */

/** كود الدعوة بيتكتب بأي حالة — بيتظبط قبل الإرسال (الأكواد hex صغيرة). */
export function normaliseInviteCode(raw) {
  return String(raw ?? '').trim().toLowerCase();
}

/** جسم إنشاء الفريق: الاسم مطلوب، والجامعة اختيارية. */
export function createTeamBody({ name, university } = {}) {
  const body = { name: String(name ?? '').trim() };
  const uni = String(university ?? '').trim();
  if (uni) body.university = uni;
  return body;
}

/** الاسم كفاية لإنشاء فريق؟ (نفس حد السيرفر: حرفين على الأقل) */
export function teamNameError(name) {
  const value = String(name ?? '').trim();
  if (value.length < 2) return 'team_name_too_short';
  if (value.length > 80) return 'team_name_too_long';
  return null;
}

/** الكود كفاية للانضمام؟ (نفس حد السيرفر: 4 لـ 64 بعد التنظيف) */
export function inviteCodeError(code) {
  const value = normaliseInviteCode(code);
  if (value.length < 4) return 'invite_code_too_short';
  if (value.length > 64) return 'invite_code_too_long';
  return null;
}

/**
 * مسح الفريق — نفس شرط السيرفر: اسم الفريق بالظبط في confirm (بعد trim، من
 * غير حساسية لحالة الحروف). التحقق هنا بيوفر رحلة شبكة وبيمنع مسح بالغلط.
 */
export function deleteTeamConfirmError(confirm, teamName) {
  const typed = String(confirm ?? '').trim();
  if (!typed) return 'confirm_required';
  const want = String(teamName ?? '').trim().toLowerCase();
  if (!want) return 'confirm_mismatch';
  if (typed.toLowerCase() !== want) return 'confirm_mismatch';
  return null;
}

/**
 * مين اللي بيشوف زرار مسح الفريق؟ صاحب الفريق (أو أدمن) بس — والسيرفر بيقول
 * ده في viewer_role. العضو العادي بيشوف لوحة أرقامه هو، مش أدوات الفريق.
 */
export function canDeleteTeamFromUi(viewerRole) {
  return viewerRole === 'coach';
}

/**
 * رسالة فشل الانضمام للفريق حسب سبب الرفض.
 *
 * الوكيل بيرجّع 404 لكود غلط، و400 لكود ناقص، و401 لجلسة منتهية. من غير
 * التمييز ده الطالب بيشوف رسالة عامة ومش عارف يعمل إيه. النص عربي زي باقي
 * القاموس، والترجمة بتحصل في t() وقت العرض.
 */
export function joinTeamErrorMessage(status) {
  if (status === 401) return 'الجلسة خلصت — سجّل الدخول تاني وبعدها جرّب الكود.';
  if (status === 400 || status === 404 || status === 422) return 'الكود مش صح أو الفريق مش موجود — راجع الكود مع المدرب.';
  return 'مش قادرين نضمّك دلوقتي. جرّب تاني بعد لحظة.';
}
