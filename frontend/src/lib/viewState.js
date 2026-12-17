/**
 * إيه اللي الشاشة تعرضه دلوقتي — دالة نقية عشان تتختبر لوحدها.
 *
 * الباج اللي بتقفله: شاشات (تقرير الغش، لوحة القائد) كانت بتمسح البيانات
 * وتسيب الشاشة فاضية تمامًا لما الطلب يفشل: مفيش رسالة، ولا «مفيش بيانات»،
 * ولا حاجة. اللي بيتفرّج مش بيفرّق بين «مفيش حالات» و«التحميل وقع».
 */

/**
 * @param {{hasInput?:boolean, loading?:boolean, error?:string, hasData?:boolean}} state
 *   hasInput: المستخدم اختار مسابقة/كتب رقمها
 * @returns {'no_input'|'error'|'loading'|'data'|'empty'}
 */
export function viewState({ hasInput = false, loading = false, error = '', hasData = false } = {}) {
  // الخطأ الأول: بيانات قديمة موجودة + خطأ في التحديث → نعرض القديم مع رسالة
  // الخطأ، مش صفحة فاضية.
  if (error) return 'error';
  if (!hasInput) return 'no_input';
  if (hasData) return 'data';
  if (loading) return 'loading';
  return 'empty';
}
