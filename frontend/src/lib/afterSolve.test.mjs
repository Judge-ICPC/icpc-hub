import test from 'node:test';
import assert from 'node:assert/strict';
import { showRankAfterSolve } from './afterSolve.js';

test('Accepted بره مسابقة: لينك الترتيب بيظهر', () => {
  assert.equal(showRankAfterSolve({ label: 'Accepted', inContest: false }), true);
  assert.equal(showRankAfterSolve({ label: 'Accepted' }), true);
});

test('جوه مسابقة: لينك لوحة المسابقة كفاية، مش بنزوّد واحد تاني', () => {
  assert.equal(showRankAfterSolve({ label: 'Accepted', inContest: true }), false);
});

test('حكم مش Accepted: مفيش لينك ترتيب', () => {
  for (const label of ['Wrong Answer', 'Time Limit', 'Runtime Error', 'Compilation Error', 'Pending']) {
    assert.equal(showRankAfterSolve({ label, inContest: false }), false);
  }
});

test('من غير بيانات: مفيش لينك بدل ما نكسر الصفحة', () => {
  assert.equal(showRankAfterSolve(), false);
  assert.equal(showRankAfterSolve({}), false);
  assert.equal(showRankAfterSolve(null), false);
});
