/**
 * «حاولت ومحلتش» — مؤشر على كارت المسألة في البنك.
 *
 * البنك بيقول «اتحلت» بس. مسألة الطالب جرّبها ومسك فيها بتبان زي أي مسألة
 * مفتوحتش خالص، فمش عارف يرجّع لها ولا دي جديدة عليه. المؤشر بييجي من سجل
 * تسليماته اللي الصفحة بتحمّله أصلًا — مفيش أي طلب زيادة.
 *
 * الدوال نقيّة عشان الاختبار يغطي التكرار والحالات الناقصة.
 */
export function attemptedProblemIds(submissions = []) {
  const ids = new Set();
  for (const submission of submissions ?? []) {
    const id = submission?.problem_id;
    if (id) ids.add(id);
  }
  return ids;
}

/**
 * بيضيف `attempted` للمسائل اللي الطالب جرّبها ولسه محلهاش. المسألة المحلولة
 * مش محتاجة المؤشر — عندها «اتحلت» أصلًا.
 */
export function withAttemptedFlag(items = [], ids = new Set()) {
  return (items ?? []).map((item) => ({
    ...item,
    attempted: Boolean(item) && !item.solved && ids.has(item.id),
  }));
}

/**
 * فلتر «رجّع لمحاولاتي»: المسائل اللي اتحاولت ولسه محلهاش، الأصعب الأول.
 * الطالب بيستخدمه لما يكون عايز يقفل اللي مسك فيه قبل ما يبدأ جديد.
 */
export function filterAttemptedUnsolved(items = []) {
  return (items ?? []).filter((item) => Boolean(item) && item.attempted && !item.solved);
}
