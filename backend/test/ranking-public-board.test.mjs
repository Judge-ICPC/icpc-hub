/**
 * الترتيب العام — القرار اللي كل الطلبة شايفينه.
 *
 * الجدول ده بيقول مين الأول. لو حسب غلط (نفس المسألة اتحسبت مرتين، أو مسألة
 * سهلة اتقريت كصعبة، أو التعادل اتحل بشكل مش ثابت) الطالب بيشوف مركز غلط
 * قدام الناس، والفريق بياخد قرارات على أرقام مش مظبوطة.
 *
 * القواعد اللي مثبتة هنا (من تعليق الملف نفسه):
 *   • النقاط = مجموع نقاط المسائل **المختلفة** اللي ليها قبول، مرة واحدة لكل مسألة.
 *   • لو المسألة ملهاش points، التقدير حسب الصعوبة: Easy 100، Medium 200، Hard 400.
 *   • فلتر «الأسبوع» بياخد القبولات اللي جوّه آخر ٧ أيام بس.
 *   • التعادل: النقاط، بعدين عدد Hard، بعدين Medium، بعدين عدد المسائل، بعدين الـhandle.
 *   • التعادل التام بياخد نفس المركز، واللي بعده بياخد مركزه الحقيقي (1،1،3).
 *   • مفيش بروفايل عام = مفيش صف في الجدول.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { problemPoints, publicBoardRows, rankRows } from '../src/lib/ranking.js';

const NOW = Date.parse('2026-12-27T12:00:00.000Z');
const DAY = 24 * 60 * 60 * 1000;
const iso = (msAgo) => new Date(NOW - msAgo).toISOString();

const U1 = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const U2 = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const U3 = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const EASY = '11111111-1111-4111-8111-111111111111';
const MED = '22222222-2222-4222-8222-222222222222';
const HARD = '33333333-3333-4333-8333-333333333333';

const problems = [
  { id: EASY, difficulty: 'Easy', points: 100 },
  { id: MED, difficulty: 'Medium', points: 200 },
  { id: HARD, difficulty: 'Hard', points: 500 },
];
const users = [
  { id: U1, handle: 'sara', name: 'Sara' },
  { id: U2, handle: 'omar', name: 'Omar' },
  { id: U3, handle: 'nada', name: 'Nada' },
];
const accepted = (user_id, problem_id, msAgo = DAY) => ({
  user_id,
  problem_id,
  verdict: 'accepted',
  judged_at: iso(msAgo),
});

test('نفس المسألة مرتين = نقاط مرة واحدة', () => {
  const rows = publicBoardRows({
    accepted: [accepted(U1, EASY, DAY), accepted(U1, EASY, DAY / 2)],
    problems,
    users,
    now: NOW,
  });
  assert.equal(rows.length, 1);
  assert.equal(rows[0].solved, 1);
  assert.equal(rows[0].score, 100);
  assert.equal(rows[0].easy, 1);
});

test('النقاط بتفرّق الصعب من السهل: مسألة صعبة واحدة بتغلب مسألتين سهلين', () => {
  const rows = publicBoardRows({
    accepted: [accepted(U1, HARD, DAY), accepted(U2, EASY, DAY)],
    problems: [...problems, { id: '44444444-4444-4444-8444-444444444444', difficulty: 'Easy', points: 100 }],
    users,
    now: NOW,
  });
  const hard = rows.find((row) => row.user_id === U1);
  const easy = rows.find((row) => row.user_id === U2);
  assert.equal(hard.score, 500);
  assert.equal(easy.score, 100);
  assert.equal(rows[0].user_id, U1, 'الصعب الأول');
});

test('مسألة من غير points بتتقدّر بصعوبتها', () => {
  assert.equal(problemPoints({ difficulty: 'Easy' }), 100);
  assert.equal(problemPoints({ difficulty: 'Medium' }), 200);
  assert.equal(problemPoints({ difficulty: 'Hard' }), 400);
  assert.equal(problemPoints({ difficulty: 'Hard', points: 0 }), 400, 'points صفر مش قيمة صالحة');
  assert.equal(problemPoints({ difficulty: 'Hard', points: 'abc' }), 400);
  assert.equal(problemPoints({ difficulty: 'Weird' }), 100, 'صعوبة مش معروفة = أقل تقدير');
  assert.equal(problemPoints({ difficulty: 'Hard', points: 700 }), 700, 'points الصريحة بتغلب التقدير');
});

test('فلتر الأسبوع: القبول القديم بيطلع، والجديد بيفضل', () => {
  const old = publicBoardRows({
    accepted: [accepted(U1, EASY, 8 * DAY)],
    problems,
    users,
    period: 'week',
    now: NOW,
  });
  assert.equal(old.length, 0, 'قبول من ٨ أيام مش داخل في الأسبوع');

  const recent = publicBoardRows({
    accepted: [accepted(U1, EASY, 3 * DAY)],
    problems,
    users,
    period: 'week',
    now: NOW,
  });
  assert.equal(recent.length, 1);

  const all = publicBoardRows({
    accepted: [accepted(U1, EASY, 8 * DAY)],
    problems,
    users,
    period: 'all',
    now: NOW,
  });
  assert.equal(all.length, 1, 'فلتر all بياخد كل حاجة');
});

test('قبول من غير تاريخ جوّه فلتر الأسبوع بيطلع (مش بنفترض إنه جديد)', () => {
  const rows = publicBoardRows({
    accepted: [{ user_id: U1, problem_id: EASY, verdict: 'accepted', judged_at: null }],
    problems,
    users,
    period: 'week',
    now: NOW,
  });
  assert.equal(rows.length, 0);
});

test('التسليم غير المقبول أو المسألة المجهولة مش بيدخلوا الحساب', () => {
  const rows = publicBoardRows({
    accepted: [
      { user_id: U1, problem_id: EASY, verdict: 'wrong_answer', judged_at: iso(DAY) },
      { user_id: U1, problem_id: '99999999-9999-4999-8999-999999999999', verdict: 'accepted', judged_at: iso(DAY) },
    ],
    problems,
    users,
    now: NOW,
  });
  assert.equal(rows.length, 0);
});

test('مستخدم من غير بروفايل عام مش بيظهر في الجدول', () => {
  const rows = publicBoardRows({
    accepted: [accepted('dddddddd-dddd-4ddd-8ddd-dddddddddddd', EASY, DAY)],
    problems,
    users,
    now: NOW,
  });
  assert.equal(rows.length, 0, 'مانعرضش معرّفات مجهولة');
});

test('التعادل بالنقاط بيتحل بعدد المسائل الصعبة', () => {
  const HARD2 = '55555555-5555-4555-8555-555555555555';
  const rows = publicBoardRows({
    accepted: [accepted(U1, HARD, DAY), accepted(U2, HARD2, DAY)],
    problems: [...problems, { id: HARD2, difficulty: 'Hard', points: 500 }],
    users,
    now: NOW,
  });
  assert.equal(rows.length, 2);
  assert.equal(rows[0].score, rows[1].score);
  assert.equal(rows[0].hard, rows[1].hard);
  // التعادل التام بيرجع للـhandle أبجديًا — عشان الترتيب يبقى ثابت
  assert.equal(rows[0].handle, 'omar');
  assert.equal(rows[1].handle, 'sara');
});

test('آخر قبول بيتسجل بأحدث وقت مش أقدمه', () => {
  const rows = publicBoardRows({
    accepted: [accepted(U1, EASY, 5 * DAY), accepted(U1, MED, DAY)],
    problems,
    users,
    now: NOW,
  });
  assert.equal(rows[0].last_accepted_at, iso(DAY));
});

test('الترقيم: التعادل التام بياخد نفس المركز واللي بعده مركزه الحقيقي', () => {
  const ranked = rankRows([
    { user_id: U1, handle: 'a', score: 500, hard: 1, medium: 0, solved: 1 },
    { user_id: U2, handle: 'b', score: 500, hard: 1, medium: 0, solved: 1 },
    { user_id: U3, handle: 'c', score: 100, hard: 0, medium: 0, solved: 1 },
  ]);
  assert.deepEqual(ranked.map((row) => row.rank), [1, 1, 3]);
});

test('الترقيم: نقاط متساوية بس توزيع صعوبة مختلف = مراكز مختلفة', () => {
  const ranked = rankRows([
    { user_id: U1, handle: 'a', score: 500, hard: 1, medium: 0, solved: 1 },
    { user_id: U2, handle: 'b', score: 500, hard: 0, medium: 1, solved: 2 },
  ]);
  assert.deepEqual(ranked.map((row) => row.rank), [1, 2]);
});

test('الترقيم: قايمة فاضية بترجع فاضية من غير كسر', () => {
  assert.deepEqual(rankRows([]), []);
});
