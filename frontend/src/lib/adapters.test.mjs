import test from 'node:test';
import assert from 'node:assert/strict';

import {
  verdictKey,
  activityGridFrom,
  problemFromApiDetail,
  problemListFromApi,
  statsFrom,
  contestFromApi,
  teamFromApi,
  publicProfileFromApi,
  profileFromApi,
  minutesToClock,
  contestClock,
} from './adapters.js';

/**
 * اختبارات المحوّلات — الجزء اللي مش ممكن نتأكد منه بصريًا من غير مشروع
 * Supabase شغال. البُنى هنا مأخوذة من ردود الـ API اللي في server/src/routes.
 */

const statementAr = `## المسألة
شركة الكهرباء عندها N محطة موزّعة على المدينة، والمحطات مربوطة بكابلات.

## المدخلات
السطر الأول فيه N و M، وبعدهم M سطور كل سطر u v w.

## المخرجات
سطر واحد فيه أقل تكلفة، أو -1.

## القيود
2 ≤ N ≤ 100000
0 ≤ M ≤ 200000

## أمثلة
**شرح:** أرخص مسار بيمر بالمحطة 3 ثم 4.`;

const problemDetail = {
  id: 'uuid-p1',
  slug: 'electricity-bill',
  code: 'A',
  title: 'أقصر مسار في شبكة الكهرباء',
  title_en: 'Power Grid',
  topic: 'Graphs',
  difficulty: 'Medium',
  points: 300,
  source: 'ECPC 2024',
  time_limit_ms: 2000,
  memory_limit_mb: 256,
  statement_ar: statementAr,
  constraints: ['2 ≤ N ≤ 100000', '0 ≤ M ≤ 200000'],
  samples: [{ input: '5 6\n1 2 4', output: '9' }],
  hints: [
    { level: 1, title: 'فكّر في نوع المسألة', text: 'أقصر مسار بأوزان موجبة.', penalty_pct: 0 },
    { level: 2, title: 'الخوارزمية', text: 'Dijkstra مع priority queue.', penalty_pct: 10 },
  ],
  acceptance_rate: 62,
};

test('verdictKey بيحوّل أكواد الـ judge لشكل الصفحة', () => {
  assert.equal(verdictKey('accepted'), 'Accepted');
  assert.equal(verdictKey('wrong_answer'), 'Wrong Answer');
  assert.equal(verdictKey('time_limit'), 'Time Limit');
  assert.equal(verdictKey('memory_limit'), 'Memory Limit');
  assert.equal(verdictKey('runtime_error'), 'Runtime Error');
  assert.equal(verdictKey('compilation_error'), 'Compilation Error');
  assert.equal(verdictKey('pending'), 'Pending');
  assert.equal(verdictKey('internal_error'), 'Judging unavailable');
  assert.equal(verdictKey('حاجة_غريبة'), 'Unknown');
});

test('problemFromApiDetail بيفك بيان المسألة من الماركداون', () => {
  const p = problemFromApiDetail(problemDetail);

  assert.equal(p.slug, 'electricity-bill');
  assert.equal(p.code, 'A');
  assert.equal(p.points, 300);
  assert.equal(p.solveRate, 62);
  assert.equal(p.timeLimitMs, 2000);
  assert.equal(p.memoryLimitMb, 256);

  assert.ok(Array.isArray(p.statement.intro), 'intro لازم يكون مصفوفة فقرات');
  assert.ok(p.statement.intro.length >= 1);
  assert.match(p.statement.intro[0], /الكهرباء/);
  assert.match(p.statement.input, /N و M/);
  assert.match(p.statement.output, /أقل تكلفة/);
  assert.deepEqual(p.statement.constraints, ['2 ≤ N ≤ 100000', '0 ≤ M ≤ 200000']);

  assert.equal(p.statement.samples.length, 1);
  assert.equal(p.statement.samples[0].output, '9');
  assert.match(p.statement.samples[0].note, /أرخص مسار/);

  assert.deepEqual(
    p.hints.map((h) => [h.level, h.penalty]),
    [
      [1, 0],
      [2, 10],
    ],
  );
});

test('problemListFromApi بيحسب المحلول من التسليمات المقبولة', () => {
  const list = {
    items: [
      { id: 'a', slug: 'a', title: 'A', topic: 'DP', difficulty: 'Easy', points: 100, solved: true },
      { id: 'b', slug: 'b', title: 'B', topic: 'DP', difficulty: 'Hard', points: 300, solved: false },
    ],
  };
  const mine = {
    items: [
      { problem_id: 'a', verdict: 'accepted', points: 90, created_at: new Date().toISOString() },
      { problem_id: 'b', verdict: 'wrong_answer', points: 0, created_at: new Date().toISOString() },
    ],
  };

  const data = problemListFromApi({ list, mine, board: { me: { rank: 12 }, total_users: 500 } });
  assert.equal(data.stats.solved, 1);
  assert.equal(data.stats.total, 2);
  assert.equal(data.stats.acceptance, 50);
  assert.equal(data.stats.rank, 12);
  assert.equal(data.stats.rankTotal, 500);
  assert.equal(data.items[0].slug, 'a');
});

