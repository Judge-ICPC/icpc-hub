import test from 'node:test';
import assert from 'node:assert/strict';
import { attemptSummary, latestSubmission } from './attemptSummary.js';

const at = (iso) => ({ created_at: iso });

test('ملخّص فاضي لما مفيش محاولات', () => {
  assert.deepEqual(attemptSummary([]), { count: 0, accepted: false, lastVerdict: null, lastAt: null });
  assert.deepEqual(attemptSummary(null), { count: 0, accepted: false, lastVerdict: null, lastAt: null });
  assert.equal(latestSubmission([]), null);
});

test('آخر محاولة هي الأحدث بالتاريخ مش أول صف', () => {
  const rows = [
    { id: '1', verdict: 'wrong_answer', created_at: '2026-12-17T10:00:00Z' },
    { id: '2', verdict: 'accepted', created_at: '2026-12-17T12:00:00Z' },
    { id: '3', verdict: 'time_limit', created_at: '2026-12-17T11:00:00Z' },
  ];
  assert.equal(latestSubmission(rows).id, '2');
  const summary = attemptSummary(rows);
  assert.equal(summary.count, 3);
  assert.equal(summary.accepted, true);
  assert.equal(summary.lastVerdict, 'accepted');
  assert.equal(summary.lastAt, '2026-12-17T12:00:00Z');
});

test('من غير حل مقبول ولا تواريخ', () => {
  const summary = attemptSummary([{ verdict: 'wrong_answer' }, { verdict: 'compile_error' }]);
  assert.equal(summary.count, 2);
  assert.equal(summary.accepted, false);
  assert.equal(summary.lastVerdict, 'wrong_answer');
  assert.equal(summary.lastAt, null);
});
