/**
 * Codeforces Lab calculations. Inputs are the submissions cached for one account.
 * All times in the cache are Unix seconds.
 */
const DAY = 86400;
const BUCKETS = ['<1200', '1200-1599', '1600-1999', '2000+', 'unrated'];
const PENDING = new Set(['', 'TESTING', 'SUBMITTED']);
const CONTEST_MODES = new Set(['CONTESTANT', 'VIRTUAL']);

export function cfProblemUrl(contestId, problemIndex) {
  if (contestId == null || contestId === '') return null;
  const id = Number(contestId);
  if (!Number.isSafeInteger(id) || id <= 0 || !String(problemIndex ?? '').trim()) return null;
  return `https://codeforces.com/${id >= 100000 ? 'gym' : 'contest'}/${id}/problem/${encodeURIComponent(String(problemIndex))}`;
}

export const cfProblemKey = (contestId, index) => `${contestId ?? 'none'}:${index}`;

function numberOrNull(value) {
  if (value == null || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function ordered(rows) {
  return [...rows].sort((a, b) =>
    Number(a.creation_time_seconds) - Number(b.creation_time_seconds) ||
    Number(a.cf_submission_id || 0) - Number(b.cf_submission_id || 0));
}

function verdictOf(row) {
  return String(row.verdict ?? '').toUpperCase();
}

function failed(row) {
  const verdict = verdictOf(row);
  return verdict !== 'OK' && !PENDING.has(verdict);
}

function groupProblems(rows) {
  const groups = new Map();
  for (const row of ordered(rows)) {
    if (!row.problem_index) continue;
    const key = cfProblemKey(row.contest_id, row.problem_index);
    if (!groups.has(key)) {
      groups.set(key, {
        key,
        contestId: numberOrNull(row.contest_id),
        problemIndex: String(row.problem_index),
        problemName: String(row.problem_name ?? ''),
        problemRating: numberOrNull(row.problem_rating),
        tags: [],
        attempts: [],
      });
    }
    const group = groups.get(key);
    if (group.problemRating == null) group.problemRating = numberOrNull(row.problem_rating);
    if (row.problem_name) group.problemName = String(row.problem_name);
    group.tags = [...new Set([...group.tags, ...(Array.isArray(row.tags) ? row.tags : [])])];
    group.attempts.push(row);
  }
  return [...groups.values()];
}

function ratingBucket(rating) {
  if (rating == null) return 'unrated';
  if (rating < 1200) return '<1200';
  if (rating < 1600) return '1200-1599';
  if (rating < 2000) return '1600-1999';
  return '2000+';
}

const percent = (n, d) => d ? Math.round(n / d * 1000) / 10 : 0;
const average = (sum, count) => count ? Math.round(sum / count * 10) / 10 : null;
const example = (p) => ({
  contestId: p.contestId,
  problemIndex: p.problemIndex,
  problemName: p.problemName,
  url: cfProblemUrl(p.contestId, p.problemIndex),
});

function newStats(name) {
  return {
    name, failedCount: 0, wrongAnswerCount: 0, earlyWaCount: 0, lateWaCount: 0,
    tleCount: 0, mleCount: 0, highRetryCount: 0, debugProblems: 0,
    failedBeforeAcSum: 0, debugMinutesSum: 0, examples: new Map(),
  };
}

function addProblemStats(stats, problem, prior, firstAc) {
  stats.failedCount += prior.length;
  if (prior.length >= 3) stats.highRetryCount += prior.length;
  for (const row of prior) {
    const verdict = verdictOf(row);
    const category = verdict === 'WRONG_ANSWER'
      ? (Number(row.passed_test_count || 0) <= 5 ? 'early_wa' : 'late_wa')
      : verdict === 'TIME_LIMIT_EXCEEDED' ? 'tle_hotspot'
        : verdict === 'MEMORY_LIMIT_EXCEEDED' ? 'mle_hotspot' : null;
    if (verdict === 'WRONG_ANSWER') stats.wrongAnswerCount += 1;
    if (category === 'early_wa') stats.earlyWaCount += 1;
    if (category === 'late_wa') stats.lateWaCount += 1;
    if (category === 'tle_hotspot') stats.tleCount += 1;
    if (category === 'mle_hotspot') stats.mleCount += 1;
    if (category) {
      if (!stats.examples.has(category)) stats.examples.set(category, new Map());
      stats.examples.get(category).set(problem.key, example(problem));
    }
  }
  if (prior.length >= 3) {
    if (!stats.examples.has('high_retry_tag')) stats.examples.set('high_retry_tag', new Map());
    stats.examples.get('high_retry_tag').set(problem.key, example(problem));
  }
  if (firstAc && prior.length) {
    const start = Number(problem.attempts[0].creation_time_seconds);
    const end = Number(firstAc.creation_time_seconds);
    stats.debugProblems += 1;
    stats.failedBeforeAcSum += prior.length;
    stats.debugMinutesSum += Math.min(180, Math.max(0, (end - start) / 60));
  }
}

function publicStats(stats) {
  return {
    failedCount: stats.failedCount,
    wrongAnswerCount: stats.wrongAnswerCount,
    earlyWaCount: stats.earlyWaCount,
    lateWaCount: stats.lateWaCount,
    earlyWaRate: percent(stats.earlyWaCount, stats.wrongAnswerCount),
    lateWaRate: percent(stats.lateWaCount, stats.wrongAnswerCount),
    tleCount: stats.tleCount,
    mleCount: stats.mleCount,
    tleRate: percent(stats.tleCount, stats.failedCount),
    mleRate: percent(stats.mleCount, stats.failedCount),
    avgFailedAttemptsBeforeAc: average(stats.failedBeforeAcSum, stats.debugProblems),
    avgDebugMinutes: average(stats.debugMinutesSum, stats.debugProblems),
  };
}

function blindSpot(stats, category, count, denominator, tag) {
  if (count < 3 || !denominator) return null;
  const metricPercent = percent(count, denominator);
  const descriptions = {
    early_wa: `${metricPercent}% of WA in ${tag} failed after at most 5 passed tests`,
    late_wa: `${metricPercent}% of WA in ${tag} failed after more than 5 passed tests`,
    tle_hotspot: `${metricPercent}% of failures in ${tag} were time limit exceeded`,
    mle_hotspot: `${metricPercent}% of failures in ${tag} were memory limit exceeded`,
    high_retry_tag: `${metricPercent}% of failures in ${tag} came from problems with at least 3 failed attempts`,
  };
  return {
    id: `${category}:${tag}`, category, tag, metricPercent, sampleCount: count,
    avgDebugMinutes: publicStats(stats).avgDebugMinutes,
    summary: descriptions[category],
    exampleProblems: [...(stats.examples.get(category)?.values() ?? [])].slice(0, 3),
  };
}

export function waPatternDna(rows, account = {}) {
  const problems = groupProblems(rows);
  const overall = newStats('overall');
  const tags = new Map();
  const buckets = new Map(BUCKETS.map((name) => [name, newStats(name)]));
  const verdictBreakdown = {};
  let solvedCount = 0;
  for (const row of rows) {
    const verdict = verdictOf(row) || 'UNKNOWN';
    verdictBreakdown[verdict] = (verdictBreakdown[verdict] || 0) + 1;
  }
  for (const problem of problems) {
    const acIndex = problem.attempts.findIndex((r) => verdictOf(r) === 'OK');
    const firstAc = acIndex < 0 ? null : problem.attempts[acIndex];
    if (firstAc) solvedCount += 1;
    const prior = (acIndex < 0 ? problem.attempts : problem.attempts.slice(0, acIndex)).filter(failed);
    addProblemStats(overall, problem, prior, firstAc);
    addProblemStats(buckets.get(ratingBucket(problem.problemRating)), problem, prior, firstAc);
    for (const tag of problem.tags) {
      if (!tags.has(tag)) tags.set(tag, newStats(tag));
      addProblemStats(tags.get(tag), problem, prior, firstAc);
    }
  }
  const tagStats = [...tags.values()].sort((a, b) => a.name.localeCompare(b.name));
  const candidates = [];
  for (const stats of tagStats.length ? tagStats : [overall]) {
    for (const [category, count, denominator] of [
      ['early_wa', stats.earlyWaCount, stats.wrongAnswerCount],
      ['late_wa', stats.lateWaCount, stats.wrongAnswerCount],
      ['tle_hotspot', stats.tleCount, stats.failedCount],
      ['mle_hotspot', stats.mleCount, stats.failedCount],
      ['high_retry_tag', stats.highRetryCount, stats.failedCount],
    ]) {
      const spot = blindSpot(stats, category, count, denominator, stats.name);
      if (spot) candidates.push(spot);
    }
  }
  candidates.sort((a, b) => b.metricPercent - a.metricPercent ||
    b.sampleCount - a.sampleCount || a.id.localeCompare(b.id));
  return {
    handle: account.handle ?? null, totalSubmissions: rows.length, solvedCount, verdictBreakdown,
    earlyWaRate: percent(overall.earlyWaCount, overall.wrongAnswerCount),
    lateWaRate: percent(overall.lateWaCount, overall.wrongAnswerCount),
    tagStats: tagStats.map((s) => ({ tag: s.name, ...publicStats(s) })),
    ratingBucketStats: [...buckets.values()].map((s) => ({ bucket: s.name, ...publicStats(s) })),
    blindSpots: candidates.slice(0, 3),
  };
}

export function readinessScore(rating, userRating, daysAbandoned, attemptCount) {
  const base = numberOrNull(userRating) || 1200;
  const problemRating = numberOrNull(rating);
  const ratingBoost = problemRating == null ? 28 : problemRating <= base + 150 ? 50
    : problemRating <= base + 350 ? 35 : problemRating <= base + 600 ? 20 : 8;
  const ageBoost = 35 * Math.min(180, Math.max(0, daysAbandoned)) / 180;
  const effortBoost = 15 * Math.min(10, Math.max(0, attemptCount)) / 10;
  return Math.min(100, Math.max(0, Math.round(ratingBoost + ageBoost + effortBoost)));
}

export function abandonmentGraveyard(rows, account = {}, { limit = 20, nowSeconds = Date.now() / 1000 } = {}) {
  const items = [];
  for (const p of groupProblems(rows)) {
    if (p.attempts.length < 2 || p.attempts.some((r) => verdictOf(r) === 'OK')) continue;
    const last = p.attempts[p.attempts.length - 1];
    const elapsed = nowSeconds - Number(last.creation_time_seconds);
    if (elapsed < 7 * DAY) continue;
    const daysAbandoned = Math.floor(elapsed / DAY);
    items.push({
      ...example(p), problemRating: p.problemRating, tags: p.tags, attemptCount: p.attempts.length,
      lastVerdict: verdictOf(last),
      maxPassedTests: p.attempts.reduce((max, r) => Math.max(max, Number(r.passed_test_count) || 0), 0),
      daysAbandoned, readinessScore: readinessScore(p.problemRating, account.rating, daysAbandoned, p.attempts.length),
    });
  }
  items.sort((a, b) => b.readinessScore - a.readinessScore || b.daysAbandoned - a.daysAbandoned ||
    cfProblemKey(a.contestId, a.problemIndex).localeCompare(cfProblemKey(b.contestId, b.problemIndex)));
  return {
    handle: account.handle ?? null, userRating: numberOrNull(account.rating),
    totalGraveyardCount: items.length, items: items.slice(0, Math.min(50, Math.max(1, limit))),
  };
}

export function participatedContests(rows) {
  const contests = new Map();
  for (const row of rows) {
    const id = numberOrNull(row.contest_id);
    if (!id || !CONTEST_MODES.has(row.participant_type)) continue;
    if (!contests.has(id)) contests.set(id, { contestId: id, types: new Set(), solved: new Set(), count: 0, last: 0 });
    const contest = contests.get(id);
    contest.types.add(row.participant_type);
    contest.count += 1;
    contest.last = Math.max(contest.last, Number(row.creation_time_seconds) || 0);
    if (verdictOf(row) === 'OK') contest.solved.add(String(row.problem_index));
  }
  return [...contests.values()].sort((a, b) => b.last - a.last || b.contestId - a.contestId).slice(0, 50)
    .map((c) => ({
      contestId: c.contestId, participantTypes: [...c.types].sort(), submissionCount: c.count,
      solvedCount: c.solved.size, lastActivityAt: new Date(c.last * 1000).toISOString(),
    }));
}

function findTiltEpisodes(problems, t0) {
  const episodes = [];
  for (const problem of problems) {
    const attempts = problem.attempts.filter(failed);
    const windows = [];
    for (let left = 0, right = 0; left < attempts.length; left += 1) {
      const start = Number(attempts[left].creation_time_seconds);
      right = Math.max(right, left);
      while (right < attempts.length && Number(attempts[right].creation_time_seconds) - start <= 600) right += 1;
      if (right - left < 3) continue;
      const previous = windows[windows.length - 1];
      if (previous && left < previous.end) previous.end = Math.max(previous.end, right);
      else windows.push({ start: left, end: right });
    }
    for (const window of windows) {
      const rows = attempts.slice(window.start, window.end);
      episodes.push({
        problemIndex: problem.problemIndex,
        attemptCount: rows.length,
        startMinute: Math.floor((Number(rows[0].creation_time_seconds) - t0) / 60),
        endMinute: Math.floor((Number(rows[rows.length - 1].creation_time_seconds) - t0) / 60),
        verdicts: rows.map(verdictOf),
      });
    }
  }
  return episodes.sort((a, b) => a.startMinute - b.startMinute || a.problemIndex.localeCompare(b.problemIndex));
}

export function contestAutopsy(contestId, rows, { mode } = {}) {
  const eligible = ordered(rows.filter((r) => Number(r.contest_id) === Number(contestId) && CONTEST_MODES.has(r.participant_type)));
  const chosenMode = mode ?? (eligible.some((r) => r.participant_type === 'CONTESTANT') ? 'CONTESTANT' : 'VIRTUAL');
  const submissions = eligible.filter((r) => r.participant_type === chosenMode);
  if (!submissions.length) return null;
  const t0 = Number(submissions[0].creation_time_seconds);
  const problems = groupProblems(submissions);
  const timeline = submissions.map((r) => ({
    minuteOffset: Math.floor((Number(r.creation_time_seconds) - t0) / 60),
    problemIndex: String(r.problem_index), problemName: String(r.problem_name ?? ''),
    verdict: verdictOf(r), passedTestCount: Number(r.passed_test_count) || 0,
    url: cfProblemUrl(contestId, r.problem_index),
  }));
  const tiltEpisodes = findTiltEpisodes(problems, t0);
  const deadAirGaps = [];
  for (let i = 1; i < submissions.length; i += 1) {
    const before = submissions[i - 1];
    const after = submissions[i];
    const start = Number(before.creation_time_seconds);
    const end = Number(after.creation_time_seconds);
    const gap = end - start;
    if (gap <= 1500 || gap > 5 * 3600) continue;
    deadAirGaps.push({
      startMinute: Math.floor((start - t0) / 60), endMinute: Math.floor((end - t0) / 60),
      durationMinutes: Math.round(gap / 6) / 10,
      beforeProblem: String(before.problem_index), afterProblem: String(after.problem_index),
    });
  }
  const solves = [];
  for (const problem of problems) {
    const ac = problem.attempts.findIndex((r) => verdictOf(r) === 'OK');
    if (ac < 0) continue;
    const wrong = problem.attempts.slice(0, ac).filter((r) => failed(r) && verdictOf(r) !== 'COMPILATION_ERROR').length;
    const time = Number(problem.attempts[ac].creation_time_seconds);
    solves.push({ index: problem.problemIndex, time, minute: Math.floor((time - t0) / 60), wrong });
  }
  const wrongBeforeAc = solves.reduce((sum, p) => sum + p.wrong, 0);
  const actualPenalty = solves.reduce((sum, p) => sum + p.minute + 20 * p.wrong, 0);
  const zeroPenalty = solves.reduce((sum, p) => sum + p.minute, 0);

  // Estimate time spent from observed submissions, retaining the first 20 minutes.
  // Choose the single opportunity with the largest resulting penalty reduction.
  let best = { minutesRecovered: 0, simulatedPenalty: actualPenalty, penaltySaved: 0, problemIndex: null };
  const tilted = new Set(tiltEpisodes.map((e) => e.problemIndex));
  for (const problem of problems) {
    const ac = problem.attempts.findIndex((r) => verdictOf(r) === 'OK');
    if (ac >= 0 && !tilted.has(problem.problemIndex)) continue;
    const attempts = (ac < 0 ? problem.attempts : problem.attempts.slice(0, ac)).filter(failed);
    if (attempts.length < 2) continue;
    const start = Number(attempts[0].creation_time_seconds);
    const end = Number(attempts[attempts.length - 1].creation_time_seconds);
    const recovered = Math.max(0, Math.floor((end - start) / 60) - 20);
    if (!recovered || !solves.some((s) => s.index !== problem.problemIndex && s.time > end)) continue;
    const penalty = solves.reduce((sum, s) => {
      const shift = s.index !== problem.problemIndex && s.time > end ? Math.min(recovered, s.minute) : 0;
      return sum + s.minute - shift + 20 * s.wrong;
    }, 0);
    if (actualPenalty - penalty > best.penaltySaved) {
      best = { minutesRecovered: recovered, simulatedPenalty: penalty,
        penaltySaved: actualPenalty - penalty, problemIndex: problem.problemIndex };
    }
  }
  const combinedPenalty = best.simulatedPenalty - 20 * wrongBeforeAc;
  return {
    contestId: Number(contestId), mode: chosenMode,
    summary: { actualSolved: solves.length, actualPenalty, totalSubmissions: submissions.length, wrongBeforeAc },
    timeline, tiltEpisodes, deadAirGaps,
    whatIf: {
      zero_wa_penalty: { penaltySaved: actualPenalty - zeroPenalty, simulatedPenalty: zeroPenalty },
      no_tilt_reallocation: best,
      clean_execution: { minutesRecovered: best.minutesRecovered, simulatedPenalty: combinedPenalty,
        penaltySaved: actualPenalty - combinedPenalty },
    },
  };
}
