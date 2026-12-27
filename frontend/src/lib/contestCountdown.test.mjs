import test from 'node:test';
import assert from 'node:assert/strict';
import { CONTEST_CLOCK, contestClockState, countdownLabel } from './contestCountdown.js';

const NOW = Date.parse('2026-12-19T04:00:00.000Z');
const iso = (ms) => new Date(NOW + ms).toISOString();

test('countdownLabel: ساعات ودقايق وثواني بصفرين', () => {
  assert.equal(countdownLabel(94 * 60 * 1000 + 53 * 1000), '01:34:53');
  assert.equal(countdownLabel(9 * 1000), '00:00:09');
  assert.equal(countdownLabel(3 * 3600 * 1000), '03:00:00');
});

test('countdownLabel: صفر أو سالب أو مش رقم = مفيش عدّاد', () => {
  assert.equal(countdownLabel(0), null);
  assert.equal(countdownLabel(-5000), null);
  assert.equal(countdownLabel(Number.NaN), null);
});

test('مسابقة شغالة: الحالة live ومعاها الوقت المتبقي', () => {
  const out = contestClockState({ startAt: iso(-60 * 60 * 1000), endAt: iso(94 * 60 * 1000 + 53 * 1000), now: NOW });
  assert.equal(out.state, 'live');
  assert.equal(out.key, CONTEST_CLOCK.live);
  assert.deepEqual(out.vars, { time: '01:34:53' });
  assert.equal(out.time, '01:34:53');
});

test('مسابقة لسه مابدأتش: بنقول كده بدل عدّاد كدّاب', () => {
  const out = contestClockState({ startAt: iso(10 * 60 * 1000), endAt: iso(70 * 60 * 1000), now: NOW });
  assert.equal(out.state, 'before');
  assert.equal(out.key, CONTEST_CLOCK.before);
  assert.equal(out.time, null);
});

test('مسابقة خلصت: الحالة ended من غير وقت', () => {
  const ended = contestClockState({ startAt: iso(-120 * 60 * 1000), endAt: iso(-60 * 1000), now: NOW });
  assert.equal(ended.state, 'ended');
  assert.equal(ended.key, CONTEST_CLOCK.ended);
  assert.equal(ended.time, null);
});

test('وقت النهاية مش معروف: الحالة unknown — مش بنقول «خلصت» لحد ما نعرف', () => {
  // المسابقة لسه بتتحمّل أو الطلب فشل: الشارة لازم تختفي، مش تقول للطالب
  // إن الوقت خلص وهو وسط مسابقة شغالة.
  const unknown = contestClockState({ now: NOW });
  assert.equal(unknown.state, 'unknown');
  assert.equal(unknown.key, null);
  assert.equal(unknown.time, null);

  const halfKnown = contestClockState({ startAt: iso(-60 * 1000), now: NOW });
  assert.equal(halfKnown.state, 'unknown');
  assert.equal(halfKnown.time, null);
});

test('بداية مش معروفة ونهاية شغالة: بنعرض العدّاد عادي', () => {
  const out = contestClockState({ endAt: iso(60 * 1000), now: NOW });
  assert.equal(out.state, 'live');
  assert.equal(out.time, '00:01:00');
});
