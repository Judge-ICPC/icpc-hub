import test from 'node:test';
import assert from 'node:assert/strict';
import { matchSummary } from './bankFilters.js';

test('نتايج موجودة: العدد بيتعرض', () => {
  assert.deepEqual(matchSummary({ count: 12, total: 500 }), { key: '{n} مسألة', vars: { n: 12 }, empty: false });
});

test('صفر نتايج والبنك فيه مسائل: رسالة فلتر مش رسالة بنك فاضي', () => {
  const out = matchSummary({ count: 0, total: 500 });
  assert.equal(out.empty, true);
  assert.match(out.key, /مفيش مسائل مطابقة/);
});

test('البنك نفسه فاضي: رسالة مختلفة', () => {
  const out = matchSummary({ count: 0, total: 0 });
  assert.equal(out.empty, true);
  assert.match(out.key, /مفيش مسائل في البنك/);
});

test('أرقام غلط أو ناقصة ما تكسرش الملخص', () => {
  assert.deepEqual(matchSummary(), { key: 'مفيش مسائل في البنك لسه.', vars: {}, empty: true });
  assert.equal(matchSummary({ count: -5, total: 10 }).empty, true);
  assert.equal(matchSummary({ count: '7', total: '10' }).vars.n, 7);
  assert.equal(matchSummary({ count: 3, total: 1 }).vars.n, 3);
});