test('statsFrom على تسليمات فاضية ما بيخترعش أرقام', () => {
  const stats = statsFrom({ items: [] }, null, [{}, {}]);
  assert.equal(stats.solved, 0);
  assert.equal(stats.attempts, 0);
  assert.equal(stats.acceptance, 0);
  assert.equal(stats.rank, null);
});

test('contestFromApi بيبني صفوف اللوحة والتغذية من رد الـ API', () => {
  const contest = {
    id: 'c1',
    slug: 'demo-round-3',
    name: 'محاكاة القاهرة التجريبية #3',
    start_time: '2026-12-07T18:00:00.000Z',
    end_time: '2026-12-07T23:00:00.000Z',
    freeze_minutes: 60,
  };

  const { slug, freeze_minutes, ...scoreboardContest } = contest;
  const data = contestFromApi({
    detail: { contest, problems: [{ code: 'A', title: 'أقصر مسار' }] },
    board: {
      contest: scoreboardContest,
      frozen: false,
      columns: ['A', 'B'],
      rows: [
        {
          rank: 1,
          team: 'Ain Shams Falcons',
          team_id: 't1',
          university: 'عين شمس',
          solved: 1,
          penalty: 18,
          cells: {
            A: { status: 'solved', attempts: 1, time: 18, display: '00:18' },
            B: { status: 'untried' },
          },
        },
        {
          rank: 2,
          team: 'Cairo Titans',
          team_id: 't2',
          solved: 0,
          penalty: 0,
          cells: { A: { status: 'attempted', attempts: 2 }, B: { status: 'untried' } },
        },
      ],
    },
    feed: {
      items: [
        { team: 'Ain Shams Falcons', code: 'A', verdict: 'accepted', is_first: true, minutes: 18 },
        { team: 'Cairo Titans', code: 'A', verdict: 'wrong_answer', is_first: false, minutes: 20 },
      ],
    },
    myTeamId: 't1',
  });

  assert.equal(data.slug, 'demo-round-3');
  assert.equal(data.durationMinutes, 300);
  assert.equal(data.freezeAfterMinutes, 240);
  assert.equal(data.frozen, false);
  assert.equal(data.teams, 2);
  assert.equal(data.boardAvailable, true, 'اللوحة موجودة = الحالة الفاضية تقول مفيش فرق مش سجّل الدخول');
  assert.equal(data.feedAvailable, true);

  const [first, second] = data.rows;
  assert.equal(first.me, true);
  assert.equal(second.me, false);
  assert.deepEqual(Object.keys(first.cells), ['A'], 'الخلايا اللي ما اتلمستش مش بتتسرّب للوحة');
  assert.equal(first.cells.A.time, '00:18');
  assert.equal(second.cells.A.status, 'attempted');
  assert.equal(second.cells.A.time, null);

  assert.equal(data.problemList[0].code, 'A');
  assert.equal(data.problemList[0].title, 'أقصر مسار');
  assert.equal(data.problemList[0].solvedBy, 1);
  assert.equal(data.problemList[0].first.team, 'Ain Shams Falcons');

  assert.equal(data.feed[0].kind, 'first');
  assert.match(data.feed[0].text, /أول حل/);
  assert.equal(data.feed[1].kind, 'bad');
});

test('teamFromApi بيبني لوحة المدرب من /api/teams/mine', () => {
  const data = teamFromApi({
    team: { id: 't1', name: 'Ain Shams Falcons', university: 'عين شمس', coach_name: 'حالة سمير' },
    totals: { rank: 3, rank_total: 24 },
    topics: ['DP', 'Graphs'],
    members: [
      {
        id: 'u1',
        name: 'أحمد شريف',
        solved: 168,
        acceptance: 62,
        status: 'active',
        last_active_at: new Date().toISOString(),
        mastery: { DP: 38, Graphs: 84 },
        daily: [1, 2, 3],
      },
      {
        id: 'u2',
        name: 'نور الدين حسن',
        solved: 122,
        acceptance: 64,
        status: 'idle',
        last_active_at: null,
        mastery: { DP: 31, Graphs: 44 },
      },
    ],
    weekly_activity: [
      { day: 'السبت', solved: 34 },
      { day: 'الأحد', solved: 41 },
    ],
  });

  assert.equal(data.team.name, 'Ain Shams Falcons');
  assert.equal(data.team.rank, 3);
  assert.equal(data.team.rankTotal, 24);
  assert.equal(data.members.length, 2);
  assert.equal(data.members[0].initials.length > 0, true);
  assert.deepEqual(data.members[0].trend, [1, 2, 3]);
  assert.equal(data.members[1].idleDays, 0);

  assert.equal(data.stats.active, 1);
  assert.equal(data.stats.totalSolved, 290);
  assert.equal(data.stats.avgAcceptance, 63);
  assert.equal(data.stats.weekTotal, 75);

  assert.deepEqual(data.mastery.u1, [38, 84]);
  assert.ok(data.alerts.length <= 3);
  assert.equal(data.weeklyActivity.length, 2);
});

