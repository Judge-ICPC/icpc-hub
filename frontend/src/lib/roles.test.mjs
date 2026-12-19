import test from 'node:test';
import assert from 'node:assert/strict';
import { afterRegisterPath, landingPathFor } from './roles.js';

test('الطالب الجديد يبدأ من «ابدأ من هنا»، والأدوار التانية على مسارها', () => {
  assert.equal(afterRegisterPath('student'), '/start');
  assert.equal(afterRegisterPath(undefined), '/start');
  assert.equal(afterRegisterPath('admin'), '/admin');
  assert.equal(afterRegisterPath('coach'), '/coach');
  // الدخول العادي: البيت الرئيسي للعمل مش /profile (PR #165 غيّر نقطة الهبوط)
  assert.equal(landingPathFor('student'), '/problems');
  assert.equal(landingPathFor('coach'), '/coach');
  assert.equal(landingPathFor('admin'), '/admin');
});
