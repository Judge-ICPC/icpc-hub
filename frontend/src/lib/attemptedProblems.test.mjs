import test from 'node:test';
import assert from 'node:assert/strict';
import { attemptedProblemIds, filterAttemptedUnsolved, withAttemptedFlag } from './attemptedProblems.js';

test('معرّفات المسائل اللي اتحاولت من التسليمات', () => {
  const ids = attemptedProblemIds([
    { problem_id: 'a' },
    { problem_id: 'a' },
    { problem_id: 'b' },
    { problem_id: null },
    {},
    null,
  ]);
  assert.deepEqual([...ids], ['a', 'b']);
  assert.equal(attemptedProblemIds([]).size, 0);
  assert.equal(attemptedProblemIds(null).size, 0);
});

test('المؤشر على المسائل اللي اتحاولت ولسه محلهاش بس', () => {
  const items = [
    { id: 'a', title: 'أ' },
    { id: 'b', title: 'ب', solved: true },
    { id: 'c', title: 'ج' },
  ];
  const marked = withAttemptedFlag(items, new Set(['a', 'b']));
  assert.deepEqual(marked.map((i) => i.attempted), [true, false, false]);
  assert.equal(marked[1].solved, true);
  // مفيش تغيير في الكائن الأصلي
  assert.equal(items[0].attempted, undefined);
  assert.deepEqual(withAttemptedFlag([], new Set(['a'])), []);
});

test('فلتر «رجّع لمحاولاتي» بيرجّع اللي اتحاول ولسه محلوش بس', () => {
  const items = [
    { id: 'a', attempted: true },
    { id: 'b', attempted: true, solved: true },
    { id: 'c' },
    null,
  ];
  assert.deepEqual(filterAttemptedUnsolved(items).map((i) => i.id), ['a']);
  assert.deepEqual(filterAttemptedUnsolved([]), []);
  assert.deepEqual(filterAttemptedUnsolved(null), []);
});
