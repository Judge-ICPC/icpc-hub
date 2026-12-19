import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import express from 'express';
import {
  abandonmentGraveyard, cfProblemKey, cfProblemUrl, contestAutopsy,
  participatedContests, readinessScore, waPatternDna,
} from '../src/lib/cfAnalytics.js';

const BASE = 1800000000;
const DAY = 86400;
let sequence = 0;
function submission(index, verdict, seconds, options = {}) {
  return {
    cf_submission_id: ++sequence, contest_id: 123, problem_index: index,
    problem_name: `Problem ${index}`, problem_rating: 1200, tags: ['greedy'],
    verdict, passed_test_count: 0, participant_type: 'CONTESTANT',
    creation_time_seconds: BASE + seconds, ...options,
  };
}

test('problem keys and official contest and Gym URLs', () => {
  assert.equal(cfProblemKey(null, 'A'), 'none:A');
  assert.equal(cfProblemUrl(99999, 'A'), 'https://codeforces.com/contest/99999/problem/A');
  assert.equal(cfProblemUrl(100000, 'A 1'), 'https://codeforces.com/gym/100000/problem/A%201');
  for (const id of [null, undefined, 0, -1, 'bad', 1.5]) assert.equal(cfProblemUrl(id, 'A'), null);
});

test('DNA uses pre-AC failures, WA test counts, hotspots and capped debug time', () => {
  const rows = [
    submission('A', 'WRONG_ANSWER', 0, { passed_test_count: 2 }),
    submission('A', 'WRONG_ANSWER', 60, { passed_test_count: 5 }),
    submission('A', 'WRONG_ANSWER', 120, { passed_test_count: 3 }),
    submission('A', 'OK', 4 * 3600),
    submission('A', 'WRONG_ANSWER', 5 * 3600, { passed_test_count: 9 }),
    submission('B', 'WRONG_ANSWER', 100, { passed_test_count: 8 }),
    submission('B', 'WRONG_ANSWER', 200, { passed_test_count: 10 }),
    ...[1, 2, 3].map((i) => submission('C', 'TIME_LIMIT_EXCEEDED', i * 100, { tags: ['dp'], problem_rating: 1700 })),
    ...[1, 2, 3].map((i) => submission('D', 'MEMORY_LIMIT_EXCEEDED', i * 100, { tags: ['dp'], problem_rating: null })),
  ];
  const dna = waPatternDna(rows.reverse(), { handle: 'Tourist' });
  assert.equal(dna.totalSubmissions, 13);
  assert.equal(dna.solvedCount, 1);
  assert.equal(dna.earlyWaRate, 60);
  assert.equal(dna.lateWaRate, 40);
  const greedy = dna.tagStats.find((s) => s.tag === 'greedy');
  assert.equal(greedy.avgFailedAttemptsBeforeAc, 3);
  assert.equal(greedy.avgDebugMinutes, 180);
  const dp = dna.tagStats.find((s) => s.tag === 'dp');
  assert.equal(dp.tleCount, 3);
  assert.equal(dp.mleCount, 3);
  assert.equal(dp.tleRate, 50);
  assert.equal(dna.ratingBucketStats.find((s) => s.bucket === '1600-1999').tleCount, 3);
  assert.equal(dna.ratingBucketStats.find((s) => s.bucket === 'unrated').mleCount, 3);
  assert.equal(dna.blindSpots.length, 3);
  assert.equal(dna.blindSpots[0].category, 'high_retry_tag');
  assert.ok(dna.blindSpots.some((s) => s.category === 'early_wa'));
  assert.ok(dna.blindSpots.every((s) => s.sampleCount >= 3 && s.exampleProblems.length <= 3));
});

