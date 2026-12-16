import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createCodeforcesClient,
  parseContestId,
  parseHandlesParam,
} from '../src/lib/codeforcesProxy.js';

function cfJson(result, { httpStatus = 200, status = 'OK', comment = '' } = {}) {
  return new Response(JSON.stringify({ status, result, comment }), {
    status: httpStatus,
    headers: { 'content-type': 'application/json' },
  });
}

function postMortemFetch(calls) {
  return async (url) => {
    const parsed = new URL(url);
    calls.push(parsed);
    if (parsed.pathname.endsWith('/contest.list')) {
      return cfJson([{ id: 100, name: 'CF Round 100', startTimeSeconds: 1000, durationSeconds: 7200 }]);
    }
    if (parsed.pathname.endsWith('/problemset.problems')) {
      return cfJson({
        problems: [
          { contestId: 100, index: 'B', name: 'Graph B', tags: ['graphs'], rating: 1400 },
          { contestId: 100, index: 'A', name: 'DP A', tags: ['dp'], rating: 800 },
          { contestId: 999, index: 'Z', name: 'Other', tags: [] },
        ],
      });
    }
    if (parsed.pathname.endsWith('/contest.status')) {
      const handle = parsed.searchParams.get('handle');
      assert.equal(parsed.searchParams.get('contestId'), '100');
      assert.equal(parsed.searchParams.get('from'), '1');
      assert.equal(parsed.searchParams.get('count'), '200');
      if (handle === 'missing') {
        return cfJson(undefined, { httpStatus: 400, status: 'FAILED', comment: 'handle: User with handle missing not found' });
      }
      return cfJson([{
        id: handle === 'alpha' ? 1 : 2,
        verdict: 'OK',
        problem: { contestId: 100, index: 'A', name: 'DP A', tags: ['dp'], rating: 800 },
      }]);
    }
    throw new Error(`unexpected Codeforces URL: ${parsed.href}`);
  };
}

test('parseContestId وparseHandlesParam بيفرضوا مدخلات آمنة ومحدودة', () => {
  assert.equal(parseContestId(' 123456789 '), '123456789');
  for (const invalid of ['', '0x12', '1234567890', '-1', '1;drop']) {
    assert.throws(() => parseContestId(invalid), (error) => error.status === 400);
  }
  assert.deepEqual(parseHandlesParam('tourist, Benq tourist\nRadewoosh'), ['tourist', 'Benq', 'Radewoosh']);
  assert.throws(() => parseHandlesParam('a,bb,ccc'), (error) => error.status === 400);
  assert.throws(() => parseHandlesParam('abc,def,ghi,jkl'), (error) => error.status === 400);
  assert.throws(() => parseHandlesParam('abc@example.com'), (error) => error.status === 400);
});

test('postmortem بيجيب من endpoints السريعة، بيرتب المسائل ويتعامل مع handle ناقص', async () => {
  const calls = [];
  const gaps = [];
  const client = createCodeforcesClient({
    fetchImpl: postMortemFetch(calls),
    sleepImpl: async (ms) => gaps.push(ms),
  });

  const result = await client.getPostMortem({ contestId: '100', handles: 'alpha,missing,beta' });

  assert.equal(result.contest.name, 'CF Round 100');
  assert.deepEqual(result.problems.map((problem) => problem.index), ['A', 'B']);
  assert.deepEqual(result.missingHandles, ['missing']);
  assert.deepEqual(result.submissions.map((submission) => submission.handle), ['alpha', 'beta']);
  assert.deepEqual(gaps, [400, 400]);
  const statuses = calls.filter((url) => url.pathname.endsWith('/contest.status'));
  assert.deepEqual(statuses.map((url) => url.searchParams.get('handle')), ['alpha', 'missing', 'beta']);

  await client.getPostMortem({ contestId: '100', handles: 'alpha' });
  assert.equal(calls.filter((url) => url.pathname.endsWith('/contest.list')).length, 1, 'contest.list متكاش 6 ساعات');
  assert.equal(calls.filter((url) => url.pathname.endsWith('/problemset.problems')).length, 1, 'problemset متكاش 6 ساعات');
});

