/**
 * أسماء المواضيع بالعربي.
 *
 * الـAPI بيرجّع أسماء المواضيع إنجليزي (`Data Structures`, `Binary Search`, …)،
 * وكانت بتظهر كده جوّه واجهة عربي في بنك المسائل ولوحة المدرب وخريطة المهارات.
 * الـdict بتاع الترجمة بيحوّل عربي → إنجليزي، فمكانه مش هنا؛ الملف ده بيحوّل
 * العكس للعرض بس، والـkeys اللي بتتبعت للسيرفر والـURLs بتفضل إنجليزي زي ما هي.
 */
export const TOPIC_LABELS = {
  DP: 'البرمجة الديناميكية',
  Graphs: 'الجراف',
  Greedy: 'الجشع',
  'Data Structures': 'هياكل البيانات',
  DS: 'هياكل البيانات',
  Strings: 'النصوص',
  Math: 'الرياضيات',
  'Binary Search': 'البحث الثنائي',
  Geometry: 'الهندسة',
  'Number Theory': 'نظرية الأعداد',
  Bitmask: 'الأقنعة البتية',
};

/** الاسم العربي للموضوع، أو null لو مش موضوع معروف. */
export function arabicTopic(text) {
  if (typeof text !== 'string') return null;
  const key = text.trim();
  return Object.prototype.hasOwnProperty.call(TOPIC_LABELS, key) ? TOPIC_LABELS[key] : null;
}

/** اسم الموضوع بلغة الواجهة: عربي في العربي، والإنجليزي زي ما هو. */
export function topicLabel(text, lang = 'ar') {
  if (lang === 'en') return text;
  return arabicTopic(text) ?? text;
}
