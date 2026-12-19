import test from 'node:test';
import assert from 'node:assert/strict';
import { authoredMessage, friendlyError } from './friendlyError.js';

const FALLBACK = 'حصلت مشكلة مؤقتة. جرّب تاني.';

test('رسالة سيرفر مكتوبة عندنا بتفضل زي ما هي', () => {
  const authored = 'المسار ده مش موجود';
  assert.equal(authoredMessage(authored), authored);
  assert.equal(friendlyError(new Error(authored), FALLBACK), authored);
});

test('خطأ شبكة إنجليزي بيتحوّل للجملة الثابتة', () => {
  assert.equal(friendlyError(new Error('Failed to fetch'), FALLBACK), FALLBACK);
});

test('كود داخلي من السيرفر مش بيتعرض للمستخدم', () => {
  assert.equal(friendlyError(new Error('internal_error'), FALLBACK), FALLBACK);
});

test('من غير رسالة أو برسالة فاضية: الجملة الثابتة', () => {
  assert.equal(friendlyError(null, FALLBACK), FALLBACK);
  assert.equal(friendlyError(undefined, FALLBACK), FALLBACK);
  assert.equal(friendlyError({}, FALLBACK), FALLBACK);
  assert.equal(friendlyError(new Error('   '), FALLBACK), FALLBACK);
});

test('الرسالة بتتقص من الفراغات قبل المطابقة', () => {
  assert.equal(authoredMessage('  المسار ده مش موجود  '), 'المسار ده مش موجود');
});

test('صفحات الفريق والمبارزة: خطأ الشبكة بيوصل عربي مش «Failed to fetch»', () => {
  // الرسايل اللي صفحات TeamMode/DuelRoom بتمرّرها كخطة بديلة.
  const fallbacks = [
    'حصل خطأ وإحنا بنعمل المسابقة',
    'مش قادرين نلغي المسابقة',
    'جرّب تحديث الصفحة بعد لحظة.',
    'الطلب ما نجحش. جرّب تاني.',
    'مش قادر أفتح التحدي دلوقتي. جرّب تاني.',
    'مش قادر أدخل التحدي دلوقتي.',
  ];
  for (const fallback of fallbacks) {
    assert.equal(friendlyError(new Error('Failed to fetch'), fallback), fallback);
    assert.equal(friendlyError(new Error('internal_error'), fallback), fallback);
  }
});
