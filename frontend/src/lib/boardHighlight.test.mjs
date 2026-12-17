import test from 'node:test';
import assert from 'node:assert/strict';

import { isMyBoardRow, markMyRow } from './boardHighlight.js';

test('صف المستخدم بيتعلّم بمعرّفه مش باسمه', () => {
  const rows = [
    { user_id: 'u1', handle: 'moataz' },
    { user_id: 'u2', handle: 'moataz' },
  ];
  const marked = markMyRow(rows, { userId: 'u2' });
  assert.deepEqual(marked.map((r) => r.isMe), [false, true]);
  assert.equal(marked[1].handle, 'moataz', 'الاسم المتكرر مش معيار');
});

test('من غير جلسة مفيش صف متعلّم', () => {
  assert.equal(isMyBoardRow({ user_id: 'u1' }, {}), false);
  assert.equal(isMyBoardRow({ user_id: 'u1' }, { userId: null }), false);
  assert.equal(isMyBoardRow(null, { userId: 'u1' }), false);
  assert.deepEqual(markMyRow([], { userId: 'u1' }), []);
});