test('gym/mashup: contest وproblems بيتعملهم fallback من التسليمات', async () => {
  const client = createCodeforcesClient({
    gapMs: 0,
    fetchImpl: async (url) => {
      const parsed = new URL(url);
      if (parsed.pathname.endsWith('/contest.list')) return cfJson([]);
      if (parsed.pathname.endsWith('/problemset.problems')) return cfJson({ problems: [] });
      return cfJson([
        { id: 2, verdict: 'OK', problem: { contestId: 555, index: 'C', name: 'C', tags: ['math'] } },
        { id: 1, verdict: 'WRONG_ANSWER', problem: { contestId: 555, index: 'A', name: 'A', tags: ['dp'] } },
        { id: 3, verdict: 'OK', problem: { contestId: 555, index: 'A', name: 'A', tags: ['dp'] } },
      ]);
    },
  });

  const result = await client.getPostMortem({ contestId: 555, handles: 'alpha' });
  assert.deepEqual(result.contest, {
    id: 555,
    name: 'Contest #555',
    startTimeSeconds: null,
    durationSeconds: 18000,
  });
  assert.deepEqual(result.problems.map((problem) => problem.index), ['A', 'C']);
});

test('كل handles ناقصة = 404، ومشاكل الشبكة/429 بيتترجموا بوضوح', async () => {
  const missing = createCodeforcesClient({
    gapMs: 0,
    fetchImpl: async (url) => {
      const parsed = new URL(url);
      if (parsed.pathname.endsWith('/contest.list')) return cfJson([]);
      if (parsed.pathname.endsWith('/problemset.problems')) return cfJson({ problems: [] });
      return cfJson(undefined, { httpStatus: 400, status: 'FAILED', comment: 'handle: User with handle nobody not found' });
    },
  });
  await assert.rejects(
    () => missing.getPostMortem({ contestId: 100, handles: 'nobody' }),
    (error) => error.status === 404,
  );

  const offline = createCodeforcesClient({ fetchImpl: async () => { throw new Error('socket timeout'); } });
  await assert.rejects(
    () => offline.getPostMortem({ contestId: 100, handles: 'alpha' }),
    (error) => error.status === 503 && error.code === 'cf_unavailable',
  );

  const limited = createCodeforcesClient({
    fetchImpl: async () => cfJson(undefined, { httpStatus: 429, status: 'FAILED', comment: 'Call limit exceeded' }),
  });
  await assert.rejects(
    () => limited.getPostMortem({ contestId: 100, handles: 'alpha' }),
    (error) => error.status === 429,
  );
});

const BANK = [
  { id: 'g-e', slug: 'g-e', title: 'Graph Easy', title_en: 'Graph Easy', topic: 'Graphs', difficulty: 'Easy', points: 100 },
  { id: 'g-m', slug: 'g-m', title: 'Graph Medium', title_en: 'Graph Medium', topic: 'Graphs', difficulty: 'Medium', points: 200 },
  { id: 'ds-e', slug: 'ds-e', title: 'DS Easy', title_en: 'DS Easy', topic: 'Data Structures', difficulty: 'Easy', points: 100 },
  { id: 'ds-m', slug: 'ds-m', title: 'DS Medium', title_en: 'DS Medium', topic: 'Data Structures', difficulty: 'Medium', points: 200 },
  { id: 'bs-e', slug: 'bs-e', title: 'BS Easy', title_en: 'BS Easy', topic: 'Binary Search', difficulty: 'Easy', points: 100 },
  { id: 'bs-m', slug: 'bs-m', title: 'BS Medium', title_en: 'BS Medium', topic: 'Binary Search', difficulty: 'Medium', points: 200 },
];

