/**
 * بوابة تغيير الدور من الملف الشخصي — الترقية الذاتية لمدرب ممنوعة.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { profileRoleDecision } from '../src/lib/profileRole.js';

test('الطالب مايقدرش يرقّي نفسه لمدرب من الملف الشخصي', () => {
  const decision = profileRoleDecision({ currentRole: 'student', requestedRole: 'coach' });
  assert.equal(decision.ok, false);
  assert.equal(decision.apply, false);
  assert.match(decision.message, /اطلب دور مدرب/);
});

test('نفس الدور = مفيش تغيير (مش رفض)، والحقل الغايب مقبول', () => {
  assert.deepEqual(profileRoleDecision({ currentRole: 'student', requestedRole: 'student' }), { ok: true, apply: false, message: null });
  assert.deepEqual(profileRoleDecision({ currentRole: 'coach', requestedRole: 'coach' }), { ok: true, apply: false, message: null });
  assert.deepEqual(profileRoleDecision({ currentRole: 'student' }), { ok: true, apply: false, message: null });
  assert.deepEqual(profileRoleDecision({ currentRole: 'student', requestedRole: null }), { ok: true, apply: false, message: null });
});

test('المدرب مايقدرش ينزّل نفسه لطالب من الملف الشخصي', () => {
  const decision = profileRoleDecision({ currentRole: 'coach', requestedRole: 'student' });
  assert.equal(decision.ok, false);
  assert.equal(decision.apply, false);
});

test('الأدمن: رسالة لوحة الإدارة زي الأول، وأي دور تاني مرفوض', () => {
  const admin = profileRoleDecision({ currentRole: 'admin', requestedRole: 'student', isAdmin: true });
  assert.equal(admin.ok, false);
  assert.match(admin.message, /لوحة الإدارة/);
  const bad = profileRoleDecision({ currentRole: 'student', requestedRole: 'admin' });
  assert.equal(bad.ok, false);
  assert.match(bad.message, /student أو coach/);
});

test('مفيش أي حالة بتسمح بتطبيق دور جديد من الملف الشخصي', () => {
  const roles = ['student', 'coach', 'admin', undefined, null];
  for (const currentRole of roles) {
    for (const requestedRole of roles) {
      for (const isAdmin of [true, false]) {
        assert.equal(profileRoleDecision({ currentRole, requestedRole, isAdmin }).apply, false);
      }
    }
  }
});