test('minutesToClock بيرجّع دقايق بصيغة ساعة:دقيقة', () => {
  assert.equal(minutesToClock(0), '00:00');
  assert.equal(minutesToClock(18), '00:18');
  assert.equal(minutesToClock(125), '02:05');
});

test('teamFromApi بينقل الخط الزمني وإحصاء المواضيع', () => {
  const data = teamFromApi({
    team: { id: 't1', name: 'فريق', university: 'عين شمس', coach_name: 'مدرب' },
    members: [
      {
        id: 'm1',
        name: 'أحمد',
        solved: 4,
        acceptance: 50,
        last_active_at: new Date().toISOString(),
        timeline: [{ date: '2026-12-08', day: 'الثلاثاء', attempts: 2, accepted: 1 }],
      },
    ],
    topics: ['DP'],
    topic_stats: [
      { topic: 'DP', attempts: 9, accepted: 3, mastery: 33, members_attempted: 2, members_under_60: 2 },
    ],
    weekly_activity: [{ day: 'السبت', solved: 1 }],
    totals: {},
  });
  assert.equal(data.members[0].timeline[0].attempts, 2);
  assert.equal(data.topicStats[0].mastery, 33);
  assert.equal(data.topicStats[0].membersUnder60, 2);
});

test('contestFromApi: زائر مش مسجل — المسائل بتيجي من تفاصيل المسابقة مش من اللوحة', () => {
  const contest = {
    id: 'c1',
    slug: 'demo-round-3',
    name: 'محاكاة القاهرة التجريبية #3',
    start_time: '2026-12-07T18:00:00.000Z',
    end_time: '2026-12-07T23:00:00.000Z',
    freeze_minutes: 60,
  };

  // نفس اللي بيحصل مع زائر: /scoreboard و /feed بيرجعوا 401، فبتبقى null.
  const data = contestFromApi({
    detail: {
      contest,
      problems: [
        { code: 'A', title: 'فاتورة الكهرباء' },
        { code: 'B', title: 'جدول التدريبات' },
      ],
    },
    board: null,
    feed: null,
    myTeamId: null,
  });

  assert.deepEqual(data.problems, ['A', 'B'], 'المسائل بتظهر حتى من غير لوحة نتائج');
  assert.equal(data.problemList.length, 2);
  assert.equal(data.problemList[1].title, 'جدول التدريبات');
  assert.equal(data.problemList[0].solvedBy, 0);
  assert.equal(data.teams, 0);
  assert.equal(data.rows.length, 0);
  assert.equal(data.boardAvailable, false);
  assert.equal(data.feedAvailable, false);
});

test('problemFromApiDetail بيستخدم الترجمة الإنجليزية لما اللغة إنجليزي', () => {
  const p = problemFromApiDetail(
    {
      ...problemDetail,
      title_en: 'Cheapest Path in the Power Grid',
      statement_en: `## Problem
The city grid story in English.

## Input
The first line holds N and M.

## Output
One line with the cheapest cost, or -1.

## Examples
**Explanation:** The cheapest path costs 9.`,
      input_format_en: 'The first line holds N and M.',
      output_format_en: 'One line with the cheapest cost, or -1.',
      constraints_en: ['2 ≤ N ≤ 100000', '0 ≤ M ≤ 200000'],
      samples: [{ input: '5 6\n1 2 4', output: '9', explanation_en: 'The cheapest path costs 9.' }],
    },
    'en',
  );

  assert.equal(p.lang, 'en');
  assert.equal(p.bilingual.en, true);
  assert.equal(p.title, 'Cheapest Path in the Power Grid');
  assert.match(p.statement.intro.join(' '), /grid story in English/);
  assert.equal(p.statement.input, 'The first line holds N and M.');
  assert.deepEqual(p.statement.constraints, ['2 ≤ N ≤ 100000', '0 ≤ M ≤ 200000']);
  assert.equal(p.statement.samples[0].note, 'The cheapest path costs 9.');
});

