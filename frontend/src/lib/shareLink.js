/**
 * لينك المسألة اللي بيتشارك مع زميل أو مدرب.
 *
 * المسألة بتتفتح بالـslug (`/problem/sum-two`)، واللينك لازم يتبني من الـslug
 * مش من الصفحة الحالية: الصفحة ممكن تكون مفتوحة بـ`?contest=` أو فيها hash،
 * واللينك اللي بيتشارك لازم يفتح المسألة نفسها من غير حالة عابرة.
 *
 * الدالة نقيّة عشان الاختبار يغطي الحالات من غير متصفح.
 */
export function problemShareUrl({ origin = '', slug = '' } = {}) {
  const cleanSlug = String(slug ?? '').trim();
  if (!cleanSlug) return null;
  const base = String(origin ?? '').replace(/\/+$/, '');
  return `${base}/problem/${encodeURIComponent(cleanSlug)}`;
}
