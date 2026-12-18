/**
 * رسالة القائمة الفاضية في لوحة الأوامر (Ctrl+K).
 *
 * قبل كده كان في حالتين بس: «بيحمّل» أو «مفيش نتايج». ولما طلب قايمة المسائل
 * يفشل، الكود كان بيحوّله لقايمة فاضية — فالطالب اللي بيدوّر في نص مسابقة
 * كان بيشوف «مفيش نتايج» ويحسب إن المسألة مش موجودة، مش إن الشبكة وقعت.
 *
 * الدالة نقيّة عشان الاختبار يغطي الحالات التلاتة من غير متصفح.
 */
export function paletteEmptyState({ loading = false, failed = false, searching = false } = {}) {
  if (failed) return 'failed';
  if (loading && searching) return 'loading';
  return 'empty';
}

/** نص الرسالة اللي بتتعرض في اللوحة حسب الحالة. */
export function paletteEmptyMessage(state) {
  if (state === 'failed') return 'مش قادر أحمّل المسائل — جرّب تاني.';
  if (state === 'loading') return 'بيحمّل المسائل…';
  return 'مفيش نتايج';
}