test('problemFromApiDetail بيرجع للعربي لو الترجمة لسه ماجتش', () => {
  const p = problemFromApiDetail({ ...problemDetail, title_en: 'Power Grid' }, 'en');

  assert.equal(p.lang, 'ar');
  assert.equal(p.bilingual.en, false);
  assert.equal(p.title, problemDetail.title);
  assert.match(p.statement.input, /N و M/);
  assert.match(p.statement.samples[0].note, /أرخص مسار/);
});

test('contestClock بيقرا بتوقيت القاهرة مهما كان توقيت الجهاز', () => {
  // 16:00 UTC = 18:00 في القاهرة، وده وقت بداية محاكاة الهاكاثون.
  assert.equal(contestClock('2026-12-16T16:00:00+00:00'), '6:00 م');
  assert.equal(contestClock('2026-12-16T16:00:00Z'), '6:00 م');
  // 05:30 UTC = 07:30 ص في القاهرة (صيف/شتا مصر +02:00).
  assert.equal(contestClock('2026-12-16T05:30:00Z'), '7:30 ص');
  // نص مش تاريخ → شرطة، مش Invalid Date.
  assert.equal(contestClock('مش تاريخ'), '—');
  assert.equal(contestClock(null), '—');
});

// ---------------------------------------------------------------------------
// بادج التجميد في صفحة المسابقة كان بيعرض مدة («121:00») مكان الساعة.
// ---------------------------------------------------------------------------
import { freezeClock } from './adapters.js';

test('freezeClock: ساعة بداية التجميد بتوقيت القاهرة، مش مدة', () => {
  // مسابقة ٥ أيام تنتهي ٢٢:٠٠ UTC وفريز ٦٠ دقيقة → يبدأ ٢١:٠٠ UTC = ١١:٠٠ م القاهرة
  assert.equal(freezeClock({ endAt: '2026-12-20T22:00:00Z', freezeMinutes: 60 }), '11:00 م');
  // نفس الساعة بغض النظر عن طول المسابقة (ده اللي كان بيغلط)
  assert.equal(freezeClock({ endAt: '2026-12-20T22:00:00Z', freezeMinutes: 60 }), '11:00 م');
  assert.equal(freezeClock({ endAt: '2026-12-01T13:00:00Z', freezeMinutes: 60 }), '2:00 م');
});

test('freezeClock: من غير تجميد أو مواعيد غلط → null', () => {
  assert.equal(freezeClock({ endAt: '2026-12-20T22:00:00Z', freezeMinutes: 0 }), null);
  assert.equal(freezeClock({ endAt: 'نص مش تاريخ', freezeMinutes: 60 }), null);
  assert.equal(freezeClock({}), null);
});

// ---------------------------------------------------------------------------
// سلسلة الأيام كانت بتتحسب بتوقيت جهاز المستخدم، فتسليم ١٢:٣٠ بالليل بتوقيت
// القاهرة (٢٢:٣٠ UTC) كان بيتحسب يوم تاني على أي جهاز على UTC.
// ---------------------------------------------------------------------------
import { streakFrom, cairoDayKey } from './adapters.js';

const sub = (iso, verdict = 'accepted') => ({ verdict, created_at: iso });

test('cairoDayKey: منتصف الليل بالقاهرة = اليوم الجديد حتى لو UTC لسه اليوم اللي فات', () => {
  assert.equal(cairoDayKey('2026-12-16T22:30:00Z'), '2026-12-17');
  assert.equal(cairoDayKey('2026-12-16T21:00:00Z'), '2026-12-16');
  assert.equal(cairoDayKey('نص مش تاريخ'), null);
});

test('سلسلة الأيام بتتحسب بتوقيت القاهرة مش بتوقيت الجهاز', () => {
  const now = new Date('2026-12-17T10:00:00Z'); // ١٢:٠٠ ظهر القاهرة
  // ١٧ و١٦ و١٥ ديسمبر بالقاهرة (الأول ٢٢:٣٠ UTC يوم ١٦)
  const subs = [
    sub('2026-12-16T22:30:00Z'), // ١٧ ديسمبر ١٢:٣٠ ص بالقاهرة
    sub('2026-12-16T20:00:00Z'), // ١٦ ديسمبر ١٠:٠٠ م
    sub('2026-12-15T19:00:00Z'), // ١٥ ديسمبر ٩:٠٠ م
  ];
  assert.equal(streakFrom(subs, now), 3);
});

test('السلسلة بتكمل لو مفيش تسليم النهاردة ولسه فيه إمبارح', () => {
  const now = new Date('2026-12-17T10:00:00Z');
  assert.equal(streakFrom([sub('2026-12-16T09:00:00Z'), sub('2026-12-15T09:00:00Z')], now), 2);
});

