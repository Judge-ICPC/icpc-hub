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
