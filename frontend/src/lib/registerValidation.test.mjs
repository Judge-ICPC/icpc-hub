/**
 * رسايل التحقق من التسجيل لازم تبقى من قاموس الموقع، مش من المتصفح.
 *
 * الباج اللي بانت على المنصة: طالب بيكتب handle فيه شرطة كان بيشوف
 * "Please match the requested format" إنجليزي وسط صفحة عربية.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { validateLoginForm, validateRegisterForm, HANDLE_RE, MIN_PASSWORD } from './registerValidation.js';

const good = {
  name: 'QA Instinct',
  handle: 'qa_instinct',
  email: 'qa@example.com',
  password: 'a'.repeat(MIN_PASSWORD),
};

test('نموذج سليم → null', () => {
  assert.equal(validateRegisterForm(good), null);
});

test('الاسم فاضي أو حرف واحد', () => {
  assert.match(validateRegisterForm({ ...good, name: '   ' }), /اسمك/);
  assert.match(validateRegisterForm({ ...good, name: 'م' }), /قصير/);
});

test('الـhandle اختياري: الفاضي مقبول (السيرفر بيولّد واحد)، والمكتوب غلط مرفوض', () => {
  assert.equal(validateRegisterForm({ ...good, handle: '' }), null);
  assert.equal(validateRegisterForm({ ...good, handle: '   ' }), null);
  assert.match(validateRegisterForm({ ...good, handle: 'qa-instinct' }), /حروف إنجليزي/);
  assert.match(validateRegisterForm({ ...good, handle: 'qa' }), /حروف إنجليزي/);
  assert.match(validateRegisterForm({ ...good, handle: 'QA_INSTINCT' }), /حروف إنجليزي/);
});

test('الـhandle: ٣٢ حرف بالظبط مقبول، و٣٣ مرفوض', () => {
  assert.equal(validateRegisterForm({ ...good, handle: 'a'.repeat(32) }), null);
  assert.match(validateRegisterForm({ ...good, handle: 'a'.repeat(33) }), /حروف إنجليزي/);
  assert.ok(HANDLE_RE.test('a_1'));
});

test('البريد: فاضي أو صيغة غلط', () => {
  assert.match(validateRegisterForm({ ...good, email: '' }), /بريدك/);
  assert.match(validateRegisterForm({ ...good, email: 'qa@example' }), /صيغة البريد/);
  assert.match(validateRegisterForm({ ...good, email: 'qa example@x.com' }), /صيغة البريد/);
});

test('كلمة المرور: أقل من الحد الأدنى', () => {
  assert.match(validateRegisterForm({ ...good, password: "a".repeat(MIN_PASSWORD - 1) }), /كلمة مرورك/);
  assert.equal(validateRegisterForm({ ...good, password: 'a'.repeat(MIN_PASSWORD) }), null);
});

test('مفيش رسالة إنجليزي من المتصفح في أي حالة', () => {
  const cases = [
    { ...good, handle: 'qa-instinct' },
    { ...good, email: 'bad' },
    { ...good, password: '123' },
  ];
  for (const c of cases) {
    const msg = validateRegisterForm(c);
    assert.ok(msg && /[\u0600-\u06FF]/.test(msg), `رسالة مش عربية: ${msg}`);
  }
});

test('validateLoginForm: بيمنع طلب فاضي برسالة عربية', () => {
  assert.match(validateLoginForm({ email: '', password: '' }), /بريدك/);
  assert.match(validateLoginForm({ email: 'a@b.co', password: '' }), /بريدك/);
  assert.equal(validateLoginForm({ email: 'a@b.co', password: 'x' }), null);
});