test('يوم ناقص في النص بيقطع السلسلة', () => {
  const now = new Date('2026-12-17T10:00:00Z');
  const subs = [sub('2026-12-17T08:00:00Z'), sub('2026-12-15T08:00:00Z')];
  assert.equal(streakFrom(subs, now), 1);
});

test('التسليمات الغلط والتواريخ الغلط مش بتتحسب', () => {
  const now = new Date('2026-12-17T10:00:00Z');
  assert.equal(streakFrom([sub('2026-12-17T08:00:00Z', 'wrong_answer')], now), 0);
  assert.equal(streakFrom([sub('مش تاريخ'), sub('2026-12-17T08:00:00Z')], now), 1);
  assert.equal(streakFrom([], now), 0);
  assert.equal(streakFrom(null, now), 0);
});

// ---------------------------------------------------------------------------
// «أول حل» في المسابقة كان بيتقارن كنص، فمسابقة ٥ أيام (أكتر من ١٠٠ ساعة)
// كانت بتسمّي الفريق الغلط أول حل.
// ---------------------------------------------------------------------------
import { clockMinutes, cairoTimeLabel, whenLabel, cairoDateTime } from './adapters.js';

test('clockMinutes: تحويل وقت العرض لدقايق رقميّة', () => {
  assert.equal(clockMinutes('00:30'), 30);
  assert.equal(clockMinutes('100:30'), 6030);
  assert.equal(clockMinutes('121:00'), 7260);
  assert.equal(clockMinutes('01:02:30'), 62.5);
  assert.equal(clockMinutes(''), Number.POSITIVE_INFINITY);
  assert.equal(clockMinutes(null), Number.POSITIVE_INFINITY);
  assert.equal(clockMinutes('مش وقت'), Number.POSITIVE_INFINITY);
});

test('أول حل بيتحدد بالوقت الرقمي مش بالنص في مسابقة طويلة', () => {
  const board = {
    contest: { id: 'c1', slug: 'long', name: 'خمس أيام', start_time: '2026-12-15T00:00:00Z', end_time: '2026-12-20T02:00:00Z' },
    columns: ['A'],
    rows: [
      { rank: 2, team: 'فريق متأخر', solved: 1, penalty: 6030, team_id: 't2', cells: { A: { status: 'solved', attempts: 1, display: '100:30' } } },
      { rank: 1, team: 'فريق أسرع', solved: 1, penalty: 5940, team_id: 't1', cells: { A: { status: 'solved', attempts: 1, display: '99:00' } } },
    ],
  };
  const view = contestFromApi({ detail: { problems: [{ code: 'A', slug: 'a', title: 'أ' }] }, board });
  assert.equal(view.problemList[0].first.team, 'فريق أسرع');
  assert.equal(view.problemList[0].first.time, '99:00');
});

test('كارت حالة المسائل بيقول حالتي أنا في كل مسألة (مش مجموع الفرق بس)', () => {
  const board = {
    contest: { id: 'c1', slug: 'c', name: 'جولة', start_time: '2026-12-15T00:00:00Z', end_time: '2026-12-15T02:00:00Z' },
    columns: ['A', 'B', 'C'],
    rows: [
      { rank: 1, team: 'فريقي', solved: 1, penalty: 20, team_id: 't1', cells: { A: { status: 'solved', attempts: 1, display: '00:20' }, B: { status: 'tried', attempts: 2 } } },
      { rank: 2, team: 'فريق تاني', solved: 0, penalty: 0, team_id: 't2', cells: { A: { status: 'solved', attempts: 3, display: '00:50' } } },
    ],
  };
  const detail = { problems: [{ code: 'A', slug: 'a', title: 'أ' }, { code: 'B', slug: 'b', title: 'ب' }, { code: 'C', slug: 'c', title: 'ج' }] };
  const mine = contestFromApi({ detail, board, myTeamId: 't1' });
  const byCode = Object.fromEntries(mine.problemList.map((p) => [p.code, p.mine]));
  assert.deepEqual(byCode, { A: 'solved', B: 'tried', C: 'untried' });

  // من غير فريق (زائر/فردي): مفيش حالة شخصية
  const none = contestFromApi({ detail, board, myTeamId: null });
  assert.deepEqual(none.problemList.map((p) => p.mine), [null, null, null]);
});

test('cairoTimeLabel: أي وقت بيتعرض بتوقيت القاهرة', () => {
  assert.equal(cairoTimeLabel('2026-12-17T06:44:53Z'), '8:44 ص');
  assert.equal(cairoTimeLabel('2026-12-17T21:05:00Z'), '11:05 م');
  assert.equal(cairoTimeLabel(null), '—');
  assert.equal(cairoTimeLabel('مش تاريخ'), '—');
});

