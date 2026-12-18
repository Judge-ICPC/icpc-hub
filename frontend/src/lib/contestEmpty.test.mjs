import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyContestView, lastFinishedContest } from './contestEmpty.js';

const now = Date.parse('2026-03-01T12:00:00Z');
const HOUR = 60 * 60 * 1000;
const contest = (slug, startsIn, endsIn) => ({
  slug,
  title: slug,
  start_time: new Date(now + startsIn).toISOString(),
  end_time: new Date(now + endsIn).toISOString(),
});

test('آخر مسابقة خلصت هي الأحدث انتهاءً، والجارية والجاية بتتجاهل', () => {
  const last = lastFinishedContest(
    [contest('old', -48 * HOUR, -40 * HOUR), contest('just-ended', -3 * HOUR, -HOUR), contest('soon', 2 * HOUR, 7 * HOUR)],
    now,
  );
  assert.equal(last.id, 'just-ended');
  assert.equal(last.secondsAgo, 3600);
  assert.equal(lastFinishedContest([contest('soon', 2 * HOUR, 7 * HOUR)], now), null);
  assert.equal(lastFinishedContest([], now), null);
  assert.equal(lastFinishedContest(null, now), null);
});

test('شاشة المسابقات الفاضية: تحميل، خطأ، آخر مسابقة، مفيش خالص', () => {
  assert.equal(emptyContestView({ loading: true, contests: [] }).kind, 'loading');
  assert.equal(emptyContestView({ loading: false, error: new Error('boom'), contests: [contest('x', -5 * HOUR, -HOUR)] }).kind, 'error');
  const last = emptyContestView({ contests: [contest('ended', -5 * HOUR, -HOUR)], now });
  assert.equal(last.kind, 'last');
  assert.equal(last.contest.id, 'ended');
  assert.equal(emptyContestView({ contests: [], now }).kind, 'none');
  assert.equal(emptyContestView().kind, 'none');
});
