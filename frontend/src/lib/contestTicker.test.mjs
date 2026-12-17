import test from 'node:test';
import assert from 'node:assert/strict';
import { contestTicker, tickerClock, tickerIsLow } from './contestTicker.js';

const HOUR = 3600 * 1000;
const now = Date.parse('2026-12-18T12:00:00Z');

const contest = (id, startOffsetMs, endOffsetMs, extra = {}) => ({
  slug: id,
  title: `contest ${id}`,
  start_time: new Date(now + startOffsetMs).toISOString(),
  end_time: new Date(now + endOffsetMs).toISOString(),
  ...extra,
});

test('المسابقة الجارية بتاخد الأولوية وبتقول الوقت المتبقي', () => {
  const ticker = contestTicker({
    contests: [contest('next', 2 * HOUR, 5 * HOUR), contest('live', -1 * HOUR, 1 * HOUR)],
    now,
  });
  assert.equal(ticker.state, 'running');
  assert.equal(ticker.id, 'live');
  assert.equal(ticker.secondsLeft, 3600);
});

test('لو فيه أكتر من مسابقة جارية، اللي هتخلص الأول', () => {
  const ticker = contestTicker({
    contests: [contest('long', -1 * HOUR, 4 * HOUR), contest('short', -1 * HOUR, 0.5 * HOUR)],
    now,
  });
  assert.equal(ticker.id, 'short');
});

test('القادمة بتظهر بس لو خلال ٢٤ ساعة', () => {
  const soon = contestTicker({ contests: [contest('soon', 3 * HOUR, 8 * HOUR)], now });
  assert.equal(soon.state, 'upcoming');
  assert.equal(soon.secondsLeft, 3 * 3600);

  const far = contestTicker({ contests: [contest('far', 48 * HOUR, 53 * HOUR)], now });
  assert.equal(far, null);
});

test('المسابقات اللي خلصت والبيانات البايظة بتتجاهل', () => {
  assert.equal(contestTicker({ contests: [contest('done', -5 * HOUR, -1 * HOUR)], now }), null);
  assert.equal(
    contestTicker({
      contests: [{ slug: 'bad', start_time: 'not a date', end_time: 'also not' }, { slug: 'rev', start_time: new Date(now + HOUR).toISOString(), end_time: new Date(now - HOUR).toISOString() }],
      now,
    }),
    null,
  );
  assert.equal(contestTicker({ contests: [], now }), null);
  assert.equal(contestTicker({}), null);
});

test('تنسيق الساعات والدقايق', () => {
  assert.equal(tickerClock(0), '00:00');
  assert.equal(tickerClock(59), '00:59');
  assert.equal(tickerClock(605), '10:05');
  assert.equal(tickerClock(3600), '1:00:00');
  assert.equal(tickerClock(5 * 3600 + 65), '5:01:05');
  assert.equal(tickerClock(-10), '00:00');
  assert.equal(tickerClock('x'), '00:00');
});

test('التنبيه البصري لآخر ١٠ دقايق', () => {
  assert.equal(tickerIsLow({ secondsLeft: 300 }), true);
  assert.equal(tickerIsLow({ secondsLeft: 900 }), false);
  assert.equal(tickerIsLow(null), false);
});
