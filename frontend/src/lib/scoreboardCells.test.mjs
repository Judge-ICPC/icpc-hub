import test from 'node:test';
import assert from 'node:assert/strict';

import { cellState, cellText } from './scoreboardCells.js';

test('حالة الخلية ونصها في لوحة الترتيب', () => {
  assert.deepEqual(cellState('A', { status: 'solved', attempts: 2, time: '00:45' }), {
    code: 'A',
    kind: 'solved',
    attempts: 2,
    time: '00:45',
  });
  assert.deepEqual(cellState('B', { status: 'tried', attempts: 3 }), {
    code: 'B',
    kind: 'tried',
    attempts: 3,
    time: null,
  });
  assert.equal(cellState('C', undefined).kind, 'untried');
  assert.equal(cellState('D', { status: 'untried', attempts: 0 }).kind, 'untried');

  assert.equal(cellText({ kind: 'solved', time: '01:10' }), '01:10');
  assert.equal(cellText({ kind: 'tried', attempts: 2 }), '−2');
  assert.equal(cellText({ kind: 'untried' }), '—');
});

test('خلية مجمدة أثناء نافذة التجميد بتترسم ? (N)', () => {
  const state = cellState('B', { status: 'untried', attempts: 0, frozen: true, frozenAttempts: 3 });
  assert.equal(state.kind, 'frozen');
  assert.equal(state.frozenAttempts, 3);
  assert.equal(cellText(state), '? (3)');

  // محاولات ظاهرة قبل التجميد + مجمدة بعدها: التجميد بيكسب
  const tried = cellState('A', { status: 'tried', attempts: 2, frozen: true, frozenAttempts: 1 });
  assert.equal(tried.kind, 'frozen');
  assert.equal(cellText(tried), '? (1)');

  // الخلية المحلولة عمرها ما تبقى مجمدة
  assert.equal(
    cellState('A', { status: 'solved', attempts: 1, time: '00:10', frozenAttempts: 2 }).kind,
    'solved',
  );
});
