/**
 * اختبارات الـ feed: لازم يحترم نفس الـ freeze بتاع الـ scoreboard.
 *
 * الثغرة: الـ feed كان بيوري نتايج التسليمات لحظيًا أثناء الـ freeze،
 * فالـ freeze (اللي هو قاعدة المسابقة) كان ملوش لازمة.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildFeedItems, feedFrozen } from '../src/lib/contestFeed.js';
import { freezeCutoff } from '../src/lib/scoreboard.js';

const contest = {
  start_time: '2026-12-01T10:00:00Z',
  end_time: '2026-12-01T13:00:00Z',
  freeze_minutes: 60, // الـ freeze يبدأ 12:00
};

const links = [
  { code: 'A', problem_id: 'p1' },
  { code: 'B', problem_id: 'p2' },
];
const teams = [
  { id: 't1', name: 'Alpha' },
  { id: 't2', name: 'Beta' },
];
const members = [
  { team_id: 't1', user_id: 'u1' },
  { team_id: 't2', user_id: 'u2' },
];
const submissions = [
  // قبل الـ freeze
  { id: 's1', user_id: 'u1', problem_id: 'p1', verdict: 'accepted', created_at: '2026-12-01T10:30:00Z' },
  // بعد بداية الـ freeze — المفروض مايظهرش لغير الأدمن
  { id: 's2', user_id: 'u2', problem_id: 'p1', verdict: 'accepted', created_at: '2026-12-01T12:30:00Z' },
  { id: 's3', user_id: 'u2', problem_id: 'p2', verdict: 'wrong_answer', created_at: '2026-12-01T12:45:00Z' },
];

test('freezeCutoff: الـ cutoff هو بداية الـ freeze أثناء المسابقة', () => {
  const cutoff = freezeCutoff({ contest, now: new Date('2026-12-01T12:40:00Z') });
  assert.equal(cutoff, new Date('2026-12-01T12:00:00Z').getTime());
});

test('freezeCutoff: الأدمن بيشوف كل حاجة، وبعد نهاية المسابقة الكل بيشوف', () => {
  assert.equal(freezeCutoff({ contest, isAdmin: true, now: new Date('2026-12-01T12:40:00Z') }), Infinity);
  assert.equal(freezeCutoff({ contest, now: new Date('2026-12-01T13:05:00Z') }), Infinity);
});

test('الـ feed أثناء الـ freeze ما بيوريش نتايج بعد بدايته', () => {
  const { items } = buildFeedItems({
    contest,
    links,
    submissions,
    teams,
    members,
    now: new Date('2026-12-01T12:50:00Z'),
  });

  assert.equal(items.length, 1, `ظهر ${items.length} عنصر بدل واحد`);
  assert.equal(items[0].team, 'Alpha');
  assert.equal(items[0].code, 'A');
  assert.equal(items[0].verdict, 'accepted');
  assert.equal(items[0].is_first, true);
  assert.equal(
    items.some((item) => item.team === 'Beta'),
    false,
    'نتايج فريق تاني ظهرت أثناء الـ freeze',
  );
});

test('بعد نهاية المسابقة كل النتايج بتظهر', () => {
  const { items } = buildFeedItems({
    contest,
    links,
    submissions,
    teams,
    members,
    now: new Date('2026-12-01T13:05:00Z'),
  });
  assert.equal(items.length, 3);
  // الأحدث الأول
  assert.equal(items[0].code, 'B');
  // أول قبول على A لسه للفريق الأول
  assert.equal(items.find((item) => item.code === 'A' && item.is_first).team, 'Alpha');
});

test('الأدمن بيشوف الـ feed كامل أثناء الـ freeze', () => {
  const { items } = buildFeedItems({
    contest,
    links,
    submissions,
    teams,
    members,
    isAdmin: true,
    now: new Date('2026-12-01T12:50:00Z'),
  });
  assert.equal(items.length, 3);
});

// ---------------------------------------------------------------------------
// علم `frozen` في الرد — الباج اللي اتصلح بعد ما بان على نشر المنظمة:
// الـ API كان بيرد frozen: true طول المسابقة لأي حد مش أدمن، فالواجهة كانت
// تقول «النتايج متجمّدة» في مسابقة شغالة عادي وآخرها بعد ٤ أيام.
// ---------------------------------------------------------------------------
test('feedFrozen: مش متجمّد في وسط المسابقة قبل نافذة الـ freeze', () => {
  assert.equal(feedFrozen({ contest, now: new Date('2026-12-01T10:05:00Z') }), false);
  assert.equal(feedFrozen({ contest, now: new Date('2026-12-01T11:59:00Z') }), false);
});

test('feedFrozen: متجمّد جوه آخر freeze_minutes بس', () => {
  assert.equal(feedFrozen({ contest, now: new Date('2026-12-01T12:00:00Z') }), true);
  assert.equal(feedFrozen({ contest, now: new Date('2026-12-01T12:59:00Z') }), true);
});

test('feedFrozen: بعد نهاية المسابقة الكل بيشوف، والأدمن مش متجمّد أبدًا', () => {
  assert.equal(feedFrozen({ contest, now: new Date('2026-12-01T13:00:01Z') }), false);
  assert.equal(feedFrozen({ contest, isAdmin: true, now: new Date('2026-12-01T12:30:00Z') }), false);
});

test('feedFrozen: مسابقة من غير freeze_minutes عمرها ما تتجمّد', () => {
  const noFreeze = { ...contest, freeze_minutes: 0 };
  assert.equal(feedFrozen({ contest: noFreeze, now: new Date('2026-12-01T12:30:00Z') }), false);
});

test('feedFrozen: مسابقة طويلة شغالة دلوقتي مش متجمّدة (الحالة اللي بانت على المنصة)', () => {
  const live = { start_time: '2026-12-15T20:00:00Z', end_time: '2026-12-20T22:00:00Z', freeze_minutes: 60 };
  assert.equal(feedFrozen({ contest: live, now: new Date('2026-12-16T20:00:00Z') }), false);
  assert.equal(feedFrozen({ contest: live, now: new Date('2026-12-20T21:30:00Z') }), true);
});
