/**
 * فلترة بنك المسائل — منطق نقي (بدون React) عشان يتختبر لوحده.
 *
 * الفلاتر بتتجمع مع بعض (موضوع + مستوى + حالة الحل + كلمة بحث)، والترتيب
 * بيتطبق بعد الفلترة، والنتيجة ثابتة: نفس الفلاتر = نفس الترتيب.
 */

export const ALL = 'الكل';
export const STATUSES = ['all', 'solved', 'unsolved'];
export const SORTS = ['default', 'rate', 'rate-asc', 'hard'];
// عدد المسائل في الصفحة: البنك فيه أكتر من ألف مسألة، والطالب بيختار.
export const PAGE_SIZES = [24, 48, 96];
export const DEFAULT_PAGE_SIZE = 24;

const DIFF_ORDER = { Easy: 0, Medium: 1, Hard: 2 };

export function normalizeQuery(query) {
  return String(query ?? '')
    .trim()
    .toLowerCase();
}

/** نص البحث بيغطي العنوان العربي، الاسم الإنجليزي، الموضوع، والتاجات. */
export function haystack(problem) {
  return [problem?.title, problem?.en, problem?.topic, ...(problem?.tags ?? [])]
    .filter((part) => part !== null && part !== undefined && String(part).length > 0)
    .map((part) => String(part).toLowerCase());
}

export function matchesFilters(problem, filters = {}) {
  if (!problem) return false;
  const { topic = ALL, difficulty = ALL, status = 'all', query = '' } = filters;

  if (topic && topic !== ALL && problem.topic !== topic) return false;
  if (difficulty && difficulty !== ALL && problem.difficulty !== difficulty) return false;
  if (status === 'solved' && !problem.solved) return false;
  if (status === 'unsolved' && problem.solved) return false;

  const q = normalizeQuery(query);
  if (!q) return true;
  return haystack(problem).some((part) => part.includes(q));
}

/**
 * مقارنة نسب الحل: المسائل اللي لسه محدش جرّبها (null) بتروح الآخر في
 * الاتجاهين — مش «أسهل» ومش «أصعب»، هي ببساطة مش معروفة.
 */
function byRate(a, b, direction) {
  const left = typeof a.solveRate === 'number' ? a.solveRate : null;
  const right = typeof b.solveRate === 'number' ? b.solveRate : null;
  if (left === null && right === null) return 0;
  if (left === null) return 1;
  if (right === null) return -1;
  return direction * (left - right);
}

export function sortProblems(list, sort = 'default') {
  if (sort === 'rate') return [...list].sort((a, b) => byRate(a, b, -1));
  if (sort === 'rate-asc') return [...list].sort((a, b) => byRate(a, b, 1));
  if (sort === 'hard') {
    return [...list].sort(
      (a, b) => (DIFF_ORDER[b.difficulty] ?? 0) - (DIFF_ORDER[a.difficulty] ?? 0),
    );
  }
  return list;
}

export function filterProblems(items, filters = {}) {
  const matched = (items ?? []).filter((problem) => matchesFilters(problem, filters));
  return sortProblems(matched, filters.sort);
}

/** عدد المسائل لكل قيمة في عمود معين — بيتحط جنب الـ chip. */
export function countsBy(items, key) {
  const out = {};
  for (const item of items ?? []) {
    const value = item?.[key];
    if (value === undefined || value === null) continue;
    out[value] = (out[value] ?? 0) + 1;
  }
  return out;
}

export function countStatuses(items) {
  let solved = 0;
  for (const item of items ?? []) if (item?.solved) solved += 1;
  return { all: (items ?? []).length, solved, unsolved: (items ?? []).length - solved };
}

/** كام فلتر مشترك؟ عشان نعرض زرار "امسح الفلاتر" بس لما يبقى فيه حاجة نشيلها. */
export function activeFilterCount(filters = {}) {
  let count = 0;
  if (filters.topic && filters.topic !== ALL) count += 1;
  if (filters.difficulty && filters.difficulty !== ALL) count += 1;
  if (filters.status && filters.status !== 'all') count += 1;
  if (normalizeQuery(filters.query)) count += 1;
  return count;
}

