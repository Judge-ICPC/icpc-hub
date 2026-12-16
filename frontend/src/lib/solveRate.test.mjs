/**
 * «٠٪» و«لسه محدش جرّبها» مش نفس الحاجة.
 *
 * الباج: كل مسألة مالهاش محاولات كانت بتتعرض بشريط أحمر ٠٪ (٩٩ من أول ١٠٠
 * مسألة على المنصة)، فالمتسابق بياخد انطباع غلط عن صعوبتها.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { solveRateView, solveRateBarClass } from './solveRate.js';

test('null / undefined / NaN = مش معروفة، ومش أحمر', () => {
  for (const value of [null, undefined, NaN, 'abc']) {
    const view = solveRateView(value);
    assert.equal(view.known, false, String(value));
    assert.equal(view.percent, null);
    assert.equal(view.tone, 'new');
    assert.match(view.labelKey, /محدش جرّبها/);
    assert.equal(solveRateBarClass(value), 'bar__fill bar__fill--new');
  }
});

test('٠ الحقيقية تفضل معروفة (فيها محاولات وكلها فشلت)', () => {
  const view = solveRateView(0);
  assert.equal(view.known, true);
  assert.equal(view.percent, 0);
  assert.equal(view.tone, 'hard');
  assert.equal(solveRateBarClass(0), 'bar__fill bar__fill--hard');
});

test('حدود الألوان: 39 صعب، 40 متوسط، 69 متوسط، 70 سهل', () => {
  assert.equal(solveRateView(39).tone, 'hard');
  assert.equal(solveRateView(40).tone, 'medium');
  assert.equal(solveRateView(69).tone, 'medium');
  assert.equal(solveRateView(70).tone, 'easy');
});

test('القيم بره المدى بتتقص لـ٠–١٠٠ والتقريب صحيح', () => {
  assert.equal(solveRateView(-10).percent, 0);
  assert.equal(solveRateView(140).percent, 100);
  assert.equal(solveRateView(66.6).percent, 67);
  assert.equal(solveRateView(66.6).barWidth, 66.6);
});