test('whenLabel: اليوم والساعة بتوقيت القاهرة مش بتوقيت الجهاز', () => {
  // «دلوقتي» ثابتة: ١ ديسمبر ٢٠٢٦، ١١:٣٠ م بتوقيت القاهرة (٢١:٣٠ UTC).
  const now = new Date('2026-12-01T21:30:00Z');
  assert.equal(whenLabel('2026-12-01T21:05:00Z', now), 'اليوم 11:05 م');
  assert.equal(whenLabel('2026-11-30T21:30:00Z', now), 'أمس 11:30 م');
  assert.equal(whenLabel('2026-11-29T12:00:00Z', now), 'منذ 2 يوم');
  assert.equal(whenLabel(null, now), '—');
  assert.equal(whenLabel('مش تاريخ', now), '—');
});

test('whenLabel: يوم القاهرة مش يوم UTC', () => {
  // ١٢:٣٠ ص بتوقيت القاهرة يوم ١ ديسمبر، ولسه ٣٠ نوفمبر على جهاز UTC.
  const now = new Date('2026-11-30T22:30:00Z');
  assert.equal(whenLabel('2026-11-30T22:05:00Z', now), 'اليوم 12:05 ص');
  assert.equal(whenLabel('2026-11-30T20:30:00Z', now), 'أمس 10:30 م');
});

test('cairoDateTime: تاريخ ووقت بتوقيت القاهرة', () => {
  assert.equal(cairoDateTime('2026-12-17T21:05:00Z'), '2026-12-17 23:05');
  assert.equal(cairoDateTime('2026-12-17T22:30:00Z'), '2026-12-18 00:30');
  assert.equal(cairoDateTime(null), '—');
  assert.equal(cairoDateTime('مش تاريخ'), '—');
});

test('profileFromApi: الاسم الفاضي بيفضل فاضي عشان الصفحة تحط النص البديل المترجم', () => {
  const data = profileFromApi({ profile: { id: 'u1', handle: 'moataz' }, mine: { items: [] }, list: { items: [] } });
  // لو الاسم رجع «مستخدم» جاهز، الصفحة بتعرضه زي ما هو في واجهة إنجليزي.
  assert.equal(data.user.name, '');
  const named = profileFromApi({ profile: { id: 'u1', name: 'Moataz Mohamed' }, mine: { items: [] }, list: { items: [] } });
  assert.equal(named.user.name, 'Moataz Mohamed');
});

/* ============ البروفايل العام ============ */

test('رد مفيهوش مستخدم = null مش صفحة واقعة', () => {
  // ده الباج اللي كان بيوقّع /u/<handle>: `const { user } = data` على جسم
  // فاضي، وبعدها `user.name` → TypeError وشاشة «الصفحة وقعت».
  assert.equal(publicProfileFromApi(undefined), null);
  assert.equal(publicProfileFromApi(null), null);
  assert.equal(publicProfileFromApi({}), null);
  assert.equal(publicProfileFromApi({ items: [], total: 0 }), null);
  assert.equal(publicProfileFromApi({ user: null }), null);
  assert.equal(publicProfileFromApi({ user: {} }), null);
});

test('بروفايل كامل بيتحوّل زي ما الصفحة متوقعة', () => {
  const profile = publicProfileFromApi({
    user: { name: 'Moataz', handle: 'moataz', university: 'BATU', avatar_url: 'https://x/a.png' },
    rank: 3,
    total_ranked: 120,
    score: 940,
    solved: 88,
    easy: 40,
    medium: 30,
    hard: 18,
    recent: [
      { problem_id: 'two-sum', title: 'Two Sum', difficulty: 'Easy', points: 10 },
      { problem_id: 'graph-1', title: 'Graph 1', difficulty: 'Hard' },
    ],
  });
  assert.equal(profile.user.name, 'Moataz');
  assert.equal(profile.user.avatarUrl, 'https://x/a.png');
  assert.equal(profile.rank, 3);
  assert.equal(profile.totalRanked, 120);
  assert.equal(profile.hard, 18);
  assert.deepEqual(profile.recent.map((r) => r.problemId), ['two-sum', 'graph-1']);
  assert.equal(profile.recent[1].points, 0, 'نقط ناقصة = 0 مش undefined');
});

test('بروفايل ناقص الأرقام مايطلّعش NaN', () => {
  // Math.max(undefined, 1) = NaN و`width: NaN%` بيكسر شريط التوزيع.
  const profile = publicProfileFromApi({ user: { handle: 'someone' } });
  assert.ok(profile);
  assert.equal(profile.user.name, 'someone', 'الـ handle بديل للاسم');
  for (const key of ['score', 'solved', 'easy', 'medium', 'hard', 'totalRanked']) {
    assert.equal(Number.isFinite(profile[key]), true, `${key} لازم يبقى رقم`);
  }
  assert.equal(profile.rank, null, 'مفيش مركز = null (بتتعرض كـ «—»)');
  assert.deepEqual(profile.recent, []);
  assert.equal(Math.max(profile.easy, profile.medium, profile.hard, 1), 1);
});

