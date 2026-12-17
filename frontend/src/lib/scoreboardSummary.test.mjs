import test from 'node:test';
import assert from 'node:assert/strict';

import { myRowSummary } from './scoreboardSummary.js';

test('ملخص صف المستخدم في الترتيب', () => {
  const rows = [
    { rank: 1, me: false, solved: 4, penalty: 300 },
    { rank: 2, me: true, solved: 3, penalty: 250 },
    { rank: 3, me: false, solved: 2, penalty: 100 },
  ];
  assert.deepEqual(myRowSummary(rows), { rank: 2, total: 3, solved: 3, penalty: 250 });
});

test('من غير صف للمستخدم مفيش ملخص', () => {
  assert.equal(myRowSummary([]), null);
  assert.equal(myRowSummary([{ rank: 1, me: false }]), null);
  assert.equal(myRowSummary(undefined), null);
});
