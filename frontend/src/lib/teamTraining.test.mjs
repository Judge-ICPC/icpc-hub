/**
 * تدريب الفريق — منطق نقي (تكوين الفريق، ملف المواضيع، استراتيجية الجولة).
 *
 * الملف ده كان من غير أي تست مع إن كل أرقام صفحة تدريب الفريق بتطلع منه:
 * مين قوي في إيه، إيه المواضيع اللي مفيهاش حد قوي، ومين بياخد أنهي مسألة في
 * الجولة. أي غلط هنا = نصيحة تدريب غلط.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  STRONG_RATE,
  STRONG_SOLVES,
  TEAM_SIZE,
  readTeam,
  roundStrategy,
  saveTeam,
  teamTopicProfile,
  validateTeam,
} from './teamTraining.js';

const member = (handle) => ({ handle });

test('تكوين الفريق: من ١ لـ٣، ومفيش تكرار حتى بحالات حروف مختلفة', () => {
  assert.match(validateTeam([]), /لاعب واحد/);
  assert.equal(validateTeam([member('a'), member('b'), member('c')]), null);
  assert.match(validateTeam([member('a'), member('b'), member('c'), member('d')]), new RegExp(String(TEAM_SIZE)));
  assert.match(validateTeam([member('Mike'), member('mike')]), /متكرر/);
  assert.equal(validateTeam([member('Mike'), member('petr')]), null);
  // عضو فاضي بيتشال قبل العد
  assert.equal(validateTeam([member('Mike'), { handle: '   ' }]), null);
});

test('قراءة وكتابة الفريق من التخزين', () => {
  const store = new Map();
  const storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
  assert.equal(readTeam(storage), null, 'مفيش حاجة محفوظة');
  assert.equal(saveTeam(storage, { members: [member('a'), member('b')] }), true);
  assert.deepEqual(readTeam(storage).members.map((m) => m.handle), ['a', 'b']);
  assert.equal(saveTeam(storage, { members: [] }), false, 'فريق فاضي مايتحفظش');
  store.set('icpc.team.v1', '{مكسور');
  assert.equal(readTeam(storage), null, 'JSON مكسور = مفيش فريق، مش كراش');
});

/** مسألة Codeforces مصغّرة: contestId + index + tags + verdict. */
const sub = (contestId, index, tag, verdict = 'OK') => ({
  contestId,
  problem: { index, tags: [tag] },
  verdict,
});

test('ملف المواضيع: المسألة بتتحسب مرة واحدة مهما كان عدد المحاولات', () => {
  const history = {
    mike: [
      sub(1, 'A', 'dp', 'WRONG_ANSWER'),
      sub(1, 'A', 'dp', 'OK'),
      sub(2, 'B', 'dp', 'OK'),
    ],
  };
  const profile = teamTopicProfile(history, [member('mike')]);
  const dp = profile.matrix.find((row) => row.topic === 'DP');
  assert.ok(dp, 'لازم يكون فيه صف لموضوع DP');
  assert.equal(dp.cells[0].solved, 2, 'مسألتين محلولين');
  assert.equal(dp.cells[0].attempts, 3, 'تلات محاولات');
  assert.equal(dp.cells[0].rate, 67, 'النسبة بالتقريب');
  assert.equal(dp.cells[0].strong, true, 'حلّ ٢ ونسبة ≥ 50% = قوي');
  assert.equal(dp.covered, true);
  assert.deepEqual(profile.gaps, []);
});

test('ملف المواضيع: موضوع محدش فيه قوي بيتسجل كفجوة', () => {
  const history = {
    mike: [sub(1, 'A', 'graphs', 'WRONG_ANSWER')],
    sara: [sub(2, 'B', 'graphs', 'WRONG_ANSWER')],
  };
  const profile = teamTopicProfile(history, [member('mike'), member('sara')]);
  assert.deepEqual(profile.gaps, ['Graphs']);
  assert.equal(profile.strongestTopic, null);
});

test('ملف المواضيع: حد أدنى للحل والحد الأدنى للنسبة', () => {
  // ١ حل من ١ = نسبة ١٠٠% بس أقل من STRONG_SOLVES، فمش «قوي».
  const history = { mike: [sub(1, 'A', 'dp', 'OK')] };
  const profile = teamTopicProfile(history, [member('mike')]);
  const dp = profile.matrix.find((row) => row.topic === 'DP');
  assert.equal(dp.cells[0].rate, 100);
  assert.equal(STRONG_SOLVES > 1, true);
  assert.equal(dp.cells[0].strong, false, `قوي محتاج ${STRONG_SOLVES} حل على الأقل`);
  assert.equal(STRONG_RATE <= 1, true);
});

test('استراتيجية الجولة: المسائل من الأسهل للأصعب والمواضيع بتوجّه التوزيع', () => {
  const history = {
    mike: [sub(1, 'A', 'dp', 'OK'), sub(2, 'B', 'dp', 'OK')],
    sara: [sub(3, 'C', 'graphs', 'OK'), sub(4, 'D', 'graphs', 'OK')],
  };
  const profile = teamTopicProfile(history, [member('mike'), member('sara')]);
  const problems = [
    { index: 'D', name: 'hard dp', tags: ['dp'] },
    { index: 'A', name: 'easy dp', tags: ['dp'] },
    { index: 'C', name: 'hard graphs', tags: ['graphs'] },
  ];
  const { plan, perMember } = roundStrategy({ problems, profile, capMinutes: 40 });
  assert.deepEqual(plan.map((item) => item.index), ['A', 'C', 'D'], 'الترتيب من الأسهل للأصعب');
  assert.equal(plan[0].assignee, 'mike', 'مسألة dp تروح لمين قوي في dp');
  assert.equal(plan[1].assignee, 'sara', 'مسألة graphs تروح لمين قوي في graphs');
  assert.equal(plan[0].reason, 'topic');
  assert.equal(perMember.find((m) => m.handle === 'mike').problems.length, 2);
  assert.ok(perMember.every((m) => m.minutes > 0));
});

test('استراتيجية الجولة: من غير قوة معروفة التوزيع بيتوازن', () => {
  const profile = teamTopicProfile({}, [member('a'), member('b')]);
  const problems = [
    { index: 'A', tags: ['dp'] },
    { index: 'B', tags: ['dp'] },
  ];
  const { plan } = roundStrategy({ problems, profile });
  assert.deepEqual(plan.map((item) => item.assignee), ['a', 'b'], 'بالتبادل لما مفيش قوة');
  assert.ok(plan.every((item) => item.reason === 'balance'));
});

test('استراتيجية الجولة: من غير أعضاء مفيش تعيين ومفيش كراش', () => {
  const { plan, perMember } = roundStrategy({ problems: [{ index: 'A', tags: ['dp'] }], profile: teamTopicProfile({}, []) });
  assert.equal(plan.length, 1);
  assert.equal(plan[0].assignee, null);
  assert.deepEqual(perMember, []);
});
