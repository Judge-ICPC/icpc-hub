import test from 'node:test';
import assert from 'node:assert/strict';
import { feedState } from './contestFeed.js';

test('مسابقة شغالة من غير تجميد: البادج «لحظي»', () => {
  const s = feedState({ frozen: false, ended: false, count: 3 });
  assert.equal(s.status, 'live');
  assert.equal(s.badgeKey, 'لحظي');
  assert.equal(s.live, true);
  assert.equal(s.noteKey, null);
});

test('أثناء التجميد: البادج «مجمّد» + سبب مخفي مش «لحظي»', () => {
  const s = feedState({ frozen: true, ended: false, count: 5 });
  assert.equal(s.status, 'frozen');
  assert.equal(s.badgeKey, 'مجمّد');
  assert.equal(s.live, false);
  assert.ok(s.noteKey.length > 10);
});

test('التجميد + مفيش سطور: الرسالة بتقول التجميد شغال مش «مفيش تسليمات»', () => {
  const s = feedState({ frozen: true, ended: false, count: 0 });
  assert.notEqual(s.emptyKey, feedState({ frozen: false, ended: false, count: 0 }).emptyKey);
  assert.ok(s.emptyKey.includes('التجميد'));
});

test('بعد ما المسابقة تخلص: مش «لحظي» ولا «مجمّد»', () => {
  const s = feedState({ frozen: false, ended: true, count: 9 });
  assert.equal(s.status, 'ended');
  assert.equal(s.badgeKey, 'خلصت');
  assert.equal(s.live, false);
});

test('زائر مش مسجّل: رسالة تسجيل الدخول زي ما هي', () => {
  const s = feedState({ available: false, frozen: true });
  assert.equal(s.status, 'signed_out');
  assert.ok(s.emptyKey.includes('سجّل الدخول'));
});

test('من غير أي وسائط: افتراضي لحظي', () => {
  assert.equal(feedState().status, 'live');
  assert.equal(feedState(null).status, 'live');
});
