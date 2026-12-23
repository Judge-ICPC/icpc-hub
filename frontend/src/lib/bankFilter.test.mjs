import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ALL,
  activeFilterCount,
  clearFilters,
  countStatuses,
  countsBy,
  filterProblems,
  matchesFilters,
  readFilters,
  sortProblems,
  writeFilters,
} from './bankFilter.js';

/**
 * فلترة البنك — القواعد: الفلاتر بتتجمع، البحث بيغطي العربي والإنجليزي
 * والتاجات، الترتيب بعد الفلترة، والرابط بيحمل نفس الفلاتر.
 */

const items = [
  { slug: 'a', title: 'جمع نصين', en: 'add-strings', topic: 'Strings', difficulty: 'Easy', tags: ['strings', 'two pointers'], solveRate: 40, solved: true },
  { slug: 'b', title: 'أكبر عدد تدريبات', en: 'max-events', topic: 'Greedy', difficulty: 'Easy', tags: ['greedy'], solveRate: 70, solved: false },
  { slug: 'c', title: 'أقل سعر للكابل', en: 'min-cost', topic: 'Graphs', difficulty: 'Hard', tags: ['graphs', 'mst'], solveRate: 20, solved: false },
  { slug: 'd', title: 'حقيبة DP', en: 'knapsack', topic: 'DP', difficulty: 'Medium', tags: ['dp'], solveRate: 55, solved: true },
];

test('بدون فلاتر بيرجع كل المسائل', () => {
  assert.equal(filterProblems(items, {}).length, 4);
  assert.equal(filterProblems(items, { topic: ALL, difficulty: ALL, status: 'all', query: '' }).length, 4);
});

test('فلتر الموضوع والمستوى بيتجمعوا', () => {
  assert.deepEqual(filterProblems(items, { topic: 'Greedy' }).map((p) => p.slug), ['b']);
  assert.deepEqual(filterProblems(items, { difficulty: 'Easy' }).map((p) => p.slug), ['a', 'b']);
  assert.deepEqual(filterProblems(items, { topic: 'Easy', difficulty: 'Easy' }).map((p) => p.slug), []);
});

test('فلتر الحل بيشتغل في الاتجاهين', () => {
  assert.deepEqual(filterProblems(items, { status: 'solved' }).map((p) => p.slug), ['a', 'd']);
  assert.deepEqual(filterProblems(items, { status: 'unsolved' }).map((p) => p.slug), ['b', 'c']);
});

test('البحث بيغطي العربي والإنجليزي والتاجات وحروف كبيرة وصغيرة', () => {
  assert.deepEqual(filterProblems(items, { query: 'نصين' }).map((p) => p.slug), ['a']);
  assert.deepEqual(filterProblems(items, { query: 'KNAPSACK' }).map((p) => p.slug), ['d']);
  assert.deepEqual(filterProblems(items, { query: 'two pointers' }).map((p) => p.slug), ['a']);
  assert.deepEqual(filterProblems(items, { query: '  mst ' }).map((p) => p.slug), ['c']);
  assert.equal(filterProblems(items, { query: 'مش-موجود' }).length, 0);
});

test('الترتيب بيتطبق بعد الفلترة', () => {
  assert.deepEqual(filterProblems(items, { sort: 'rate' }).map((p) => p.slug), ['b', 'd', 'a', 'c']);
  assert.deepEqual(filterProblems(items, { sort: 'rate-asc' }).map((p) => p.slug), ['c', 'a', 'd', 'b']);
  assert.deepEqual(filterProblems(items, { sort: 'hard', status: 'unsolved' }).map((p) => p.slug), ['c', 'b']);
  assert.deepEqual(sortProblems(items, 'مش-موجود').map((p) => p.slug), ['a', 'b', 'c', 'd']);
});

test('الفلترة مش بتعدل القائمة الأصلية', () => {
  const before = items.map((p) => p.slug);
  filterProblems(items, { sort: 'rate' });
  assert.deepEqual(items.map((p) => p.slug), before);
});

test('العدّادات لكل موضوع ومستوى وحالة', () => {
  assert.deepEqual(countsBy(items, 'difficulty'), { Easy: 2, Hard: 1, Medium: 1 });
  assert.deepEqual(countStatuses(items), { all: 4, solved: 2, unsolved: 2 });
  assert.deepEqual(countStatuses([]), { all: 0, solved: 0, unsolved: 0 });
});

test('عدد الفلاتر الشغالة', () => {
  assert.equal(activeFilterCount(clearFilters()), 0);
  assert.equal(activeFilterCount({ topic: 'DP', difficulty: ALL, status: 'all', query: '  ' }), 1);
  assert.equal(activeFilterCount({ topic: 'DP', difficulty: 'Medium', status: 'solved', query: 'knap' }), 4);
});

test('الفلاتر بتتقرأ وتتكتب في الرابط بنفس الشكل', () => {
  const filters = { topic: 'Graphs', difficulty: 'Hard', status: 'unsolved', query: 'كابل', sort: 'rate', per: 24 };
  const params = writeFilters(filters);
  assert.deepEqual(params, { topic: 'Graphs', level: 'Hard', status: 'unsolved', q: 'كابل', sort: 'rate' });
  assert.deepEqual(readFilters(params), filters);
});

