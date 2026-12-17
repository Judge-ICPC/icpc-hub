/**
 * إيه اللي شاشة التقرير تعرضه دلوقتي — دالة نقية عشان تتختبر لوحدها.
 *
 * الباج اللي بتقفله: شاشة «تقرير الغش» كانت بتمسح التقرير وتسيب الشاشة فاضية
 * تمامًا لما الطلب يفشل (مفيش رسالة، ولا «مفيش حالات»، ولا حاجة). المنظّم في
 * مسابقة شغالة كان بيشوف صفحة بيضا ومش عارف إذا كان فيه حالات ولا التحميل وقع
 * — وده فرق خطير في مراجعة غش.
 */

/**
 * @param {{hasContest?:boolean, loading?:boolean, error?:string, hasReport?:boolean}} state
 * @returns {'no_contest'|'error'|'loading'|'report'|'empty'}
 */
export function reportViewState({ hasContest = false, loading = false, error = '', hasReport = false } = {}) {
  // الخطأ الأول: تقرير قديم موجود + خطأ في التحديث → نعرض التقرير القديم مع
  // رسالة الخطأ، مش صفحة فاضية.
  if (error) return 'error';
  if (!hasContest) return 'no_contest';
  if (hasReport) return 'report';
  if (loading) return 'loading';
  return 'empty';
}
