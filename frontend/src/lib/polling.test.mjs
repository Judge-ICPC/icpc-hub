import test from 'node:test';
import assert from 'node:assert/strict';
import { shouldPollNow } from './polling.js';

test('التاب الظاهر بيكمّل تحديث', () => {
  assert.equal(shouldPollNow({ visibilityState: 'visible' }), true);
});

test('تاب في الخلفية بيوقف التحديث', () => {
  assert.equal(shouldPollNow({ visibilityState: 'hidden' }), false);
});

test('من غير document (SSR/اختبار) بنكمّل', () => {
  assert.equal(shouldPollNow(null), true);
  assert.equal(shouldPollNow({}), true);
});
