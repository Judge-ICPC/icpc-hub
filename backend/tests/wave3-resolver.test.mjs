import test from 'node:test';
import assert from 'node:assert/strict';
import { buildResolverPayload } from '../src/lib/contestResolver.js';
import { computeScoreboard } from '../src/lib/scoreboard.js';

const contest = {
  id: 'contest-1', title: 'Final Round',
  startsAt: '2026-01-01T10:00:00Z', endsAt: '2026-01-01T12:00:00Z', freezeMinutes: 30,
  problems: [{ code: 'A', problem_id: 'a' }, { code: 'B', problem_id: 'b' }],
};
const participants = [
  { key: 'alpha', displayName: 'Alpha' }, { key: 'beta', displayName: 'Beta' },
  { key: 'gamma', displayName: 'Gamma' },
];
const sub = (participantKey, problemIndex, verdict, time) => ({
  participantKey, problemIndex, verdict, createdAt: '2026-01-01T' + time + ':00Z',
});
const submissions = [
  sub('alpha', 'A', 'accepted', '10:10'), sub('beta', 'A', 'wrong_answer', '10:20'),
  sub('gamma', 'B', 'accepted', '10:50'), sub('beta', 'A', 'wrong_answer', '11:30'),
  sub('beta', 'A', 'accepted', '11:42'), sub('gamma', 'A', 'accepted', '11:45'),
  sub('alpha', 'B', 'accepted', '11:40'), sub('alpha', 'A', 'wrong_answer', '11:50'),
];

test('frozen snapshot and bottom-up reveals follow the changing standings', () => {
  const payload = buildResolverPayload({ contest, participants, submissions: [...submissions].reverse() });
  assert.equal(payload.contest.freezeAt, '2026-01-01T11:30:00.000Z');
  assert.equal(payload.hasFrozenEvents, true);
  assert.deepEqual(payload.initialStandings.map((r) => r.key), ['alpha', 'gamma', 'beta']);
  assert.equal(payload.initialStandings[2].cells.A.frozenAttempts, 2);
  assert.equal(payload.initialStandings[0].cells.A.frozenAttempts, 0);
  assert.deepEqual(payload.revealEvents.map((e) => [e.participantKey, e.problemIndex, e.outcome]), [
    ['beta', 'A', 'AC'], ['gamma', 'A', 'AC'], ['alpha', 'B', 'AC'],
  ]);
  assert.deepEqual(payload.revealEvents.map((e) => [e.oldRank, e.newRank]), [[3, 3], [2, 1], [2, 1]]);
  assert.equal(payload.revealEvents[0].newPenalty, 142);
  assert.deepEqual(payload.finalStandings.map((r) => [r.key, r.solved, r.penalty]), [
    ['alpha', 2, 110], ['gamma', 2, 155], ['beta', 1, 142],
  ]);
});

test('final standings match the existing finished scoreboard', () => {
  const payload = buildResolverPayload({ contest, participants, submissions });
  const teams = participants.map((p) => ({ id: p.key, name: p.displayName }));
  const expected = computeScoreboard({
    contest: { start_time: contest.startsAt, end_time: contest.endsAt, freeze_minutes: contest.freezeMinutes },
    problems: [{ code: 'A', problem_id: 'A' }, { code: 'B', problem_id: 'B' }],
    teams, members: teams.map((t) => ({ user_id: t.id, team_id: t.id })),
    submissions: submissions.map((s) => ({
      user_id: s.participantKey, problem_id: s.problemIndex, verdict: s.verdict, created_at: s.createdAt,
    })),
    now: contest.endsAt,
  });
  assert.deepEqual(payload.finalStandings.map((r) => [r.key, r.rank, r.solved, r.penalty]),
    expected.map((r) => [r.key, r.rank, r.solved, r.penalty]));
});

test('reveals count unsuccessful attempts and choose the earliest problem first', () => {
  const payload = buildResolverPayload({ contest, participants: [participants[0]], submissions: [
    sub('alpha', 'B', 'wrong_answer', '11:31'), sub('alpha', 'A', 'wrong_answer', '11:32'),
    sub('alpha', 'A', 'wrong_answer', '11:33'), sub('alpha', 'B', 'pending', '11:34'),
  ] });
  assert.deepEqual(payload.revealEvents.map((e) => [e.problemIndex, e.outcome, e.attemptsAdded]), [
    ['A', 'WA', 2], ['B', 'WA', 1],
  ]);
  assert.equal(payload.finalStandings[0].cells.A.attempts, 2);
});

test('a contest without a freeze has no reveal steps', () => {
  const payload = buildResolverPayload({ contest: { ...contest, freezeMinutes: 0 }, participants, submissions });
  assert.equal(payload.hasFrozenEvents, false);
  assert.deepEqual(payload.revealEvents, []);
  assert.deepEqual(payload.initialStandings, payload.finalStandings);
});

test('submission exactly at freezeAt is frozen, one second before is visible', () => {
  const payload = buildResolverPayload({ contest, participants, submissions: [
    sub('alpha', 'A', 'accepted', '11:29'), // قبل التجميد بدقيقة
    { participantKey: 'beta', problemIndex: 'A', verdict: 'accepted', createdAt: '2026-01-01T11:30:00Z' }, // freezeAt بالضبط
  ] });
  const alpha = payload.initialStandings.find((r) => r.key === 'alpha');
  const beta = payload.initialStandings.find((r) => r.key === 'beta');
  assert.equal(alpha.solved, 1);
  assert.equal(beta.solved, 0, 'تسليم لحظة التجميد مش ظاهر في اللقطة الأولى');
  assert.equal(beta.cells.A.frozenAttempts, 1);
  assert.equal(payload.hasFrozenEvents, true);
  assert.deepEqual(payload.revealEvents.map((e) => [e.participantKey, e.outcome]), [['beta', 'AC']]);
  assert.equal(payload.finalStandings.find((r) => r.key === 'beta').solved, 1);
});

test('submissions from non-participants are ignored entirely', () => {
  const payload = buildResolverPayload({ contest, participants, submissions: [
    sub('outsider', 'A', 'accepted', '10:05'),
    sub('outsider', 'B', 'accepted', '11:45'),
    sub('alpha', 'A', 'accepted', '10:10'),
  ] });
  assert.deepEqual(payload.initialStandings.map((r) => r.key).sort(), ['alpha', 'beta', 'gamma']);
  assert.equal(payload.hasFrozenEvents, false);
  assert.deepEqual(payload.revealEvents, []);
  assert.equal(payload.finalStandings.find((r) => r.key === 'alpha').solved, 1);
  assert.equal(payload.finalStandings.reduce((n, r) => n + r.solved, 0), 1);
});
