import test from 'node:test';
import assert from 'node:assert/strict';
import { freshnessLabel } from './freshness.js';

const NOW = Date.parse('2026-12-17T06:00:00Z');

test('أقل من دقيقة = «دلوقتي»', () => {
  assert.deepEqual(freshnessLabel(NOW - 5_000, NOW), { key: 'آخر تحديث دلوقتي', vars: {} });
  assert.deepEqual(freshnessLabel(NOW - 59_000, NOW), { key: 'آخر تحديث دلوقتي', vars: {} });
});

test('الدقايق والساعات والأيام', () => {
  assert.deepEqual(freshnessLabel(NOW - 60_000, NOW), { key: 'آخر تحديث قبل {n} دقيقة', vars: { n: 1 } });
  assert.deepEqual(freshnessLabel(NOW - 45 * 60_000, NOW), { key: 'آخر تحديث قبل {n} دقيقة', vars: { n: 45 } });
  assert.deepEqual(freshnessLabel(NOW - 60 * 60_000, NOW), { key: 'آخر تحديث قبل {n} ساعة', vars: { n: 1 } });
  assert.deepEqual(freshnessLabel(NOW - 5 * 3600_000, NOW), { key: 'آخر تحديث قبل {n} ساعة', vars: { n: 5 } });
  assert.deepEqual(freshnessLabel(NOW - 50 * 3600_000, NOW), { key: 'آخر تحديث قبل {n} يوم', vars: { n: 2 } });
});

test('وقت في المستقبل أو قيمة غلط ما بيكسروش الصفحة', () => {
  assert.deepEqual(freshnessLabel(NOW + 10_000, NOW), { key: 'آخر تحديث دلوقتي', vars: {} });
  assert.equal(freshnessLabel('مش تاريخ', NOW), null);
  assert.equal(freshnessLabel(null, NOW), null);
  assert.equal(freshnessLabel(undefined, NOW), null);
});

test('بياخد نص ISO كمان', () => {
  assert.deepEqual(freshnessLabel('2026-12-17T05:58:00Z', NOW), { key: 'آخر تحديث قبل {n} دقيقة', vars: { n: 2 } });
});

test('اللوحة اللي بتتحدّث كل ١٠ ثواني بتفضل «دلوقتي»', () => {
  const loadedAt = Date.parse('2026-12-17T19:00:00.000Z');
  // دورة تحديث واحدة: ١٠ ثواني
  assert.deepEqual(freshnessLabel(loadedAt, loadedAt + 10_000), { key: 'آخر تحديث دلوقتي', vars: {} });
  // لو التحديث اتأخر (تاب في الخلفية) الرقم بيبان
  assert.deepEqual(freshnessLabel(loadedAt, loadedAt + 3 * 60_000), {
    key: 'آخر تحديث قبل {n} دقيقة',
    vars: { n: 3 },
  });
});
