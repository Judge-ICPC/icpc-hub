/**
 * البحث في بنك المسائل لازم يغطي الوسوم كمان.
 *
 * الباج: مربّع البحث في الواجهة بيقول «ابحث بعنوان المسألة أو الوسم»، والـAPI
 * كان بيدوّر في العنوان العربي والإنجليزي بس — فاللي بيكتب «DP» أو «Graphs»
 * (أسماء المواضيع/الوسوم) كان بيرجع فاضي.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { problemSearchOr, SEARCH_FIELDS } from '../src/lib/problemSearch.js';
import { db } from '../src/lib/db.js';

test('problemSearchOr: بيغطي العنوانين + الوسوم', () => {
  const expr = problemSearchOr('DP');
  assert.equal(expr, 'title.ilike.%DP%,title_en.ilike.%DP%,tags.anyilike.%DP%');
  for (const field of SEARCH_FIELDS) assert.ok(expr.includes(`${field}.ilike.%DP%`), field);
});

test('problemSearchOr: بيدوّر بالعربي زي الإنجليزي', () => {
  assert.ok(problemSearchOr('متتالية').includes('title.ilike.%متتالية%'));
});

test('problemSearchOr: مصطلح فاضي أو رموز بس → null (مفيش فلتر)', () => {
  for (const raw of ['', '   ', '%', '_', '%%', null, undefined]) {
    assert.equal(problemSearchOr(raw), null, `"${raw}"`);
  }
});

test('problemSearchOr: بيشيل محارف الـILIKE الخطرة قبل ما توصل للاستعلام', () => {
  const expr = problemSearchOr('100%_done');
  assert.ok(!expr.includes('%_done%'));
  assert.ok(expr.includes('%100 done%'), expr);
});

test('db.or(): بيقبل تعبير البحث كامل من غير ما يرمي', () => {
  assert.doesNotThrow(() => db.from('problems').or(problemSearchOr('Graphs')));
});

test('db.or(): anyilike لسه بيمر على نفس قايمة الأعمدة الآمنة', () => {
  assert.throws(() => db.from('problems').or('tags; DROP TABLE users.anyilike.x'), /unsupported or\(\) fragment/);
});
