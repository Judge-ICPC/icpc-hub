import test from 'node:test';
import assert from 'node:assert/strict';
import { userLeaderboard, teamLeaderboard, pickHandleMatch, filterBoardRows, viewerRow } from '../src/lib/ranking.js';

test('ترتيب الطلاب: مسائل مختلفة مش عدد تسليمات', () => {
  const submissions = [
    { user_id: 'a', problem_id: 'p1', verdict: 'accepted' },
    { user_id: 'a', problem_id: 'p1', verdict: 'accepted' },
    { user_id: 'b', problem_id: 'p1', verdict: 'accepted' },
    { user_id: 'b', problem_id: 'p2', verdict: 'accepted' },
    { user_id: 'c', problem_id: 'p1', verdict: 'wrong_answer' },
  ];
  const board = userLeaderboard(submissions, { totalUsers: 10, userId: 'a' });

  assert.equal(board.total_users, 10);
  assert.equal(board.top[0].user_id, 'b');
  assert.equal(board.top[0].solved, 2);
  assert.equal(board.me.rank, 2);
  assert.equal(board.me.solved, 1);
  assert.equal(board.top.find((row) => row.user_id === 'c'), undefined);
});

test('طالب لسه ماحلش: rank = null', () => {
  const board = userLeaderboard([], { totalUsers: 5, userId: 'x' });
  assert.equal(board.me.rank, null);
  assert.equal(board.me.solved, 0);
});

test('ترتيب الفرق: مسائل مختلفة لكل فريق', () => {
  const teams = [{ id: 't1' }, { id: 't2' }];
  const members = [
    { team_id: 't1', user_id: 'a' },
    { team_id: 't1', user_id: 'b' },
    { team_id: 't2', user_id: 'c' },
  ];
  const submissions = [
    { user_id: 'a', problem_id: 'p1', verdict: 'accepted' },
    { user_id: 'b', problem_id: 'p1', verdict: 'accepted' }, // نفس المسألة = مش بتتعد مرتين
    { user_id: 'b', problem_id: 'p2', verdict: 'accepted' },
    { user_id: 'c', problem_id: 'p1', verdict: 'accepted' },
  ];

  const rank = teamLeaderboard({ submissions, members, teams, teamId: 't2' });
  assert.equal(rank.rank, 2);
  assert.equal(rank.rank_total, 2);
  assert.equal(rank.solved, 1);

  const first = teamLeaderboard({ submissions, members, teams, teamId: 't1' });
  assert.equal(first.rank, 1);
  assert.equal(first.solved, 2);
});

test('فريق من غير تسليمات بيظهر في الترتيب بآخر مركز', () => {
  const rank = teamLeaderboard({
    submissions: [],
    members: [{ team_id: 't1', user_id: 'a' }],
    teams: [{ id: 't1' }, { id: 't2' }],
    teamId: 't2',
  });
  assert.equal(rank.rank_total, 2);
  assert.equal(rank.solved, 0);
});

test('pickHandleMatch: بياخد المطابق بالظبط بس، مش مطابق الـwildcard', () => {
  const rows = [{ id: '1', handle: 'mtz_student1' }, { id: '2', handle: 'Mtz_Student1' }];
  assert.equal(pickHandleMatch(rows, 'mtz_student1')?.id, '1');
  assert.equal(pickHandleMatch(rows, 'MTZ_STUDENT1')?.id, '1');
  // `_` في الطلب مش wildcard: مفيش تطابق بالظبط = null (404)، مش بروفايل حد تاني
  assert.equal(pickHandleMatch(rows, 'mtz_student_'), null);
  assert.equal(pickHandleMatch([], 'x'), null);
  assert.equal(pickHandleMatch(null, 'x'), null);
  assert.equal(pickHandleMatch(rows, ''), null);
});


// ---- بحث الترتيب (بالاسم أو الـ handle) ----

const boardRows = [
  { rank: 1, name: 'فريق JudgeCraft', handle: 'judgecraft_team', score: 400 },
  { rank: 2, name: "Moa'az QA Student", handle: 'miraqa_student', score: 300 },
  { rank: 3, name: 'أحمد عيد', handle: 'ahmed_eid', score: 200 },
];

test('بحث الترتيب بالاسم العربي', () => {
  assert.deepEqual(filterBoardRows(boardRows, 'أحمد').map((r) => r.handle), ['ahmed_eid']);
});

test('بحث الترتيب بالـ handle وبحروف كبيرة', () => {
  assert.deepEqual(filterBoardRows(boardRows, 'AHMED').map((r) => r.handle), ['ahmed_eid']);
  assert.deepEqual(filterBoardRows(boardRows, '@judgecraft').map((r) => r.handle), ['judgecraft_team']);
});

test('بحث جزئي وكذا نتيجة', () => {
  assert.equal(filterBoardRows(boardRows, 'student').length, 1);
  assert.equal(filterBoardRows(boardRows, 'a').length >= 2, true);
});

test('بحث فاضي بيرجّع كل الصفوف زي ما هي', () => {
  assert.equal(filterBoardRows(boardRows, '').length, 3);
  assert.equal(filterBoardRows(boardRows, '   ').length, 3);
  assert.equal(filterBoardRows(boardRows, null).length, 3);
  assert.equal(filterBoardRows(null, 'x').length, 0);
});

test('تشكيل عربي أو تطويل في الاسم ما يمنعش المطابقة', () => {
  const withDiacritics = [{ rank: 1, name: 'أَحْمَد عَيد', handle: 'ahmed_eid' }];
  assert.equal(filterBoardRows(withDiacritics, 'احمد').length, 1);
  assert.equal(filterBoardRows([{ rank: 1, name: 'محـــمد', handle: 'm' }], 'محمد').length, 1);
});

test('بحث مش موجود بيرجّع قايمة فاضية', () => {
  assert.deepEqual(filterBoardRows(boardRows, 'zzz'), []);
});

test('صف المستخدم في الترتيب بيفضل معروف لو بره الصفحة', () => {
  // نفس شكل الصفوف اللي publicBoardRows بيرجّعها: النقاط في `score`.
  const rows = [
    { user_id: 'u1', rank: 1, score: 400, solved: 4, handle: 'a', name: 'A' },
    { user_id: 'u2', rank: 234, score: 100, solved: 1, handle: 'moataz', name: 'Moataz' },
  ];
  assert.deepEqual(viewerRow(rows, 'u2'), { rank: 234, points: 100, solved: 1, handle: 'moataz', name: 'Moataz' });
  assert.equal(viewerRow(rows, 'nobody'), null, 'لسه مش في الترتيب');
  assert.equal(viewerRow(rows, null), null);
  assert.equal(viewerRow([], 'u2'), null);
  assert.equal(viewerRow([null, { user_id: 'u2', rank: 5 }], 'u2').points, 0, 'حقول ناقصة بتترجع أصفار');
});