test('عناصر recent من غير problem_id بتتشال', () => {
  const profile = publicProfileFromApi({
    user: { name: 'X' },
    recent: [{ title: 'بلا معرّف' }, { problem_id: 'p1', title: 'P1' }],
  });
  assert.equal(profile.recent.length, 1);
  assert.equal(profile.recent[0].problemId, 'p1');
});

/* ============ عدّاد «محلولة» في بنك المسائل ============ */

test('بنك المسائل: «محلولة» بيتعدّ من كل المسائل مش من آخر ١٠٠ تسليم', () => {
  // ٣ مسائل محلولة من ٣ (القايمة كاملة) — و«mine» فيه آخر تسليمين بس،
  // فالعدّ القديم كان بيقول ١ أو ٢ بدل ٣.
  const list = {
    total: 3,
    items: [
      { id: 'p1', slug: 'p1', solved: true },
      { id: 'p2', slug: 'p2', solved: true },
      { id: 'p3', slug: 'p3', solved: true },
    ],
  };
  const mine = { items: [{ problem_id: 'p1', verdict: 'accepted' }, { problem_id: 'p3', verdict: 'accepted' }] };
  const out = problemListFromApi({ list, mine, board: null });
  assert.equal(out.stats.solved, 3);
  assert.equal(out.stats.total, 3);
});

test('بنك المسائل: صفحة جزئية مايتعدّش منها (بيرجع لتسليمات الطالب)', () => {
  const list = { total: 1048, items: [{ id: 'p1', slug: 'p1', solved: true }, { id: 'p2', slug: 'p2', solved: false }] };
  const mine = { items: [{ problem_id: 'p1', verdict: 'accepted' }, { problem_id: 'p9', verdict: 'accepted' }] };
  const out = problemListFromApi({ list, mine, board: null });
  assert.equal(out.stats.solved, 2, 'من تسليمات الطالب مش من الصفحة');
  assert.equal(out.stats.total, 1048);
});

test('بنك المسائل: زائر من غير تسليمات = صفر محلولة', () => {
  const list = { total: 2, items: [{ id: 'p1', slug: 'p1' }, { id: 'p2', slug: 'p2' }] };
  const out = problemListFromApi({ list, mine: { items: [] }, board: null });
  assert.equal(out.stats.solved, 0);
});

/* ============ البروفايل: نفس عدّاد «محلولة» ============ */

test('البروفايل: «مسائل محلولة» من كل المسائل مش آخر ١٠٠ تسليم', () => {
  const list = {
    total: 3,
    items: [
      { id: 'p1', slug: 'p1', title: 'P1', solved: true },
      { id: 'p2', slug: 'p2', title: 'P2', solved: true },
      { id: 'p3', slug: 'p3', title: 'P3', solved: true },
    ],
  };
  // آخر تسليمين بس في `mine` — العدّ القديم كان بيقول ٢.
  const mine = { items: [{ problem_id: 'p1', verdict: 'accepted' }, { problem_id: 'p2', verdict: 'accepted' }] };
  const out = profileFromApi({ profile: { name: 'Moataz' }, mine, list, board: null, team: null });
  assert.equal(out.stats.solved, 3);
  assert.deepEqual(out.solvedProblems.map((p) => p.id).sort(), ['p1', 'p2', 'p3']);
});

test('profileFromApi: حساب جديد من غير أي تسليم مش بيقول «0%» في خطة الأسبوع', () => {
  const empty = profileFromApi({ profile: { name: 'Moataz' }, mine: { items: [] }, list: { items: [] } });
  const goal = empty.weeklyPlan.find((w) => w.title === 'نسبة قبول 70% أو أكتر');
  assert.equal(goal.done, '—', 'مفيش نسبة قبل أول تسليم');
  assert.equal(goal.value, 0);

  // أول ما يبقى فيه محاولة، النسبة الحقيقية بترجع تظهر.
  const withAttempt = profileFromApi({
    profile: { name: 'Moataz' },
    mine: { items: [{ problem_id: 'p1', verdict: 'accepted' }, { problem_id: 'p2', verdict: 'wrong_answer' }] },
    list: { items: [{ id: 'p1', slug: 'p1', title: 'P1' }, { id: 'p2', slug: 'p2', title: 'P2' }] },
  });
  const goal2 = withAttempt.weeklyPlan.find((w) => w.title === 'نسبة قبول 70% أو أكتر');
  assert.equal(goal2.done, '50%');
  assert.equal(goal2.value, 50);
});

