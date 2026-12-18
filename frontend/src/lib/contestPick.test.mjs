import test from 'node:test';
import assert from 'node:assert/strict';
import { pickContest, contestSlugFromSearch } from './contestPick.js';

const NOW = Date.parse('2026-12-17T00:00:00Z');
const contest = (slug, startHours, endHours) => ({
  slug,
  start_time: new Date(NOW + startHours * 3600_000).toISOString(),
  end_time: new Date(NOW + endHours * 3600_000).toISOString(),
});

const finished = contest('finished', -48, -45);
const active = contest('active', -1, 2);
const soon = contest('soon', 1, 4);
const later = contest('later', 30, 33);

test('مفيش مسابقات = null', () => {
  assert.equal(pickContest([], NOW), null);
  assert.equal(pickContest(null, NOW), null);
  assert.equal(pickContest(undefined, NOW), null);
});

test('المسابقة الجارية بتغلب الجاية والقديمة', () => {
  assert.equal(pickContest([finished, soon, active, later], NOW).slug, 'active');
});

test('من غير جارية: أقرب مسابقة جاية هي اللي بتتفتح مش القديمة', () => {
  assert.equal(pickContest([finished, later, soon], NOW).slug, 'soon');
});

test('كلهم خلصوا: أول مسابقة في القايمة', () => {
  assert.equal(pickContest([finished, contest('older', -100, -99)], NOW).slug, 'finished');
});

test('اختيار الطالب بيغلب أي ترتيب تاني', () => {
  assert.equal(pickContest([finished, soon, active], NOW, 'later').slug, 'active');
  assert.equal(pickContest([finished, soon, active], NOW, 'finished').slug, 'finished');
});

test('اختيار مش موجود في القايمة بيرجع للترتيب العادي', () => {
  assert.equal(pickContest([finished, soon], NOW, 'ghost').slug, 'soon');
});

test('تواريخ غلط أو ناقصة ما بتكسرش الاختيار', () => {
  const broken = { slug: 'broken', start_time: 'مش تاريخ', end_time: null };
  assert.equal(pickContest([broken, soon], NOW).slug, 'soon');
  assert.equal(pickContest([broken], NOW).slug, 'broken');
});

test('بيشتغل مع أسماء الحقول اللي الصفحة بتستخدمها بعد التحويل', () => {
  const camel = {
    slug: 'camel',
    startAt: new Date(NOW + 2 * 3600_000).toISOString(),
    endAt: new Date(NOW + 5 * 3600_000).toISOString(),
  };
  assert.equal(pickContest([finished, camel], NOW).slug, 'camel');
});

test('عناصر مش أوبجكت بتتطنّش', () => {
  assert.equal(pickContest([null, 'x', soon], NOW).slug, 'soon');
});

test('لينك المسابقة: ?contest=<slug> بيتقرأ صح والقيم الفاضية بتتجاهل', () => {
  assert.equal(contestSlugFromSearch('?contest=cairo-trial-3'), 'cairo-trial-3');
  assert.equal(contestSlugFromSearch('contest=cairo-trial-3&x=1'), 'cairo-trial-3');
  assert.equal(contestSlugFromSearch('?contest=%20cairo%20'), 'cairo');
  assert.equal(contestSlugFromSearch('?contest='), null);
  assert.equal(contestSlugFromSearch('?contest=%20%20'), null);
  assert.equal(contestSlugFromSearch(''), null);
  assert.equal(contestSlugFromSearch(null), null);
  assert.equal(contestSlugFromSearch(undefined), null);
  assert.equal(contestSlugFromSearch(new URLSearchParams('contest=abc')), 'abc');
  assert.equal(contestSlugFromSearch(new URLSearchParams('')), null);
});