/**
 * الفلاتر في الرابط (?topic=&level=&status=&q=&sort=) عشان الطالب يقدر
 * يبعت رابط الفلتر لزميله، والقيم الافتراضية مش بتتحط في الرابط.
 */
export function readFilters(searchParams) {
  const get = (name) => {
    if (!searchParams) return '';
    if (typeof searchParams.get === 'function') return searchParams.get(name) ?? '';
    return searchParams[name] ?? '';
  };
  const status = get('status');
  const sort = get('sort');
  const per = Number(get('per'));
  return {
    topic: get('topic') || ALL,
    difficulty: get('level') || ALL,
    status: STATUSES.includes(status) ? status : 'all',
    query: get('q') || '',
    sort: SORTS.includes(sort) ? sort : 'default',
    per: PAGE_SIZES.includes(per) ? per : DEFAULT_PAGE_SIZE,
  };
}

export function writeFilters(filters = {}) {
  const out = {};
  if (filters.topic && filters.topic !== ALL) out.topic = filters.topic;
  if (filters.difficulty && filters.difficulty !== ALL) out.level = filters.difficulty;
  if (filters.status && filters.status !== 'all') out.status = filters.status;
  const q = normalizeQuery(filters.query);
  if (q) out.q = String(filters.query).trim();
  if (filters.sort && filters.sort !== 'default') out.sort = filters.sort;
  const per = Number(filters.per);
  if (PAGE_SIZES.includes(per) && per !== DEFAULT_PAGE_SIZE) out.per = String(per);
  return out;
}

export function clearFilters() {
  // per مش فلتر بحث، لكنه جزء من نفس الحالة: «شيل الفلاتر» بيرجّع حجم الصفحة
  // الافتراضي كمان عشان الحالة تبقى متوقعة.
  return { topic: ALL, difficulty: ALL, status: 'all', query: '', sort: 'default', per: DEFAULT_PAGE_SIZE };
}

/**
 * نطاق المعروض في عدّاد البنك: «بتشوف X–Y من N مسألة».
 *
 * الباج اللي بتقفله: العدّاد كان بيقول إجمالي **كل** البنك (١٠٤٨) حتى وانت
 * بتبحث أو بتحط فلتر، فطالب بيدوّر على «graph» ويطلع له ٩٠ مسألة بيقرا
 * «من ١٠٤٨ مسألة» ويفتكر إن الفلتر مش شغال. الإجمالي الصح هو عدد المطابق.
 */
export function visibleRange({ filteredCount = 0, page = 1, pageSize = 24 } = {}) {
  const total = Math.max(0, Number(filteredCount) || 0);
  const size = Math.max(1, Number(pageSize) || 24);
  const pageCount = Math.max(1, Math.ceil(total / size));
  const safePage = Math.min(Math.max(1, Number(page) || 1), pageCount);
  if (!total) return { start: 0, end: 0, total: 0 };
  return {
    start: (safePage - 1) * size + 1,
    end: Math.min(safePage * size, total),
    total,
  };
}

/**
 * إظهار شريط الترقيم/العدّاد في بنك المسائل.
 *
 * بيختفي وقت التحميل، ووقت الخطأ من غير بيانات (الفلتر بيبقى صفر لأن
 * `items` فاضية)، ووقت مفيش نتايج أصلًا — «0–0 من 0 مسألة» خدعة بصرية
 * مالهاش لازمة جنب كارت الخطأ/الفراغ. ولو فيه بيانات قديمة شغالة
 * وريلود فشل، الشريط بيبقى ظاهر لأن الجريد نفسه ظاهر وشغال.
 * ملحوظة: لازم conditional render في JSX، مش `hidden` — لأن
 * `.pager { display: flex }` بيغلب قاعدة الـ UA بتاعة `[hidden]`.
 */
export function shouldShowPager({ loading = false, filteredCount = 0 } = {}) {
  return !loading && Number(filteredCount) > 0;
}
