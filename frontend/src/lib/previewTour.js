/**
 * جولة تبويبات مسرح العرض في الهيرو (بنك المسائل ← المحرر ← المحاكاة):
 * الترتيب والمدة في مكان واحد عشان الجولة التلقائية والاختبارات تقرأ منهم.
 */
export const PREVIEW_TAB_IDS = ['bank', 'ide', 'contest'];
export const PREVIEW_TOUR_MS = 5200;

/** التبويب اللي بعد الحالي في الجولة، وبيلف للأول بعد الآخر. */
export function nextPreviewTab(current) {
  const idx = PREVIEW_TAB_IDS.indexOf(current);
  return PREVIEW_TAB_IDS[(idx + 1) % PREVIEW_TAB_IDS.length];
}

/** نسبة تقدّم الجولة (0..1) مع قصّ القيم السالبة أو الأكبر من المدة. */
export function tourProgress(elapsed) {
  const ms = Number(elapsed);
  if (!Number.isFinite(ms) || ms <= 0) return 0;
  return Math.min(1, ms / PREVIEW_TOUR_MS);
}
