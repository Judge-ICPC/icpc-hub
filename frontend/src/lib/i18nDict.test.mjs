import test from 'node:test';
import assert from 'node:assert/strict';

import { dictionaryLoaded, needsEnglishDict } from '../i18n/index.js';

test('القاموس بيتطلب للإنجليزي بس', () => {
  assert.equal(needsEnglishDict('en'), true);
  assert.equal(needsEnglishDict('ar'), false);
  assert.equal(needsEnglishDict('EN'), false);
});

test('القاموس مش محمّل قبل ما نطلبه', () => {
  assert.equal(dictionaryLoaded(), false);
});
