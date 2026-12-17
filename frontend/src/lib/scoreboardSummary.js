/**
 * ملخص صف المستخدم في لوحة ترتيب المسابقة.
 *
 * اللوحة بتعلّم الصف، بس الطالب في مسابقة ٤٠ فريق لازم يقرا رقمه بدل ما يدوّر
 * على الصف. الدالة دي نقيّة عشان تتختبر من غير صفحة ولا شبكة.
 */
export function myRowSummary(rows = []) {
  const mine = rows.find((row) => row && row.me);
  if (!mine) return null;
  return {
    rank: mine.rank ?? null,
    total: rows.filter(Boolean).length,
    solved: mine.solved ?? 0,
    penalty: mine.penalty ?? 0,
  };
}
