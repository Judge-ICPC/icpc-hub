/**
 * اختبارات منطق فورم مسابقة الفريق — نفس حدود السيرفر، ورسائل عربية.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { toDateTimeLocal } from './adminAdapters.js';
import {
  boardCellText,
  boardLegendSamples,
  clockText,
  countdownParts,
  dayText,
  listPhase,
  penaltyText,
  problemCode,
  suggestedStart,
  teamContestForm,
  toggleProblem,
} from './teamMode.js';

const now = new Date('2026-12-15T12:00:00.000Z');
// قيمة input محلية محسوبة من نفس اللحظة عشان الاختبار مايعتمدش على توقيت الجهاز
const start = toDateTimeLocal(new Date(now.getTime() + 2 * 3600000).toISOString());
const pastStart = toDateTimeLocal(new Date(now.getTime() - 2 * 3600000).toISOString());

test('فورم صحيح بيرجّع جسم جاهز للسيرفر', () => {
  const { body, error } = teamContestForm(
    { name: ' جولة الفريق ', start, duration: 90, problemIds: ['p1', 'p2', 'p1'] },
    now,
  );
  assert.equal(error, null);
  assert.equal(body.name, 'جولة الفريق');
  assert.equal(body.duration_minutes, 90);
  assert.deepEqual(body.problem_ids, ['p1', 'p2']);
  assert.ok(Date.parse(body.start_time));
});

test('الفورم بيرفض: اسم قصير، وقت عدّى، مدة برّه الحد، ومن غير مسائل', () => {
  const base = { name: 'جولة', start, duration: 90, problemIds: ['p1'] };
  assert.match(teamContestForm({ ...base, name: 'ab' }, now).error, /3 حروف/);
  assert.match(teamContestForm({ ...base, start: '' }, now).error, /وقت بداية/);
  assert.match(teamContestForm({ ...base, start: pastStart, duration: 30 }, now).error, /عدّى/);
  assert.match(teamContestForm({ ...base, duration: 5 }, now).error, /المدة/);
  assert.match(teamContestForm({ ...base, duration: 400 }, now).error, /المدة/);
  assert.match(teamContestForm({ ...base, problemIds: [] }, now).error, /مسألة/);
  assert.match(
    teamContestForm({ ...base, problemIds: Array.from({ length: 13 }, (_, i) => `p${i}`) }, now).error,
    /12/,
  );
});

test('اختيار المسائل: بيضيف ويشيل، وبيمنع أكثر من 12', () => {
  assert.deepEqual(toggleProblem(['p1'], 'p2'), { ids: ['p1', 'p2'], error: null });
  assert.deepEqual(toggleProblem(['p1', 'p2'], 'p1'), { ids: ['p2'], error: null });
  const full = Array.from({ length: 12 }, (_, i) => `p${i}`);
  const blocked = toggleProblem(full, 'p13');
  assert.equal(blocked.ids.length, 12);
  assert.match(blocked.error, /12/);
});

test('حروف المسائل بترتيب الاختيار: A و B و C', () => {
  assert.equal(problemCode(0), 'A');
  assert.equal(problemCode(2), 'C');
  assert.equal(problemCode(11), 'L');
});

test('خلية الترتيب: وقت الحل للمحلولة، وعدد المحاولات للغلط، وفاضي لغير المحاولة', () => {
  assert.equal(boardCellText({ status: 'solved', minutes: 12 }), '00:12');
  assert.equal(boardCellText({ status: 'solved', minutes: 83 }), '01:23');
  assert.equal(boardCellText({ status: 'tried', attempts: 2 }), '−2');
  assert.equal(boardCellText({ status: 'untried', attempts: 0 }), '');
  assert.equal(boardCellText(null), '');
  assert.equal(penaltyText(0), '0');
  assert.equal(penaltyText(52), '52′');
});

test('العدّاد: بيعد للبداية قبلها، وللنهاية بعد ما تبدأ', () => {
  const contest = { start_time: '2026-12-15T13:00:00.000Z', end_time: '2026-12-15T15:00:00.000Z' };
  assert.deepEqual(countdownParts(contest, now), { unit: 'hours', days: 0, hours: 1, minutes: 0 });
  assert.deepEqual(countdownParts(contest, new Date('2026-12-15T14:30:00.000Z')), {
    unit: 'minutes',
    days: 0,
    hours: 0,
    minutes: 30,
  });
  assert.equal(countdownParts({}, now), null);
});

test('التاريخ والساعة: عربي وإنجليزي بتوقيت القاهرة', () => {
  assert.match(dayText('2026-12-15T12:00:00.000Z', 'ar'), /ديسمبر/);
  assert.match(dayText('2026-12-15T12:00:00.000Z', 'en'), /Dec/);
  assert.match(clockText('2026-12-15T12:00:00.000Z', 'en'), /02:00/);
  assert.match(clockText('2026-12-15T12:00:00.000Z', 'ar'), /٢:٠٠/);
  assert.equal(clockText('مش تاريخ', 'en'), '—');
});

test('البداية المقترحة بعد 10 دقايق على أقرب 5 دقايق', () => {
  const value = suggestedStart(new Date('2026-12-15T12:03:20.000Z'));
  assert.match(value, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/);
  assert.equal(new Date(value).getMinutes() % 5, 0);
});

test('شرح اللوحة بيتولّد من نفس دالة رسم الخلية', () => {
  const legend = boardLegendSamples();
  assert.equal(legend.solved, '01:23');
  assert.equal(legend.tried, '−2');
  assert.equal(legend.empty, '');
});

test('حالة القائمة: تحميل، مش في فريق، عطل، جاهزة', () => {
  assert.equal(listPhase({ loading: true }), 'loading');
  assert.equal(listPhase({ loading: false, error: null, team: null }), 'no-team');
  assert.equal(listPhase({ loading: false, error: null, team: { id: 't1', name: 'فريق' } }), 'ready');
  assert.equal(listPhase({ loading: false, error: { status: 500, message: 'x' }, team: null }), 'error');
});

test('نشر قديم لسه بيرجّع 404 = نفس معنى «مش في فريق»', () => {
  assert.equal(listPhase({ loading: false, error: { status: 404, message: 'إنت مش عضو في فريق' } }), 'no-team');
});

test('404 مع فريق موجود مش «مش في فريق»', () => {
  assert.equal(
    listPhase({ loading: false, error: { status: 404, message: 'x' }, team: { id: 't1' } }),
    'error',
  );
});
