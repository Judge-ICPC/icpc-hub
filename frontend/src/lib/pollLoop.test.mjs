import test from 'node:test';
import assert from 'node:assert/strict';

import { pollStep } from './pollLoop.js';

test('بولينج: النتيجة النهائية بتوقف كل حاجة', () => {
  assert.equal(pollStep({ stopped: true }), 'done');
  assert.equal(pollStep({ stopped: true, errors: 9, maxErrors: 0 }), 'done');
});

test('بولينج: خطأ واحد متقطع مايوقفش الانتظار لو ليه سماحية', () => {
  assert.equal(pollStep({ errors: 1, maxErrors: 3 }), 'again');
  assert.equal(pollStep({ errors: 3, maxErrors: 3 }), 'again');
  // أكتر من السماحية = استسلام
  assert.equal(pollStep({ errors: 4, maxErrors: 3 }), 'fail');
});

test('بولينج: من غير سماحية أي خطأ بيوقف (السلوك القديم)', () => {
  assert.equal(pollStep({ errors: 1, maxErrors: 0 }), 'fail');
  assert.equal(pollStep({}), 'again');
});

test('بولينج: المهلة بترجّع آخر حاجة معانا مش خطأ', () => {
  assert.equal(pollStep({ elapsedMs: 120001, timeoutMs: 120000 }), 'timeout');
  assert.equal(pollStep({ elapsedMs: 119999, timeoutMs: 120000 }), 'again');
});
