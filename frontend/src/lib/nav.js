/**
 * روابط التنقّل الأساسية — مصدر واحد للسايدبار (سطح المكتب) وقائمة الموبايل،
 * عشان أي رابط يتضاف أو يتشال يظهر في الاتنين مع بعض.
 *
 * الملف ده من غير JSX عن قصد: الاختبارات بتستورد منه مباشرة.
 */
export const NAV_LINKS = [
  // التدريب
  { to: '/start', label: 'ابدأ من هنا', icon: 'bolt', group: 'التدريب' },
  { to: '/problems', label: 'بنك المسائل', icon: 'grid', group: 'التدريب' },
  { to: '/saved', label: 'المحفوظة', icon: 'star', group: 'التدريب' },
  { to: '/tools', label: 'الأدوات', icon: 'tools', group: 'التدريب' },
  { to: '/cf-lab', label: 'مختبر Codeforces', icon: 'target', group: 'التدريب' },
  { to: '/path', label: 'مسار التعلّم', icon: 'target', group: 'التدريب' },
  { to: '/review', label: 'مراجعة اليوم', icon: 'repeat', group: 'التدريب' },
  { to: '/skills', label: 'خريطة المهارات', icon: 'target', group: 'التدريب' },

  // المسابقات
  { to: '/contest', label: 'المحاكاة الحية', icon: 'trophy', group: 'المسابقات' },
  { to: '/practice', label: 'محاكاة تدريبية', icon: 'bolt', group: 'المسابقات' },
  { to: '/duel', label: 'تحدي مباشر', icon: 'bolt', group: 'المسابقات' },
  { to: '/leaderboard', label: 'الترتيب العام', icon: 'trophy', group: 'المسابقات' },

  // الفريق
  { to: '/coach', label: 'لوحة المدرب', icon: 'users', group: 'الفريق' },
  { to: '/team-mode', label: 'وضع الفريق', icon: 'trophy', group: 'الفريق' },
  { to: '/team', label: 'تدريب الفريق', icon: 'users', group: 'الفريق' },
  { to: '/post-mortem', label: 'تحليل بعد المسابقة', icon: 'clock', group: 'الفريق' },
  { to: '/cf-postmortem', label: 'تحليل Codeforces', icon: 'trophy', group: 'الفريق' },

  // الحساب
  { to: '/submissions', label: 'سجل التسليمات', icon: 'clock', group: 'الحساب' },
  { to: '/community', label: 'المجتمع', icon: 'send', group: 'الحساب' },
  { to: '/numbers', label: 'أرقام المنصة', icon: 'grid', group: 'الحساب' },
  { to: '/developers', label: 'المطورون', icon: 'users', group: 'الحساب' },
  { to: '/profile', label: 'ملفي الشخصي', icon: 'user', group: 'الحساب' },
];

/**
 * روابط الأدمن — بتظهر بس لو الدور admin. منفصلة عن NAV_LINKS عشان
 * السايدبار وقائمة الموبايل يفضلوا مصدر واحد، وعشان الاختبار يتأكد
 * إنها مسارات حقيقية في الراوتر.
 */
export const ADMIN_NAV_LINKS = [{ to: '/admin', label: 'لوحة الإدارة', icon: 'shield', group: 'الإدارة' }];

/** صفحات محتاجة تسجيل دخول — مش بتظهر للزائر أصلًا في التنقّل. */
const AUTH_ONLY_PATHS = [
  '/coach', '/community', '/submissions', '/profile', '/practice', '/path',
  '/review', '/skills', '/team-mode', '/cf-lab',
];

/**
 * روابط التنقّل للدور الحالي (التنقّل بيتكيّف مع الصلاحية، مش بس بيخفي):
 *   • زائر: الصفحات العامة بس.
 *   • طالب: كل روابط الطالب، و/coach عنده اسمه «فريقي» — الطالب هو اللي
 *     بيعمل فريقه وبيوزّع كود الدعوة، مش المدرب بس.
 *   • مدرب: كل روابط الطالب + لوحة المدرب.
 *   • أدمن: الكل + لوحة الإدارة.
 * الحماية الحقيقية في السيرفر — دي بس بتخفي وجهات مش متاحة.
 */
export function navLinksFor(role, { coachPending = false } = {}) {
  let links = NAV_LINKS;
  if (!role) links = links.filter((l) => !AUTH_ONLY_PATHS.includes(l.to));
  else if (role === 'student') {
    links = links.map((l) => (l.to === '/coach' ? { ...l, label: 'فريقي' } : l));
  }
  if (coachPending && role) {
    links = links.map((l) => (l.to === '/coach' ? { ...l, badge: 'طلب معلّق' } : l));
  }
  return role === 'admin' ? [...links, ...ADMIN_NAV_LINKS] : links;
}

/** تجميع الروابط حسب القسم بترتيب ظهورها للعرض في السايدبار وقائمة الموبايل. */
export function groupNavLinks(links) {
  const groups = [];
  const byName = new Map();
  for (const link of links) {
    const group = link.group || 'المنصة';
    let bucket = byName.get(group);
    if (!bucket) {
      bucket = { group, items: [] };
      byName.set(group, bucket);
      groups.push(bucket);
    }
    bucket.items.push(link);
  }
  return groups;
}

export function isNavActive(to, pathname) {
  if (pathname === to) return true;
  if (to === '/problems') return pathname.startsWith('/problem/');
  return false;
}
