/**
 * مسح الفريق — الصلاحيات والتأكيد ومنع الكاسكيد.
 *
 * القاعدة: صاحب الفريق (أو أدمن) بس، بتأكيد باسم الفريق، وممنوع لو الفريق
 * عنده مسابقات مسجلة (contests.team_id عليه ON DELETE CASCADE).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canDeleteTeam,
  confirmMatches,
  teamDeleteBlockReason,
} from '../src/lib/teamDeletion.js';

const team = { id: 't-1', name: 'Cairo Tigers', coach_id: 'u-owner' };
const owner = { id: 'u-owner', role: 'student' };
const member = { id: 'u-member', role: 'student' };
const coach = { id: 'u-coach', role: 'coach' };
const admin = { id: 'u-admin', role: 'admin' };

test('صاحب الفريق يقدر يمسح فريقه', () => {
  assert.equal(canDeleteTeam(owner, team), 'owner');
});

test('الأدمن يقدر يمسح أي فريق', () => {
  assert.equal(canDeleteTeam(admin, team), 'admin');
});

test('عضو عادي أو مدرب مش صاحب الفريق مايقدرش', () => {
  assert.equal(canDeleteTeam(member, team), null);
  assert.equal(canDeleteTeam(coach, team), null);
});

test('مفيش مستخدم أو مفيش فريق = مفيش صلاحية', () => {
  assert.equal(canDeleteTeam(null, team), null);
  assert.equal(canDeleteTeam(owner, null), null);
  assert.equal(canDeleteTeam({}, team), null);
});

test('التأكيد لازم يطابق اسم الفريق', () => {
  assert.equal(confirmMatches('Cairo Tigers', team.name), true);
  assert.equal(confirmMatches('  cairo tigers ', team.name), true);
  assert.equal(confirmMatches('Cairo', team.name), false);
  assert.equal(confirmMatches('', team.name), false);
  assert.equal(confirmMatches(undefined, team.name), false);
});

test('فريق من غير مسابقات بيتمسح', () => {
  assert.equal(teamDeleteBlockReason(0), null);
  assert.equal(teamDeleteBlockReason(null), null);
});

test('فريق عنده مسابقات ممنوع يمسح — الكاسكيد بيمسح تسليمات', () => {
  const msg = teamDeleteBlockReason(2);
  assert.ok(msg && msg.includes('2'));
  assert.match(msg, /مسابقة/);
});

test('الأدمن بيمسح قسري بـ force بس', () => {
  assert.ok(teamDeleteBlockReason(1, { isAdmin: true, force: false }));
  assert.equal(teamDeleteBlockReason(1, { isAdmin: true, force: true }), null);
  // force من غير أدمن مش بيتحسب
  assert.ok(teamDeleteBlockReason(1, { isAdmin: false, force: true }));
});
