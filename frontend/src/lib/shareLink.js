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

/**
 * لينك مطلق للينك داخلي — بادئة origin على المسار.
 *
 * لينك المسابقة بقى يفتح المسابقة الصح (?contest=<slug>)، بس مكانش فيه زرار
 * ينسخه؛ العارض في الديمو بيدوّر على اللينك في شريط العنوان. نفس المنطق هنا
 * عشان أي لينك داخلي يتشيّر من غير ما كل صفحة تكرّره.
 */
export function absoluteUrl(pathOrUrl, origin = '') {
  const value = String(pathOrUrl ?? '').trim();
  if (!value) return null;
  if (/^https?:\/\//i.test(value)) return value;
  const base = String(origin ?? '').trim().replace(/\/+$/, '');
  const path = value.startsWith('/') ? value : `/${value}`;
  return `${base}${path}`;
}
