/**
 * تعبير البحث في بنك المسائل — دالة نقيّة عشان تتختبر من غير قاعدة بيانات.
 *
 * البحث في الـAPI كان بيغطي عنوان المسألة العربي والإنجليزي بس، بينما
 * مربّع البحث في الواجهة بيقول للمستخدم «ابحث بعنوان المسألة أو الوسم».
 * يعني اللي بيكتب اسم موضوع زي «DP» أو «Graphs» كان بيرجع بصفر نتايج
 * وهو متوقع مسائل الموضوع ده.
 *
 * الحل هنا: نفس التعبير بيروح لـ`.or()` في طبقة الداتابيز، ومعاه جزء
 * `tags.anyilike` اللي بيدوّر جوه مصفوفة الوسوم (أي وسم بيطابق جزئيًا،
 * بغض النظر عن حالة الحروف).
 */
import { searchTerm } from './sanitize.js';

/** الأعمدة النصية اللي البحث بيمر عليها. */
export const SEARCH_FIELDS = ['title', 'title_en'];

/**
 * تعبير `.or()` جاهز، أو `null` لو المصطلح فاضي بعد التنضيف.
 *
 * @param {string} raw — اللي المستخدم كتبه في مربّع البحث
 * @returns {string|null}
 */
export function problemSearchOr(raw) {
  const term = searchTerm(raw);
  if (!term) return null;
  const parts = SEARCH_FIELDS.map((field) => `${field}.ilike.%${term}%`);
  // الوسوم مصفوفة نصية، فـ`ILIKE` مباشر عليها غلط في Postgres — الجزء ده
  // بيترجم لـEXISTS على unnest (شوف lib/db.js).
  parts.push(`tags.anyilike.%${term}%`);
  return parts.join(',');
}
