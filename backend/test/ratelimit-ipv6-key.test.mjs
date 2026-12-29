/**
 * مفتاح حدود المعدل على IPv6.
 *
 * الثغرة: حدود المعدل وقفل الدخول بيتبنوا على clientIp، وكانت بترجّع
 * عنوان IPv6 كامل. المشترك في IPv6 بياخد /64 (٢^٦٤ عنوان)، والجهاز بيغيّر
 * آخر ٦٤ بت لوحده. يعني أي حد عنده IPv6 كان بياخد حصة جديدة كل ما يبدّل
 * العنوان: قفل الدخول، حد التسليم، حد المصادر، وCodeforces — كلهم بيتلفّوا
 * حواليهم من غير أي مجهود.
 *
 * الحل: العدّ على /64. العنوان الكامل بيفضل في اللوج وسجل التحقيق
 * (submissions.client_ip) زي ما هو، لأن ده اللي يفيد في التحقيق.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { ipv6Prefix64, rateLimitIp } from '../src/lib/sanitize.js';

function fakeReq({ ip = '203.0.113.9' } = {}) {
  return { ip, socket: { remoteAddress: ip } };
}

test('IPv4 بيفضل زي ما هو', () => {
  assert.equal(rateLimitIp(fakeReq({ ip: '198.51.100.7' })), '198.51.100.7');
});

test('IPv4 mapped بيتشال منه البادئة', () => {
  assert.equal(rateLimitIp(fakeReq({ ip: '::ffff:198.51.100.7' })), '198.51.100.7');
});

test('عنوانين في نفس /64 بياخدوا نفس المفتاح', () => {
  const a = rateLimitIp(fakeReq({ ip: '2001:db8:aaaa:bbbb:1111:2222:3333:4444' }));
  const b = rateLimitIp(fakeReq({ ip: '2001:db8:aaaa:bbbb:ffff:eeee:dddd:cccc' }));
  assert.equal(a, b);
  assert.equal(a, '2001:db8:aaaa:bbbb::/64');
});

test('/64 مختلفة بتدي مفاتيح مختلفة', () => {
  const a = rateLimitIp(fakeReq({ ip: '2001:db8:aaaa:bbbb::1' }));
  const b = rateLimitIp(fakeReq({ ip: '2001:db8:aaaa:cccc::1' }));
  assert.notEqual(a, b);
});

test('الشكل المختصر والمفصّل لنفس العنوان بيدّوا نفس المفتاح', () => {
  const short = rateLimitIp(fakeReq({ ip: '2001:db8::1' }));
  const full = rateLimitIp(fakeReq({ ip: '2001:0db8:0000:0000:0000:0000:0000:0001' }));
  assert.equal(short, full);
});

test('الحروف الكبيرة بتتطبّع', () => {
  assert.equal(ipv6Prefix64('2001:DB8:AAAA:BBBB::1'), '2001:db8:aaaa:bbbb::/64');
});

test('عنوان IPv4 مدفون في IPv6 بيتقصّ صح', () => {
  assert.equal(ipv6Prefix64('2001:db8:0:0:0:0:1.2.3.4'), '2001:db8:0:0::/64');
});

test('zone id بيتشال', () => {
  assert.equal(ipv6Prefix64('fe80::1%eth0'), 'fe80:0:0:0::/64');
});

test('مدخل غلط بيرجع null من غير ما يرمي', () => {
  assert.equal(ipv6Prefix64('مش عنوان'), null);
  assert.equal(ipv6Prefix64('2001:db8::1::2'), null);
  assert.equal(ipv6Prefix64('2001:db8:zzzz::1'), null);
  assert.equal(ipv6Prefix64(''), null);
});

test('req فاضي أو غلط مايكسرش المفتاح', () => {
  assert.equal(rateLimitIp({}), '');
  assert.equal(rateLimitIp(fakeReq({ ip: 'مش عنوان' })), 'مش عنوان');
});