test('عدد المسائل في الصفحة بيتقرا ويتكتب، والافتراضي مش مكتوب في الرابط', () => {
  assert.equal(readFilters(new URLSearchParams('per=48')).per, 48);
  assert.equal(readFilters(new URLSearchParams('per=96')).per, 96);
  assert.equal(writeFilters({ per: 48 }).per, '48');
  // 24 هو الافتراضي فمش بيتكتب (رابط أنضف)، والقيم الغريبة بتترجع للافتراضي.
  assert.equal(writeFilters({ per: 24 }).per, undefined);
  assert.equal(readFilters(new URLSearchParams('per=25')).per, 24);
  assert.equal(readFilters(new URLSearchParams('per=abc')).per, 24);
  assert.equal(readFilters(new URLSearchParams('')).per, 24);
});

test('الرابط الفاضي بيرجع الفلاتر الافتراضية', () => {
  assert.deepEqual(readFilters(null), clearFilters());
  assert.deepEqual(readFilters(new URLSearchParams('')), clearFilters());
  assert.deepEqual(readFilters(new URLSearchParams('status=خربان&sort=xx')), clearFilters());
});

test('matchesFilters بترفض العناصر الفاضية بدل ما تقع', () => {
  assert.equal(matchesFilters(null, {}), false);
  assert.equal(matchesFilters(undefined, { topic: 'DP' }), false);
});

// ---------------------------------------------------------------------------
// المسائل اللي لسه محدش جرّبها (solveRate = null) بتروح الآخر في الاتجاهين،
// مش «أسهل» ومش «أصعب» — قبل كده كانت بتتحول لـ٠ فكانت تتصدّر ترتيب «الأقل
// حلًا» وكأنها أصعب مسائل البنك.
// ---------------------------------------------------------------------------
const withUnknown = [
  { id: 'a', topic: 'DP', difficulty: 'Easy', solveRate: 60, solved: false, title: 'a' },
  { id: 'b', topic: 'DP', difficulty: 'Easy', solveRate: null, solved: false, title: 'b' },
  { id: 'c', topic: 'DP', difficulty: 'Easy', solveRate: 20, solved: false, title: 'c' },
  { id: 'd', topic: 'DP', difficulty: 'Easy', solveRate: null, solved: false, title: 'd' },
];

test('ترتيب rate: المعروف الأول تنازلي، والمجهول في الآخر', () => {
  const ids = sortProblems(withUnknown, 'rate').map((p) => p.id);
  assert.deepEqual(ids, ['a', 'c', 'b', 'd']);
});

test('ترتيب rate-asc: المعروف الأول تصاعدي، والمجهول في الآخر برضه', () => {
  const ids = sortProblems(withUnknown, 'rate-asc').map((p) => p.id);
  assert.deepEqual(ids, ['c', 'a', 'b', 'd']);
});

// ---------------------------------------------------------------------------
// عدّاد البنك كان بيقول إجمالي كل البنك حتى مع فلتر/بحث.
// ---------------------------------------------------------------------------
import { visibleRange, shouldShowPager } from './bankFilter.js';

test('visibleRange: من غير فلتر بيعدّ كل البنك', () => {
  assert.deepEqual(visibleRange({ filteredCount: 1048, page: 1, pageSize: 24 }), { start: 1, end: 24, total: 1048 });
});

test('visibleRange: مع فلتر بيعدّ المطابق بس', () => {
  assert.deepEqual(visibleRange({ filteredCount: 90, page: 1, pageSize: 24 }), { start: 1, end: 24, total: 90 });
  assert.deepEqual(visibleRange({ filteredCount: 90, page: 4, pageSize: 24 }), { start: 73, end: 90, total: 90 });
});

test('visibleRange: مفيش نتايج أو صفحة أكبر من الآخر', () => {
  assert.deepEqual(visibleRange({ filteredCount: 0, page: 3, pageSize: 24 }), { start: 0, end: 0, total: 0 });
  assert.deepEqual(visibleRange({ filteredCount: 30, page: 9, pageSize: 24 }), { start: 25, end: 30, total: 30 });
});

// ---------------------------------------------------------------------------
// شريط الترقيم كان بيظهر «0–0 من 0 مسألة» وقت اللودنج/الأوفلاين/الفراغ
// لأن `hidden={!items.length}` مش شغالة مع `.pager { display: flex }`.
// ---------------------------------------------------------------------------
test('shouldShowPager: بيختفي وقت التحميل حتى لو فيه بيانات قديمة', () => {
  assert.equal(shouldShowPager({ loading: true, filteredCount: 1048 }), false);
  assert.equal(shouldShowPager({ loading: true, filteredCount: 0 }), false);
});

test('shouldShowPager: بيختفي في الفراغ والخطأ من غير بيانات (العدّاد صفر)', () => {
  assert.equal(shouldShowPager({ loading: false, filteredCount: 0 }), false);
  assert.equal(shouldShowPager({}), false);
  assert.equal(shouldShowPager(), false);
});

test('shouldShowPager: بيظهر مع نتايج حقيقية، حتى لو ريلود فشل وبيانات قديمة شغالة', () => {
  assert.equal(shouldShowPager({ loading: false, filteredCount: 1 }), true);
  assert.equal(shouldShowPager({ loading: false, filteredCount: 1048 }), true);
});