test('graveyard filters solved, recent and single-attempt problems and ranks readiness', () => {
  const rows = [
    submission('A', 'WRONG_ANSWER', -30 * DAY), submission('A', 'WRONG_ANSWER', -20 * DAY),
    submission('B', 'WRONG_ANSWER', -40 * DAY, { problem_rating: 2500 }),
    submission('B', 'TIME_LIMIT_EXCEEDED', -30 * DAY, { problem_rating: 2500 }),
    submission('C', 'WRONG_ANSWER', -20 * DAY), submission('C', 'OK', -10 * DAY),
    submission('D', 'WRONG_ANSWER', -8 * DAY), submission('D', 'WRONG_ANSWER', -6 * DAY),
    submission('E', 'WRONG_ANSWER', -20 * DAY),
  ];
  const result = abandonmentGraveyard(rows, { handle: 'test', rating: 1200 }, { nowSeconds: BASE, limit: 1 });
  assert.equal(result.totalGraveyardCount, 2);
  assert.equal(result.items.length, 1);
  assert.equal(result.items[0].problemIndex, 'A');
  assert.equal(result.items[0].daysAbandoned, 20);
  assert.ok(readinessScore(1300, 1200, 20, 2) > readinessScore(2500, 1200, 30, 2));
  assert.ok(readinessScore(null, 1200, 180, 10) <= 100);
  assert.equal(abandonmentGraveyard(rows, {}, { nowSeconds: BASE, limit: 50 }).items.length, 2);
});

test('contests and autopsy calculate tilt, dead air and exact scenario penalties', () => {
  const rows = [
    submission('A', 'WRONG_ANSWER', 0), submission('A', 'COMPILATION_ERROR', 60),
    submission('A', 'WRONG_ANSWER', 120), submission('A', 'WRONG_ANSWER', 30 * 60),
    submission('B', 'OK', 60 * 60), submission('C', 'WRONG_ANSWER', 61 * 60),
    submission('C', 'COMPILATION_ERROR', 62 * 60), submission('C', 'OK', 70 * 60),
    submission('Z', 'OK', 8 * 3600, { participant_type: 'VIRTUAL' }),
  ];
  const contests = participatedContests(rows);
  assert.deepEqual(contests[0].participantTypes, ['CONTESTANT', 'VIRTUAL']);
  assert.equal(contests[0].solvedCount, 3);
  const report = contestAutopsy(123, rows.reverse());
  assert.equal(report.mode, 'CONTESTANT');
  assert.deepEqual(report.summary, { actualSolved: 2, actualPenalty: 150, totalSubmissions: 8, wrongBeforeAc: 1 });
  assert.equal(report.tiltEpisodes[0].attemptCount, 3);
  assert.equal(report.tiltEpisodes[0].endMinute, 2);
  assert.equal(report.deadAirGaps[0].durationMinutes, 28);
  assert.deepEqual(report.whatIf.zero_wa_penalty, { penaltySaved: 20, simulatedPenalty: 130 });
  assert.equal(report.whatIf.no_tilt_reallocation.minutesRecovered, 10);
  assert.equal(report.whatIf.no_tilt_reallocation.simulatedPenalty, 130);
  assert.equal(report.whatIf.clean_execution.simulatedPenalty, 110);
  assert.equal(report.whatIf.clean_execution.penaltySaved, 40);
  assert.equal(contestAutopsy(123, rows, { mode: 'VIRTUAL' }).summary.actualSolved, 1);
  assert.equal(contestAutopsy(999, rows), null);
});

test('dead air ignores gaps over five hours and tilt respects the ten-minute window', () => {
  const rows = [
    submission('A', 'WRONG_ANSWER', 0), submission('A', 'WRONG_ANSWER', 301),
    submission('A', 'WRONG_ANSWER', 601), submission('B', 'OK', 7 * 3600),
  ];
  const report = contestAutopsy(123, rows);
  assert.equal(report.tiltEpisodes.length, 0);
  assert.equal(report.deadAirGaps.length, 0);
});