test('statsFrom: قايمة جزئية أو من غير إجمالي بترجع لتسليمات الطالب', () => {
  const items = [{ id: 'p1', solved: true }, { id: 'p2', solved: false }];
  const mine = { items: [{ problem_id: 'p1', verdict: 'accepted' }, { problem_id: 'p7', verdict: 'accepted' }] };
  assert.equal(statsFrom(mine, null, items, 1048).solved, 2, 'صفحة جزئية');
  assert.equal(statsFrom(mine, null, items).solved, 2, 'من غير إجمالي');
  assert.equal(statsFrom(mine, null, items, 2).solved, 1, 'قايمة كاملة');
});

test('statsFrom: النقاط مش بتتحسب مرتين لو نفس المسألة اتحلت مرتين', () => {
  const mine = {
    items: [
      { id: 's1', verdict: 'accepted', problem_id: 'p1', points: 100 },
      { id: 's2', verdict: 'accepted', problem_id: 'p1', points: 100 },
      { id: 's3', verdict: 'accepted', problem_id: 'p2', points: 50 },
      { id: 's4', verdict: 'wrong_answer', problem_id: 'p3', points: 0 },
    ],
  };
  const stats = statsFrom(mine, null, [], 3);
  assert.equal(stats.points, 150, 'p1 مرة واحدة (100) + p2 (50)');
  assert.equal(stats.solved, 2);
  // لو الترتيب محمّل، رقمه هو المرجع (بيتحسب على السيرفر من مسائل مختلفة).
  const withBoard = statsFrom(mine, { me: { rank: 3, points: 120 } }, [], 3);
  assert.equal(withBoard.points, 120);
});

// شبكة النشاط بتتجمّع بأيام القاهرة زي السلسلة، مش بأيام جهاز الطالب.
test('activityGridFrom: التسليم بعد نص الليل بالقاهرة يقع في يوم القاهرة', () => {
  // now = ١٢:٠٠ بالقاهرة يوم ١٨ ديسمبر.
  const now = new Date('2026-12-18T10:00:00Z');
  // ٢٢:٣٠ UTC يوم ١٧ = ١٢:٣٠ بعد نص الليل يوم ١٨ بالقاهرة.
  const grid = activityGridFrom([{ verdict: 'accepted', created_at: '2026-12-17T22:30:00Z' }], now);
  assert.equal(grid.length, 20);
  assert.equal(grid[19].length, 7);
  assert.equal(grid[19][6], 1, 'النهاردة بالقاهرة');
  assert.equal(grid[19][5], 0, 'إمبارح مش المفروض يتلوّن');
});

test('activityGridFrom: التسليمات المرفوضة والقيم الباظة مش بتتحسب', () => {
  const now = new Date('2026-12-18T10:00:00Z');
  const grid = activityGridFrom(
    [
      { verdict: 'wrong', created_at: '2026-12-18T09:00:00Z' },
      { verdict: 'accepted', created_at: 'مش تاريخ' },
      null,
    ],
    now,
  );
  assert.deepEqual(grid[19], [0, 0, 0, 0, 0, 0, 0]);
});

test('activityGridFrom: شبكة فاضية من غير تسليمات', () => {
  const grid = activityGridFrom([], new Date('2026-12-18T10:00:00Z'));
  assert.equal(grid.length, 20);
  assert.equal(grid.flat().every((v) => v === 0), true);
});

test('problemFromApiDetail reads expected_output too (current API shape)', () => {
  const p = problemFromApiDetail({
    ...problemDetail,
    samples: [{ input: '5 6', expected_output: '11' }],
  });
  assert.equal(p.statement.samples[0].output, '11');
});

test('teamFromApi بينقل handle العضو (لوحته بتفتح بروفايله العام)', () => {
  const data = teamFromApi({
    team: { id: 't1', name: 'Cairo Falcons' },
    viewer_role: 'coach',
    members: [
      { id: 'u1', name: 'Sara', handle: 'sara', solved: 3 },
      { id: 'u2', name: 'Omar', solved: 1 },
    ],
  });
  assert.equal(data.members[0].handle, 'sara');
  assert.equal(data.members[1].handle, null);
});

test('problemFromApiDetail بينقل خصم التلميح الجاي (وبيرجع null لو مش رقم)', () => {
  const base = { id: 'p1', slug: 'sum-two', title: 'مجموع', points: 200, hints: [], hints_total: 2 };
  assert.equal(problemFromApiDetail({ ...base, next_hint_penalty_pct: 15 }).nextHintPenaltyPct, 15);
  assert.equal(problemFromApiDetail({ ...base, next_hint_penalty_pct: null }).nextHintPenaltyPct, null);
  assert.equal(problemFromApiDetail(base).nextHintPenaltyPct, null);
});
