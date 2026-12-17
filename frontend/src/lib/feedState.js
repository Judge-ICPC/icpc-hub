/**
 * حالة فيد في صفحة: تحميل، فشل، فاضي، ولا فيه بيانات؟
 *
 * نفس الغلطة اللي اتصلحت في صفحة المسابقة وتحليل بعد المسابقة: الفشل كان
 * بيقع في خانة «فاضي»، فالصفحة تقول «مفيش نقاشات لسه» لما الطلب نفسه يفشل.
 */
export function feedState({ loading = false, error = false, count = 0 } = {}) {
  if (count > 0) return 'ready';
  if (error) return 'failed';
  if (loading) return 'loading';
  return 'empty';
}
