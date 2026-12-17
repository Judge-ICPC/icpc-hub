import test from 'node:test';
import assert from 'node:assert/strict';
import { detectTextLang, langProps } from './langTag.js';

test('العربي بيتعرف', () => {
  assert.equal(detectTextLang('اكتب برنامج يطبع مجموع الأرقام'), 'ar');
});

test('الإنجليزي بيتعرف', () => {
  assert.equal(detectTextLang('Given n integers, print their sum.'), 'en');
});

test('النص المخلوط بيمشي مع الأكتر', () => {
  assert.equal(detectTextLang('اقرا العدد n من المدخلات'), 'ar');
  assert.equal(detectTextLang('Read n integers ثم اطبع المجموع'), 'en');
});

test('أرقام ورموز بس مالهمش لغة', () => {
  assert.equal(detectTextLang('12345 + 678'), '');
  assert.equal(detectTextLang('١٢٣٤٥ ، ٦٧٨'), '');
  assert.equal(detectTextLang(''), '');
  assert.equal(detectTextLang(null), '');
  assert.equal(detectTextLang(undefined), '');
});

test('حدود فيها متغير لاتيني بتتقرا إنجليزي', () => {
  assert.equal(detectTextLang('1 ≤ n ≤ 10^5'), 'en');
});

test('كود فيه تعليق عربي بيفضل إنجليزي لو اللاتيني أكتر', () => {
  const code = 'int main() { /* اطبع */ cout << n; return 0; }';
  assert.equal(detectTextLang(code), 'en');
});

test('langProps بيرجّع lang لما تكون اللغة معروفة وبس', () => {
  assert.deepEqual(langProps('Sum of two numbers'), { lang: 'en' });
  assert.deepEqual(langProps('مجموع رقمين'), { lang: 'ar' });
  assert.deepEqual(langProps('42'), {});
});
