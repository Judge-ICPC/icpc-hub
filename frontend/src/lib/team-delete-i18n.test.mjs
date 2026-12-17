/**
 * رسايل مسح الفريق بتيجي من السيرفر عربي (backend/src/lib/teamDeletion.js
 * وbackend/src/routes/teams.js) وبتتعرض في الواجهة عبر t(). من غير مدخلات
 * هنا، المستخدم اللي حوّل لإنجليزي بيشوف جملة عربي وسط الصفحة.
 *
 * الاختبار ده بيثبّت الطرفين: لو نص السيرفر اتغيّر، أو الترجمة اتشالت، بيفشل.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import apiErrors from '../i18n/dict/apiErrors.js';
import coach from '../i18n/dict/coach.js';
import legal from '../i18n/dict/legal.js';
import { EN_DICT as SHELL } from '../i18n/dict/index.js';
import PATTERNS from '../i18n/dict/patterns.js';

const DICT = { ...SHELL, ...apiErrors, ...coach, ...legal };
const ARABIC = /[\u0600-\u06FF]/;

// نفس ترتيب i18n/index.js: القاموس الثابت الأول، وبعده أنماط النصوص المتولّدة.
function lookup(text) {
  if (DICT[text] !== undefined) return DICT[text];
  for (const [re, fn] of PATTERNS) {
    const m = text.match(re);
    if (m) return fn(m, lookup);
  }
  return text;
}

const SERVER_MESSAGES = [
  'الفريق مش موجود',
  'مسح الفريق لصاحب الفريق أو الأدمن بس',
  'أدمن بس',
  'اكتب اسم الفريق في confirm عشان نتأكد إنك قاصد',
  'الفريق عنده 2 مسابقة مسجلة — مسح الفريق بيمسح المسابقات وتسليماتها. انقل التسليمات أو اطلب من الأدمن مسح قسري.',
  'انت مدرب لفريق Cairo Tigers — احذف الفريق أو انقل ملكيته الأول، وبعدها اقدر تحذف حسابك.',
  'انت مدرب لفريق Cairo Tigers، Giza Lions — احذف الفريق أو انقل ملكيته الأول، وبعدها اقدر تحذف حسابك.',
];

test('رسايل مسح الفريق من السيرفر ليها ترجمة إنجليزي', () => {
  for (const arabic of SERVER_MESSAGES) {
    const english = lookup(arabic);
    assert.ok(english !== arabic, `مفيش ترجمة لرسالة السيرفر: ${arabic}`);
    assert.equal(ARABIC.test(english), false, `الترجمة فيها عربي: ${english}`);
  }
});

test('الترجمة بتحافظ على العدد وأسماء الفرق', () => {
  const contests = lookup(
    'الفريق عنده 7 مسابقة مسجلة — مسح الفريق بيمسح المسابقات وتسليماتها. انقل التسليمات أو اطلب من الأدمن مسح قسري.',
  );
  assert.match(contests, /7 registered contests/);
  const coachOwned = lookup(
    'انت مدرب لفريق Cairo Tigers — احذف الفريق أو انقل ملكيته الأول، وبعدها اقدر تحذف حسابك.',
  );
  assert.match(coachOwned, /Cairo Tigers/);
  assert.match(coachOwned, /hand it over/);
});
