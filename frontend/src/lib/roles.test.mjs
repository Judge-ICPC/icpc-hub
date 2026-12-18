import test from 'node:test';
import assert from 'node:assert/strict';
import { afterRegisterPath, landingPathFor } from './roles.js';

test('الطالب الجديد يبدأ من «ابدأ من هنا»، والأدوار التانية على مسارها', () => {
  assert.equal(afterRegisterPath('student'), '/start');
  assert.equal(afterRegisterPath(undefined), '/start');
  assert.equal(afterRegisterPath('admin'), '/admin');
  assert.equal(afterRegisterPath('coach'), '/coach');
  // الدخول العادي مااتغيرش
  assert.equal(landingPathFor('student'), '/profile');
});
