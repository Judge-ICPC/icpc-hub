/**
 * «آخر تحديث قبل كذا» — الصفحات اللي بتتحدّث لوحدها (الترتيب، الأرقام) لازم
 * تقول للطالب البيانات دي من إمتى، وإلا اللوحة القديمة بتقرا كأنها لحظية.
 *
 * الدالة نقيّة وبتاخد `now` كباراميتر عشان الاختبار يغطي الحدود من غير ساعة.
 */

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

export function freshnessLabel(updatedAt, now = Date.now()) {
  const stamp = typeof updatedAt === 'number' ? updatedAt : Date.parse(String(updatedAt ?? ''));
  if (!Number.isFinite(stamp)) return null;

  const diff = Math.max(0, now - stamp);
  if (diff < MINUTE) return { key: 'آخر تحديث دلوقتي', vars: {} };
  const minutes = Math.floor(diff / MINUTE);
  if (minutes < 60) return { key: 'آخر تحديث قبل {n} دقيقة', vars: { n: minutes } };
  const hours = Math.floor(diff / HOUR);
  if (hours < 24) return { key: 'آخر تحديث قبل {n} ساعة', vars: { n: hours } };
  return { key: 'آخر تحديث قبل {n} يوم', vars: { n: Math.floor(hours / 24) } };
}
