/**
 * الوقت داخل جملة مترجمة: القيمة اللي بتتحط في {placeholder} مش بتعدّي على
 * الترجمة تاني، فلازم تكون مترجمة قبل ما تتحط. الاختبار ده بيثبت القاعدة
 * اللي صفحة المسابقة كانت بتكسرها (كان بيطلع «Freezes at 10:59 م»).
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { loadDictionary, setLanguage, translate } from '../i18n/index.js';

await loadDictionary();
setLanguage('en');

test('الوقت لوحده بيتحوّل للإنجليزي', () => {
  assert.equal(translate('10:59 م'), '10:59 PM');
  assert.equal(translate('6:00 ص'), '6:00 AM');
});

test('الوقت لازم يترجم قبل ما يتحط جوه جملة', () => {
  const sentence = translate('يتجمّد عند {time}', { time: translate('10:59 م') });
  assert.ok(sentence.includes('PM'), sentence);
  assert.ok(!sentence.includes('م'), `لسه فيه حرف عربي: ${sentence}`);
});
