import test from 'node:test';
import assert from 'node:assert/strict';
import { reportViewState } from './reportState.js';

test('من غير مسابقة مختارة: رسالة «اختار مسابقة»', () => {
  assert.equal(reportViewState({}), 'no_contest');
  assert.equal(reportViewState({ hasContest: false, loading: true }), 'no_contest');
});

test('مسابقة مختارة والطلب فشل: خطأ ظاهر مش صفحة فاضية', () => {
  assert.equal(reportViewState({ hasContest: true, error: 'فشل' }), 'error');
  // حتى لو فيه تقرير قديم، الخطأ بيظهر (مع التقرير القديم)
  assert.equal(reportViewState({ hasContest: true, hasReport: true, error: 'فشل' }), 'error');
});

test('أول تحميل: حالة تحميل', () => {
  assert.equal(reportViewState({ hasContest: true, loading: true }), 'loading');
});

test('تقرير موجود: نعرضه', () => {
  assert.equal(reportViewState({ hasContest: true, hasReport: true }), 'report');
  assert.equal(reportViewState({ hasContest: true, hasReport: true, loading: true }), 'report');
});

test('مسابقة مختارة وخلص التحميل من غير تقرير ومن غير خطأ: «مفيش تقرير»', () => {
  assert.equal(reportViewState({ hasContest: true }), 'empty');
});