function radarFetch() {
  const histories = {
    alice: [
      { verdict: 'OK', problem: { contestId: 1, index: 'A', rating: 800, tags: ['dp'] } },
      { verdict: 'OK', problem: { contestId: 1, index: 'B', rating: 1200, tags: ['dp'] } },
      { verdict: 'OK', problem: { contestId: 1, index: 'C', rating: 1000, tags: ['graphs'] } },
      { verdict: 'WRONG_ANSWER', problem: { contestId: 1, index: 'D', rating: 900, tags: ['greedy'] } },
    ],
    bob: [
      { verdict: 'OK', problem: { contestId: 2, index: 'A', rating: 900, tags: ['greedy'] } },
      { verdict: 'OK', problem: { contestId: 2, index: 'B', rating: 1100, tags: ['greedy'] } },
      { verdict: 'OK', problem: { contestId: 2, index: 'C', rating: 1000, tags: ['data structures'] } },
      { verdict: 'WRONG_ANSWER', problem: { contestId: 2, index: 'D', rating: 900, tags: ['dp'] } },
    ],
    cairo: [
      { verdict: 'OK', problem: { contestId: 3, index: 'A', rating: 1000, tags: ['strings'] } },
      { verdict: 'OK', problem: { contestId: 3, index: 'B', rating: 1200, tags: ['math'] } },
    ],
  };
  return async (url) => {
    const parsed = new URL(url);
    assert.equal(parsed.pathname, '/api/user.status');
    assert.equal(parsed.searchParams.get('from'), '1');
    assert.equal(parsed.searchParams.get('count'), '100');
    return cfJson(histories[parsed.searchParams.get('handle')] ?? []);
  };
}

function bankDb(bank = BANK) {
  let calls = 0;
  return {
    calls: () => calls,
    from(table) {
      assert.equal(table, 'problems');
      calls += 1;
      return {
        select(columns) {
          assert.equal(columns, 'id, slug, title, title_en, topic, difficulty, points');
          return this;
        },
        async eq(column, value) {
          assert.equal(column, 'is_published');
          assert.equal(value, true);
          return { data: bank, error: null };
        },
      };
    },
  };
}

test('team radar بيحسب الإتقان والملاك والفجوات ويرشح upsolve متدرج', async () => {
  const db = bankDb();
  const client = createCodeforcesClient({ fetchImpl: radarFetch(), gapMs: 0 });
  const result = await client.getTeamRadar({ handles: 'alice,bob,cairo', db });

  assert.deepEqual(result.members.map((member) => member.handle), ['alice', 'bob', 'cairo']);
  assert.equal(result.members[0].solvedCount, 3);
  assert.equal(result.members[0].recentAttempts, 4);
  assert.equal(result.members[0].acceptanceRate, 75);
  assert.equal(result.members[0].avgRating, 1000);
  assert.deepEqual(result.members[0].topicScores.DP, { solved: 2, attempts: 2, rate: 100 });
  assert.equal(result.owners.DP, 'alice');
  assert.equal(result.owners.Greedy, 'bob');
  assert.equal(result.owners.Bitmask, null);
  assert.equal(result.blindSpots.includes('DP'), false);
  assert.equal(result.blindSpots.includes('Greedy'), false);
  assert.deepEqual(result.blindSpots.slice(0, 3), ['Graphs', 'Data Structures', 'Binary Search']);
  assert.equal(result.pcStrategy.length, 3);
  assert.equal(result.pcStrategy[0].handle, 'cairo');
  assert.equal(new Set(result.pcStrategy.slice(1).map((item) => item.topic)).size, 2);
  assert.deepEqual(result.prescribedProblems.map((problem) => problem.id), ['g-e', 'g-m', 'ds-e', 'ds-m', 'bs-e', 'bs-m']);

  await client.getTeamRadar({ handles: 'alice,bob,cairo', db });
  assert.equal(db.calls(), 1, 'بنك المسائل متكاش 10 دقايق');
});
