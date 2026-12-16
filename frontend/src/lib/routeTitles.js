/**
 * عنوان التاب لكل صفحة.
 *
 * من غير كده كل الصفحات ليها نفس العنوان، فالمستخدم اللي فاتح كذا تاب (بنك
 * المسائل + مسألة + سجل التسليمات) مش بيفرّق بينهم في شريط التابات ولا في
 * التاريخ، وقارئ الشاشة بيعلن نفس الاسم لكل صفحة.
 *
 * المفتاح هنا هو النص العربي نفسه (نفس أسلوب t())، والترجمة بتحصل وقت العرض.
 */
import { NAV_LINKS, ADMIN_NAV_LINKS } from './nav.js';

/** صفحات مش في التنقّل، أو إلها مسار ثابت مختلف عن اسمها في القايمة. */
const EXTRA_TITLES = {
  '/': 'الصفحة الرئيسية',
  '/login': 'تسجيل الدخول',
  '/forgot-password': 'نسيت كلمة المرور',
  '/reset-password': 'كلمة مرور جديدة',
  '/confirm-email': 'تأكيد الإيميل',
  '/terms': 'الشروط',
  '/privacy': 'الخصوصية',
  '/security': 'الأمان',
  '/admin/integrity': 'فحص النزاهة',
  '/admin/balloons': 'توزيع البالونات',
  '/team/live': 'متابعة الفريق',
};

/** مسارات بمعرّف في الآخر: العنوان بيدل على نوع الصفحة مش على العنصر. */
const PREFIX_TITLES = [
  ['/problem/', 'مسألة'],
  ['/u/', 'ملف متسابق'],
  ['/submissions/', 'مراجعة تسليم'],
  ['/duel/', 'غرفة تحدي'],
];

const FIXED_TITLES = new Map([
  ...NAV_LINKS.map((link) => [link.to, link.label]),
  ...ADMIN_NAV_LINKS.map((link) => [link.to, link.label]),
  ...Object.entries(EXTRA_TITLES),
]);

/** مسار من غير الشرطة الأخيرة ولا أي query — عشان المقارنة تبقى ثابتة. */
function normalize(pathname) {
  if (typeof pathname !== 'string') return '';
  const clean = pathname.split('?')[0].split('#')[0];
  if (clean.length > 1 && clean.endsWith('/')) return clean.slice(0, -1);
  return clean || '/';
}

/**
 * مفتاح عنوان الصفحة (نص عربي بيتمرّر على t())، أو '' لمسار مش معروف —
 * وساعتها بنسيب عنوان المنصة الأساسي زي ما هو بدل ما نخترع اسم.
 */
export function routeTitleKey(pathname) {
  const path = normalize(pathname);
  const fixed = FIXED_TITLES.get(path);
  if (fixed) return fixed;
  for (const [prefix, label] of PREFIX_TITLES) {
    if (path.startsWith(prefix) && path.length > prefix.length) return label;
  }
  return '';
}

export const SITE_SUFFIX = 'ICPC Hub';

/** عنوان التاب النهائي: «اسم الصفحة · ICPC Hub»، أو null لو مفيش اسم. */
export function pageTitle(titleKey, translate = (text) => text) {
  if (!titleKey) return null;
  return `${translate(titleKey)} · ${SITE_SUFFIX}`;
}
