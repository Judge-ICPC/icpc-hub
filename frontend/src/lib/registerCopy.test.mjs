/**
 * نصوص التسجيل لازم تطابق إعداد السيرفر.
 *
 * الباج الأصلي: الواجهة كانت بتقول «بعتنا لك رسالة تأكيد» على سيرفر
 * EMAIL_PROVIDER=none اللي مش بيبعت حاجة أصلًا.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  REGISTER_INTRO_WITH_CONFIRM,
  REGISTER_INTRO_WORKING_NOW,
  REGISTER_NEEDS_CONFIRM,
  REGISTER_WORKING_NOW,
  registerIntro,
  registerNotice,
  showResendConfirmation,
} from './registerCopy.js';

test('سيرفر من غير مزوّد إيميل: الرسالة تقول إن الحساب شغال، مش «بعتنا لك رسالة»', () => {
  const notice = registerNotice({
    needsEmailConfirmation: true,
    emailConfirmation: false,
    message: 'أي نص قديم جاي من السيرفر',
  });
  assert.equal(notice, REGISTER_WORKING_NOW);
  assert.ok(!/بعتنا|هيوصلك/.test(notice), 'النص مايوعدش برسالة مش جاية');
});

test('سيرفر بمزوّد إيميل: بنستخدم نص السيرفر زي ما هو', () => {
  assert.equal(
    registerNotice({ needsEmailConfirmation: true, emailConfirmation: true, message: 'نص السيرفر' }),
    'نص السيرفر',
  );
  assert.equal(
    registerNotice({ needsEmailConfirmation: true, emailConfirmation: true }),
    REGISTER_NEEDS_CONFIRM,
  );
});

test('لو العلم لسه ماجاش (null) بنفترض إن التأكيد شغال — الافتراضي الآمن', () => {
  assert.equal(registerNotice({ needsEmailConfirmation: true }), REGISTER_NEEDS_CONFIRM);
  assert.equal(registerNotice({ needsEmailConfirmation: true, emailConfirmation: null }), REGISTER_NEEDS_CONFIRM);
  assert.equal(showResendConfirmation({}), true);
  assert.equal(showResendConfirmation({ emailConfirmation: null }), true);
});

test('دخل على طول (فيه جلسة): مفيش رسالة تتقال', () => {
  assert.equal(registerNotice({ needsEmailConfirmation: false, emailConfirmation: false }), null);
});

test('سطر «إنشاء حساب» بيتبع نفس العلم', () => {
  assert.equal(registerIntro({ emailConfirmation: false }), REGISTER_INTRO_WORKING_NOW);
  assert.equal(registerIntro({ emailConfirmation: true }), REGISTER_INTRO_WITH_CONFIRM);
  assert.equal(registerIntro({}), REGISTER_INTRO_WITH_CONFIRM);
  assert.ok(!/إيميل تأكيد/.test(REGISTER_INTRO_WORKING_NOW));
});

test('زرار إعادة إرسال التأكيد مايظهرش لما السيرفر مش بيبعت', () => {
  assert.equal(showResendConfirmation({ emailConfirmation: false }), false);
  assert.equal(showResendConfirmation({ emailConfirmation: true }), true);
});
