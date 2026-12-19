import test from 'node:test';
import assert from 'node:assert/strict';

import './i18n-en-setup.mjs';
import { dictionaryLoaded, dictionaryVersion, loadRouteDict, needsEnglishDict, translate } from '../i18n/index.js';

test('القاموس بيتطلب للإنجليزي بس', () => {
  assert.equal(needsEnglishDict('en'), true);
  assert.equal(needsEnglishDict('ar'), false);
  assert.equal(needsEnglishDict('EN'), false);
});

test('القاموس مش محمّل قبل ما نطلبه', () => {
  assert.equal(dictionaryLoaded(), false);
});

test('قاموس الصفحة بيوصل بعد الرسم: الترجمة بتتغيّر والنسخة بتزيد', async () => {
  const before = dictionaryVersion();
  // قبل تحميل قاموس صفحة التسليمات، النص لسه عربي في واجهة إنجليزي.
  assert.equal(translate('سجل التسليمات'), 'سجل التسليمات');
  await loadRouteDict('Submissions');
  assert.equal(translate('سجل التسليمات'), 'Submission history');
  // النسخة زادت — useT بيتابعها فالصفحة بترسم تاني لوحدها.
  assert.ok(dictionaryVersion() > before, 'نسخة القاموس لازم تزيد بعد التحميل');
});

test('تحميل نفس قاموس الصفحة تاني مابيزوّدش النسخة', async () => {
  const first = dictionaryVersion();
  await loadRouteDict('Submissions');
  assert.equal(dictionaryVersion(), first);
});
