import test from 'node:test';
import assert from 'node:assert/strict';

import { boardState } from './boardState.js';

test('اللوحة الموجودة بتغلب أي حالة تانية', () => {
  assert.equal(boardState({ hasBoard: true, errorStatus: 500, signedIn: true }), 'ready');
});

test('401 معناها محتاج تسجيل دخول مش فشل', () => {
  assert.equal(boardState({ hasBoard: false, errorStatus: 401, signedIn: false }), 'guest');
  assert.equal(boardState({ hasBoard: false, errorStatus: 401, signedIn: true }), 'guest');
});

test('أي فشل تاني بيبان كفشل مش كفراغ', () => {
  assert.equal(boardState({ hasBoard: false, errorStatus: 500, signedIn: true }), 'failed');
  assert.equal(boardState({ hasBoard: false, errorStatus: 503, signedIn: false }), 'failed');
  assert.equal(boardState({ hasBoard: false, errorStatus: null, signedIn: true }), 'failed');
  assert.equal(boardState({ hasBoard: false, errorStatus: null, signedIn: false }), 'guest');
  assert.equal(boardState(), 'guest');
});