class MemoryQuery {
  constructor(rows) { this.rows = rows; this.filters = []; this.from = 0; this.to = Infinity; }
  select() { return this; }
  eq(key, value) { this.filters.push((r) => r[key] === value); return this; }
  in(key, values) { this.filters.push((r) => values.includes(r[key])); return this; }
  order() { return this; }
  range(from, to) { this.from = from; this.to = to; return this; }
  maybeSingle() { this.single = true; return this; }
  then(resolve, reject) {
    const rows = this.rows.filter((r) => this.filters.every((f) => f(r))).slice(this.from, this.to + 1);
    return Promise.resolve({ data: this.single ? rows[0] ?? null : rows, error: null }).then(resolve, reject);
  }
}

let server;
let baseUrl;
const accounts = [{ user_id: 'lab-user', handle: 'Tourist', rating: 1200, verified_at: '2026-01-01' }];
const submissions = [
  { ...submission('A', 'WRONG_ANSWER', -20 * DAY), user_id: 'lab-user' },
  { ...submission('A', 'WRONG_ANSWER', -10 * DAY), user_id: 'lab-user' },
];
before(async () => {
  const { createCodeforcesAnalyticsRouter } = await import('../src/routes/codeforcesAnalytics.js');
  const dbClient = { from: (table) => new MemoryQuery(table === 'cf_accounts' ? accounts : submissions) };
  const app = express();
  app.use('/api/codeforces/analytics', createCodeforcesAnalyticsRouter({
    dbClient, authMiddleware: (req, _res, next) => { req.user = { id: 'lab-user' }; next(); },
  }));
  app.use((error, _req, res, _next) => res.status(error.status ?? 500).json({ error: error.code }));
  server = http.createServer(app);
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
  baseUrl = `http://127.0.0.1:${server.address().port}/api/codeforces/analytics`;
});
after(async () => { if (server) await new Promise((resolve) => server.close(resolve)); });

test('analytics routes return cached reports and validate contest and limit parameters', async () => {
  const dna = await fetch(`${baseUrl}/dna`);
  assert.equal(dna.status, 200);
  assert.equal((await dna.json()).totalSubmissions, 2);
  assert.equal((await fetch(`${baseUrl}/autopsy/not-a-number`)).status, 400);
  assert.equal((await fetch(`${baseUrl}/autopsy/0`)).status, 400);
  assert.equal((await fetch(`${baseUrl}/autopsy/999`)).status, 404);
  assert.equal((await fetch(`${baseUrl}/graveyard?limit=1.5`)).status, 400);
  assert.equal((await fetch(`${baseUrl}/graveyard?limit=100`)).status, 200);
  assert.equal((await fetch(`${baseUrl}/graveyard?limit=0`)).status, 200);
});

test('analytics reports the unlinked state', async () => {
  const verified = accounts[0].verified_at;
  accounts[0].verified_at = null;
  try {
    const response = await fetch(baseUrl + '/dna');
    assert.equal(response.status, 404);
    assert.deepEqual(await response.json(), { error: 'cf_not_linked' });
  } finally {
    accounts[0].verified_at = verified;
  }
});

test('graveyard applies the requested limit bounds', async () => {
  const initialLength = submissions.length;
  const now = Math.floor(Date.now() / 1000);
  for (let i = 0; i < 55; i += 1) {
    const options = { user_id: 'lab-user', contest_id: 500 + i,
      creation_time_seconds: now - 8 * DAY };
    submissions.push(submission('A', 'WRONG_ANSWER', 0, options));
    submissions.push(submission('A', 'WRONG_ANSWER', 0, options));
  }
  try {
    const small = await (await fetch(baseUrl + '/graveyard?limit=0')).json();
    const large = await (await fetch(baseUrl + '/graveyard?limit=100')).json();
    assert.equal(small.items.length, 1);
    assert.equal(large.items.length, 50);
    assert.equal(large.totalGraveyardCount, 55);
  } finally {
    submissions.length = initialLength;
  }
});
