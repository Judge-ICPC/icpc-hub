import { computeScoreboard } from './scoreboard.js';

const ignored = new Set(['pending', 'internal_error']);

/**
 * Build a post-contest presentation from a complete, already-selected snapshot.
 * Participants use { key, displayName }, problems use { code, problem_id },
 * and submissions use { participantKey, problemIndex, verdict, createdAt }.
 * The caller is responsible for selecting the appropriate contest snapshot.
 */
export function buildResolverPayload({ contest, participants = [], submissions = [] }) {
  const startsAt = new Date(contest.startsAt ?? contest.start_time).toISOString();
  const endsAt = new Date(contest.endsAt ?? contest.end_time).toISOString();
  const freezeMinutes = Number(contest.freezeMinutes ?? contest.freeze_minutes ?? 0);
  const freezeMs = new Date(endsAt).getTime() - freezeMinutes * 60000;
  const cutoff = freezeMinutes > 0 ? freezeMs : Infinity;
  const problemById = new Map();
  const problemCodes = [];
  for (const p of contest.problems ?? []) {
    const code = String(typeof p === 'string' ? p : p.code ?? p.index);
    if (!problemCodes.includes(code)) problemCodes.push(code);
    if (typeof p === 'object') problemById.set(p.problem_id ?? p.id, code);
  }
  const teams = participants.map((p) => ({
    id: String(p.key ?? p.id), name: String(p.displayName ?? p.name ?? p.team ?? ''),
  }));
  const teamKeys = new Set(teams.map((p) => p.id));
  const normalized = [];
  for (const s of submissions) {
    const key = String(s.participantKey ?? s.participant_key ?? s.user_id ?? '');
    const code = String(s.problemIndex ?? s.problem_index ?? problemById.get(s.problem_id) ?? '');
    const time = new Date(s.createdAt ?? s.created_at).getTime();
    const verdict = String(s.verdict ?? '').toLowerCase();
    if (!teamKeys.has(key) || !code || !Number.isFinite(time) || !verdict || ignored.has(verdict)) continue;
    if (!problemCodes.includes(code)) problemCodes.push(code);
    normalized.push({ user_id: key, problem_id: code, verdict, created_at: new Date(time).toISOString(), time });
  }
  normalized.sort((a, b) => a.time - b.time);
  problemCodes.sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
  const problems = problemCodes.map((code) => ({ code, problem_id: code }));
  const members = teams.map((team) => ({ user_id: team.id, team_id: team.id }));
  const boardContest = { start_time: startsAt, end_time: endsAt, freeze_minutes: freezeMinutes };
  const standings = (visible, remaining = new Map()) => computeScoreboard({
    contest: boardContest, problems, teams, members, submissions: visible, now: endsAt,
  }).map((row) => ({
    key: row.key, displayName: row.team, rank: row.rank, solved: row.solved, penalty: row.penalty,
    cells: Object.fromEntries(problemCodes.map((code) => {
      const cell = row.cells[code];
      return [code, { ...cell, frozenAttempts: remaining.get(row.key)?.get(code)?.length ?? 0 }];
    })),
  }));

  const visible = normalized.filter((s) => s.time < cutoff);
  const before = standings(visible);
  const beforeByKey = new Map(before.map((row) => [row.key, row]));
  const remaining = new Map();
  for (const s of normalized.filter((s) => s.time >= cutoff)) {
    if (beforeByKey.get(s.user_id)?.cells[s.problem_id]?.status === 'solved') continue;
    if (!remaining.has(s.user_id)) remaining.set(s.user_id, new Map());
    const cells = remaining.get(s.user_id);
    if (!cells.has(s.problem_id)) cells.set(s.problem_id, []);
    cells.get(s.problem_id).push(s);
  }
  const hasFrozenEvents = remaining.size > 0;
  const initialStandings = standings(visible, remaining);
  let current = initialStandings;
  const revealEvents = [];
  while (remaining.size) {
    const row = [...current].reverse().find((r) => remaining.get(r.key)?.size);
    if (!row) break;
    const cells = remaining.get(row.key);
    const problemIndex = problemCodes.find((code) => cells.has(code));
    const attempts = cells.get(problemIndex);
    const acceptedAt = attempts.findIndex((s) => s.verdict === 'accepted');
    const attemptsAdded = acceptedAt < 0 ? attempts.length : acceptedAt + 1;
    visible.push(...attempts);
    cells.delete(problemIndex);
    if (!cells.size) remaining.delete(row.key);
    const next = standings(visible, remaining);
    const updated = next.find((r) => r.key === row.key);
    revealEvents.push({
      step: revealEvents.length + 1, participantKey: row.key, displayName: row.displayName,
      problemIndex, outcome: acceptedAt < 0 ? 'WA' : 'AC', attemptsAdded,
      newSolved: updated.solved, newPenalty: updated.penalty, oldRank: row.rank, newRank: updated.rank,
      cell: updated.cells[problemIndex],
    });
    current = next;
  }
  return {
    contest: {
      id: contest.id, title: contest.title ?? contest.name ?? '', startsAt, endsAt, freezeMinutes,
      freezeAt: new Date(freezeMs).toISOString(),
    },
    hasFrozenEvents, initialStandings, revealEvents, finalStandings: standings(normalized),
  };
}
