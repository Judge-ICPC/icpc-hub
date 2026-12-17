/**
 * وسوم Codeforces → مواضيع المنصة، ولينك بنك المسائل.
 *
 * اللينك ده بيتستخدم في «تحليل ما بعد المسابقة»: الطالب بيدوس على مسألة
 * فاتته، فيروح البنك مفلتر على نفس الموضوع والمستوى.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { bankLink, suggestedLevel, topicsForTags } from './cfTags.js';
import { readFilters, ALL } from './bankFilter.js';

const paramsOf = (link) => new URLSearchParams(link.split('?')[1] ?? '');

test('الوسوم بتتحوّل لموضوع المنصة، وأول وسم معروف هو الأساسي', () => {
  assert.deepEqual(topicsForTags(['dp', 'greedy']), ['DP', 'Greedy']);
  assert.deepEqual(topicsForTags(['implementation']), ['Implementation']);
  assert.deepEqual(topicsForTags(['وسم-مش-معروف']), []);
  assert.deepEqual(topicsForTags([]), []);
});

test('المستوى المقترح من حرف المسألة', () => {
  assert.equal(suggestedLevel('A'), 'Easy');
  assert.equal(suggestedLevel('b'), 'Easy');
  assert.equal(suggestedLevel('C'), 'Medium');
  assert.equal(suggestedLevel('D'), 'Medium');
  assert.equal(suggestedLevel('E'), 'Hard');
  assert.equal(suggestedLevel('F2'), 'Hard');
});

test('لينك البنك بيفتح بنفس الموضوع والمستوى اللي الصفحة بتقراه', () => {
  // الباج اللي الاختبار ده بيحرسه: اللينك كان بيكتب ?difficulty= والصفحة
  // بتقرا ?level= — فالمستوى كان بيضيع من غير ما حد ياخد باله.
  const link = bankLink('DP', 'Hard');
  assert.equal(link, '/problems?topic=DP&level=Hard');
  const filters = readFilters(paramsOf(link));
  assert.equal(filters.topic, 'DP');
  assert.equal(filters.difficulty, 'Hard');
});

test('لينك من غير موضوع أو مستوى', () => {
  assert.equal(bankLink(null, null), '/problems');
  assert.equal(readFilters(paramsOf(bankLink(null, null))).difficulty, ALL);
  assert.equal(readFilters(paramsOf(bankLink('Graphs', null))).topic, 'Graphs');
  assert.equal(readFilters(paramsOf(bankLink('Graphs', null))).difficulty, ALL);
});
