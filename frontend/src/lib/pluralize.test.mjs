import test from 'node:test';
import assert from 'node:assert/strict';

import { countedLabel, loadDictionary, translate, setLanguage } from '../i18n/index.js';

// القاموس بقى بيتحمّل عند الطلب، فالتيستات بتستناه الأول.
await loadDictionary();

/**
 * المفرد الإنجليزي: «1 days» غلط. الإصلاح في translate() بعد التعويض
 * بيغطي القاموس (‏{n} يوم) والأنماط (منذ X يوم، streak) معًا.
 */
test('المفرد مع 1 في القاموس: يوم واحد', () => {
  setLanguage('en');
  assert.equal(translate('{n} يوم', { n: 1 }), '1 day');
  assert.equal(translate('{n} يوم', { n: 3 }), '3 days');
  assert.equal(translate('{n} مسألة', { n: 1 }), '1 problem');
  assert.equal(translate('{n} مسألة', { n: 5 }), '5 problems');
  assert.equal(translate('{n} محاولة', { n: 1 }), '1 attempt');
  assert.equal(translate('{n} فرق', { n: 1 }), '1 team');
  assert.equal(translate('{n} تسليم', { n: 1 }), '1 submission');
  assert.equal(translate('من {n} دقيقة', { n: 1 }), 'of 1 minute');
});

test('المفرد في الأنماط بدون متغيرات', () => {
  setLanguage('en');
  assert.equal(translate('منذ 1 يوم'), '1 day ago');
  assert.equal(translate('منذ 2 يوم'), '2 days ago');
  assert.equal(translate('streak 1 يوم'), 'streak 1 day');
  assert.equal(translate('منذ 1 ساعة'), '1 hour ago');
  assert.equal(translate('منذ 5 ساعات'), '5 hours ago');
});

test('العربي مش بيتأثر بالإصلاح', () => {
  setLanguage('ar');
  assert.equal(translate('{n} يوم', { n: 1 }), '1 يوم');
  assert.equal(translate('منذ 1 ساعة'), 'منذ 1 ساعة');
});

test('countedLabel: الليبل اللي رقمه منفصل بيفرد مع ١', () => {
  setLanguage('en');
  // كروت أرقام المنصة: الرقم كبير والليبل تحته، فtranslate مش شايفهم مع بعض.
  assert.equal(countedLabel('contests on the platform', 1), 'contest on the platform');
  assert.equal(countedLabel('problems in the bank', 1), 'problem in the bank');
  assert.equal(countedLabel('tests on the problems', 1), 'test on the problems');
  assert.equal(countedLabel('judged submissions', 1), 'judged submission');
  assert.equal(countedLabel('accepted solutions', 1), 'accepted solution');
  assert.equal(countedLabel('contestants who solved a problem', 1), 'contestant who solved a problem');
  // مش ١ أو مش جمع معروف: النص زي ما هو
  assert.equal(countedLabel('contests on the platform', 4), 'contests on the platform');
  assert.equal(countedLabel('Average judging time', 1), 'Average judging time');
});

test('ساعة القاهرة بتتحوّل مع اللغة: ص/م بتبقى AM/PM', () => {
  setLanguage('en');
  // الصفحات اللي بتعرض وقت لازم تعدّيه على t() — من غيره «8:44 ص» بتفضل عربي.
  assert.equal(translate('8:44 ص'), '8:44 AM');
  assert.equal(translate('11:05 م'), '11:05 PM');
});

test('رسايل أخطاء الـAPI بتتحوّل مع اللغة', () => {
  setLanguage('en');
  // الصفحات بتعرض error.message عبر t() — من غير ترجمة بتطلع عربي في إنجليزي.
  assert.equal(translate('الطلب فشل (500)'), 'Request failed (500)');
  assert.equal(translate('الطلب فشل (404)'), 'Request failed (404)');
  assert.equal(translate('السيرفر مش متاح دلوقتي'), 'The server is unavailable right now');
  assert.equal(translate('محتاج تسجيل دخول'), 'You need to sign in first');
  assert.equal(translate('مش قادر أوصل للـ API'), "Can't reach the API right now");
  assert.equal(translate('الـ API اتأخر في الرد'), 'The API took too long to respond');
});

test('رسايل Codeforces بتتحوّل مع اللغة', () => {
  setLanguage('en');
  // صفحة الأدوات بتعرض err.message من عميل Codeforces عبر t().
  assert.equal(translate('رد Codeforces مش مقروء. جرّب تاني.'), 'The Codeforces response could not be read. Try again.');
  assert.equal(translate('Codeforces رجّعت خطأ.'), 'Codeforces returned an error.');
  assert.equal(translate('المسابقة مش موجودة على Codeforces.'), 'That contest does not exist on Codeforces.');
});
