/**
 * مسح فريق — المنطق الصافي بره الـ route عشان يتختبر.
 *
 * المشكلة: إنشاء فريق متاح لأي طالب (وهو الصح)، بس مفيش أي طريقة يمسحه.
 * وحذف الحساب بيرجع 409 `team_owned` لأن teams.coach_id عليه ON DELETE
 * RESTRICT — يعني طالب كتب اسم فريقه غلط بيفضل معاه للأبد ومش قادر يمسح
 * حسابه كمان.
 *
 * قواعد المسح:
 *   • صاحب الفريق (coach_id) أو أدمن.
 *   • تأكيد صريح باسم الفريق بالظبط — المسح مش بالغلط.
 *   • ممنوع لو الفريق عنده مسابقات مسجلة: contests.team_id عليه ON DELETE
 *     CASCADE، فمسح الفريق بيمسح مسابقاته وتستاتها وتسليماتها مع بعض.
 *     الأدمن بس يقدر يتخطى ده بـ force، وبيتسجل في audit_log.
 */

/** @returns {'owner'|'admin'|null} */
export function canDeleteTeam(user, team) {
  if (!user?.id || !team?.id) return null;
  if (String(user.role) === 'admin') return 'admin';
  if (team.coach_id === user.id) return 'owner';
  return null;
}

/** رسالة المنع لو فيه مسابقات، أو null لو المسح مسموح. */
export function teamDeleteBlockReason(contestCount, { force = false, isAdmin = false } = {}) {
  const n = Number(contestCount ?? 0);
  if (n <= 0) return null;
  if (isAdmin && force) return null;
  return `الفريق عنده ${n} مسابقة مسجلة — مسح الفريق بيمسح المسابقات وتسليماتها. انقل التسليمات أو اطلب من الأدمن مسح قسري.`;
}

/** التأكيد لازم يطابق اسم الفريق بالظبط (بعد trim، من غير حساسية لحالة الحروف). */
export function confirmMatches(confirm, teamName) {
  const a = String(confirm ?? '').trim().toLowerCase();
  const b = String(teamName ?? '').trim().toLowerCase();
  return Boolean(a) && a === b;
}
