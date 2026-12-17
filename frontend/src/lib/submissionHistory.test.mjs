/**
 * أرقام سجل التسليمات لازم تقول الحقيقة لما السجل أطول من الصفحة.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  contestParamFromSearch,
  emptyHistoryHint,
  historyState,
  judgeOutput,
  pendingCount,
  recheckCandidates,
  problemParamFromSearch,
  refreshDelayMs,
  searchSubmissions,
  submissionBucket,
  HISTORY_PAGE,
} from './submissionHistory.js';

test('سجل أقل من صفحة: مفيش «عرض المزيد» والأرقام هي السجل كله', () => {
  const s = historyState({ shown: 40, accepted: 10, total: 40 });
  assert.equal(s.total, 40);
  assert.equal(s.hasMore, false);
  assert.equal(s.acceptanceOfShown, 25);
});

test('سجل أطول من صفحة: بيقول إن فيه أقدم + أوفست الصح', () => {
  const s = historyState({ shown: 100, accepted: 30, total: 234 });
  assert.equal(s.total, 234);
  assert.equal(s.hasMore, true);
  assert.equal(s.nextOffset, 100);
  assert.equal(s.acceptanceOfShown, 30);
});

test('الإجمالي المجهول أو الأقل من المعروض مايخليش الأرقام تكدب', () => {
  assert.equal(historyState({ shown: 100, accepted: 5, total: null }).total, 100);
  assert.equal(historyState({ shown: 100, accepted: 5, total: 40 }).total, 100);
  assert.equal(historyState({ shown: 100, accepted: 5 }).hasMore, false);
});

test('سجل فاضي: صفر من غير قسمة على صفر', () => {
  const s = historyState({ shown: 0, accepted: 0, total: 0 });
  assert.equal(s.acceptanceOfShown, 0);
  assert.equal(s.hasMore, false);
});

test('المقبول مايتعداش المعروض، والسالب بيترجع صفر', () => {
  assert.equal(historyState({ shown: 10, accepted: 99, total: 10 }).acceptanceOfShown, 100);
  assert.equal(historyState({ shown: -5, accepted: -2, total: 10 }).shown, 0);
});

test('pageSize الافتراضي = سقف الـAPI', () => {
  assert.equal(HISTORY_PAGE, 100);
  assert.equal(historyState({}).pageSize, HISTORY_PAGE);
});

test('فلتر «مرفوض» مايضمّش اللي لسه بيتصحح ولا التصحيح المش متاح', () => {
  assert.equal(submissionBucket('accepted'), 'accepted');
  for (const v of ['wrong_answer', 'time_limit', 'memory_limit', 'runtime_error', 'compilation_error']) {
    assert.equal(submissionBucket(v), 'failed', v);
  }
  for (const v of ['pending', 'internal_error']) {
    assert.equal(submissionBucket(v), 'unjudged', v);
  }
  // حكم جديد من الباك إند يتعامل كفشل (الأحفظ) مش يختفي من الفلترين
  assert.equal(submissionBucket('something_new'), 'failed');
});


// ---- فلتر المسألة من الرابط ----

test('problemParamFromSearch بياخد الـUUID الصح', () => {
  const id = '11111111-1111-4111-8111-111111111111';
  assert.equal(problemParamFromSearch(`?problem=${id}`), id);
  assert.equal(problemParamFromSearch(`?x=1&problem=${id.toUpperCase()}`), id);
});

test('problemParamFromSearch بيطنّش أي حاجة مش UUID', () => {
  assert.equal(problemParamFromSearch(''), null);
  assert.equal(problemParamFromSearch('?problem='), null);
  assert.equal(problemParamFromSearch('?problem=b2-dp-knapsack'), null);
  assert.equal(problemParamFromSearch("?problem=1' or 1=1"), null);
  assert.equal(problemParamFromSearch(null), null);
});

test('الرسالة الفاضية بتفرق بين تاب فاضي وسجل فاضي وفلتر مسألة', () => {
  assert.deepEqual(emptyHistoryHint({ total: 0 }), { kind: 'fresh', total: 0 });
  assert.deepEqual(emptyHistoryHint({ total: 0, problemFiltered: true }), { kind: 'problem', total: 0 });
  assert.deepEqual(emptyHistoryHint({ total: 7, filter: 'accepted' }), { kind: 'other-tabs', total: 7 });
  // الفلتر على مسألة واحدة بيغلب: الطالب شايف محاولات مسألة واحدة بس.
  assert.deepEqual(emptyHistoryHint({ total: 3, problemFiltered: true }), { kind: 'problem', total: 3 });
  assert.deepEqual(emptyHistoryHint({ total: 2, filter: 'all' }), { kind: 'fresh', total: 2 });
});

test('التسليمات اللي لسه بتتصحح بتتعد وتتحدث لوحدها لحد حد معقول', () => {
  const rows = [{ verdict: 'pending' }, { verdict: 'accepted' }, { verdict: 'pending' }, null];
  assert.equal(pendingCount(rows), 2);
  assert.equal(pendingCount([]), 0);

  assert.equal(refreshDelayMs({ pending: 0 }), null, 'مفيش حاجة بتتصحح: مفيش تحديث');
  assert.equal(refreshDelayMs({ pending: 1, ticks: 0 }), 3000);
  assert.equal(refreshDelayMs({ pending: 2, ticks: 5 }), 6000, 'بعد شوية بنبطّئ');
  assert.equal(refreshDelayMs({ pending: 1, ticks: 12 }), null, 'بعد الحد بنسيبها للزرار');
  assert.equal(refreshDelayMs({ pending: 1, ticks: 13 }), null);
});

test('بنطلب إعادة تصحيح مرة واحدة لكل تسليم معلّق', () => {
  const rows = [
    { id: 'a', verdict: 'pending' },
    { id: 'b', verdict: 'accepted' },
    { id: 'c', verdict: 'pending' },
    { verdict: 'pending' },
  ];
  assert.deepEqual(recheckCandidates(rows), ['a', 'c']);
  assert.deepEqual(recheckCandidates(rows, { asked: new Set(['a']) }), ['c']);
  assert.deepEqual(recheckCandidates(rows, { asked: new Set(['a', 'c']) }), []);
  assert.deepEqual(recheckCandidates([]), []);
});

test('تفاصيل الحكم بتجيب رسالة المترجم والتستات اللي فشلت', () => {
  assert.deepEqual(judgeOutput(null), { compile: null, failures: [], hasOutput: false });
  assert.equal(judgeOutput({ compile_output: '   ' }).hasOutput, false);

  const row = {
    compile_output: 'error: expected ;',
    test_summary: [
      { index: 1, status: 'pass' },
      { index: 2, status: 'wrong_answer', is_sample: true, expected_preview: '4', actual_preview: '5', diff_index: 0 },
      { index: 3, status: 'time_limit', is_sample: false },
      null,
    ],
  };
  const out = judgeOutput(row);
  assert.equal(out.compile, 'error: expected ;');
  assert.equal(out.failures.length, 2);
  assert.deepEqual(out.failures[0], {
    index: 2,
    status: 'wrong_answer',
    sample: true,
    expected: '4',
    actual: '5',
    diffIndex: 0,
  });
  assert.equal(out.failures[1].expected, null);
  assert.equal(out.hasOutput, true);

  const many = judgeOutput({ test_summary: Array.from({ length: 9 }, (_, i) => ({ index: i, status: 'wrong_answer' })) });
  assert.equal(many.failures.length, 5, 'أول خمسة بس');
});

test('فلتر المسابقة في رابط السجل بيتقبل لو شكله UUID', () => {
  const id = 'b955a101-10ba-4695-872d-78145513d77c';
  assert.equal(contestParamFromSearch(`?contest=${id.toUpperCase()}`), id);
  assert.equal(contestParamFromSearch('?contest=abc'), null);
  assert.equal(contestParamFromSearch('?contest='), null);
  assert.equal(contestParamFromSearch(''), null);
  assert.equal(contestParamFromSearch('?problem=' + id), null, 'بارامتر تاني مايتحسبش');
});

test('البحث في السجل: العنوان والـslug والحكم', () => {
  const rows = [
    { id: '1', title: 'مجموع عددين', slug: 'sum-two', verdict: 'مقبول', lang: 'C++17' },
    { id: '2', title: 'أقصر مسار', slug: 'shortest-path', verdict: 'مرفوض', lang: 'Python 3' },
    { id: '3', title: 'حقيبة الظهر', slug: 'knapsack', verdict: 'Accepted', lang: 'Java 17' },
  ];
  assert.deepEqual(searchSubmissions(rows, 'مسار').map((r) => r.id), ['2']);
  assert.deepEqual(searchSubmissions(rows, 'KNAP').map((r) => r.id), ['3']);
  assert.deepEqual(searchSubmissions(rows, 'مرفوض').map((r) => r.id), ['2']);
  assert.deepEqual(searchSubmissions(rows, '  python ').map((r) => r.id), ['2']);
  // بحث فاضي = كل الصفوف، والمسافات لوحدها مش بحث.
  assert.equal(searchSubmissions(rows, '').length, 3);
  assert.equal(searchSubmissions(rows, '   ').length, 3);
  assert.deepEqual(searchSubmissions(rows, 'مفيش'), []);
  assert.deepEqual(searchSubmissions(null, 'x'), []);
});

test('البحث بيلاقي الحكم بالإنجليزي كمان مش بالعربي بس', () => {
  const rows = [
    { id: '1', title: 'Two Sum', slug: 'two-sum', verdict: 'مقبول', verdictCode: 'accepted', lang: 'C++17' },
    { id: '2', title: 'أقصر مسار', slug: 'shortest-path', verdict: 'جواب غلط', verdictCode: 'wrong_answer', lang: 'Python 3' },
  ];
  assert.deepEqual(searchSubmissions(rows, 'wrong answer').map((r) => r.id), ['2']);
  assert.deepEqual(searchSubmissions(rows, 'wrong_answer').map((r) => r.id), ['2']);
  assert.deepEqual(searchSubmissions(rows, 'accepted').map((r) => r.id), ['1']);
  assert.deepEqual(searchSubmissions(rows, 'جواب غلط').map((r) => r.id), ['2']);
});
