/**
 * قواعد الانضمام وإنشاء الفريق — نفس حدود السيرفر، بس على العميل.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  canDeleteTeamFromUi,
  createTeamBody,
  deleteTeamConfirmError,
  inviteCodeError,
  joinTeamErrorMessage,
  normaliseInviteCode,
  teamNameError,
} from './teams.js';

test('كود الدعوة بيتنظف: مسافات وحالة أحرف', () => {
  assert.equal(normaliseInviteCode('  AB12CD34EF  '), 'ab12cd34ef');
  assert.equal(normaliseInviteCode(null), '');
  assert.equal(normaliseInviteCode(undefined), '');
});

test('كود قصير أوي بيترفض قبل النداء', () => {
  assert.equal(inviteCodeError(''), 'invite_code_too_short');
  assert.equal(inviteCodeError('abc'), 'invite_code_too_short');
  assert.equal(inviteCodeError('  abcd  '), null);
  assert.equal(inviteCodeError('a'.repeat(65)), 'invite_code_too_long');
});

test('اسم الفريق: حرفين على الأقل و80 كحد أقصى', () => {
  assert.equal(teamNameError(''), 'team_name_too_short');
  assert.equal(teamNameError(' ا '), 'team_name_too_short');
  assert.equal(teamNameError('فريق القاهرة'), null);
  assert.equal(teamNameError('x'.repeat(81)), 'team_name_too_long');
});

test('جسم إنشاء الفريق: الاسم مقصوص والجامعة اختيارية', () => {
  assert.deepEqual(createTeamBody({ name: '  فريق A  ', university: '  القاهرة  ' }), {
    name: 'فريق A',
    university: 'القاهرة',
  });
  assert.deepEqual(createTeamBody({ name: 'فريق A', university: '   ' }), { name: 'فريق A' });
  assert.deepEqual(createTeamBody({}), { name: '' });
});

test('مسح الفريق: التأكيد لازم يطابق الاسم بالظبط (زي السيرفر)', () => {
  assert.equal(deleteTeamConfirmError('', 'Cairo Tigers'), 'confirm_required');
  assert.equal(deleteTeamConfirmError('   ', 'Cairo Tigers'), 'confirm_required');
  assert.equal(deleteTeamConfirmError(undefined, 'Cairo Tigers'), 'confirm_required');
  assert.equal(deleteTeamConfirmError('Cairo', 'Cairo Tigers'), 'confirm_mismatch');
  assert.equal(deleteTeamConfirmError('Cairo Tigers', 'Cairo Tigers'), null);
  assert.equal(deleteTeamConfirmError('  cairo tigers  ', 'Cairo Tigers'), null);
  // فريق من غير اسم: مفيش تأكيد ممكن يطابقه
  assert.equal(deleteTeamConfirmError('أي حاجة', ''), 'confirm_mismatch');
});

test('زرار مسح الفريق لصاحب الفريق بس', () => {
  assert.equal(canDeleteTeamFromUi('coach'), true);
  assert.equal(canDeleteTeamFromUi('member'), false);
  assert.equal(canDeleteTeamFromUi(undefined), false);
});

test('رسالة فشل الانضمام بتفرّق بين كود غلط وجلسة منتهية', () => {
  const bad = joinTeamErrorMessage(400);
  assert.match(bad, /الكود مش صح/);
  assert.equal(joinTeamErrorMessage(404), bad);
  assert.equal(joinTeamErrorMessage(422), bad);
  assert.match(joinTeamErrorMessage(401), /سجّل الدخول/);
  assert.match(joinTeamErrorMessage(500), /جرّب تاني/);
  assert.equal(joinTeamErrorMessage(undefined), joinTeamErrorMessage(null));
});
