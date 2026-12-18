/**
 * تغيير الدور من داخل الملف الشخصي — البوابة الوحيدة للحقل ده.
 *
 * كان الطالب يقدر يبعت `role: 'coach'` مع تعديل بياناته فيبقى مدرب فورًا،
 * وفي نفس الوقت فيه مسار `POST /api/auth/coach-request` بيسجّل طلب والأدمن
 * بيراجعه. مسارين متعارضين لنفس الصلاحية، والأسهل (الترقية الذاتية) كان بيلغي
 * الثاني. القرار هنا: الدور مايتغيّرش من الملف الشخصي — لا للطالب ولا للمدرب،
 * والأدمن بيغيّره من لوحة الإدارة (`PATCH /api/admin/users/:id/role`).
 *
 * الدالة نقيّة عشان الاختبار يمنع رجوع الترقية الذاتية بأي شكل.
 */

/** نفس قيمة الحقل الغيابه: تغيير لنفس الدور مش تغيير (no-op) مش رفض. */
export function profileRoleDecision({ currentRole, requestedRole, isAdmin = false } = {}) {
  if (requestedRole === undefined || requestedRole === null) {
    return { ok: true, apply: false, message: null };
  }
  if (requestedRole !== 'student' && requestedRole !== 'coach') {
    return { ok: false, apply: false, message: 'الدور لازم يكون student أو coach' };
  }
  if (requestedRole === currentRole) {
    return { ok: true, apply: false, message: null };
  }
  if (isAdmin) {
    return { ok: false, apply: false, message: 'تغيير دور الأدمن بيتم من لوحة الإدارة بس' };
  }
  return {
    ok: false,
    apply: false,
    message: 'تغيير الدور مش من هنا — اطلب دور مدرب من ملفك، والأدمن هو اللي يوافق.',
  };
}
