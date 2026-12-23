import test from 'node:test';
import assert from 'node:assert/strict';
import {
  NAV_EXPAND_AT,
  NAV_SHRINK_AT,
  nextNavScrolled,
  shouldCompactNav,
} from './navScroll.js';

test('nextNavScrolled: يبدأ ممدود وينكمش فقط عند بلوغ 64px أو أكثر', () => {
  assert.equal(NAV_SHRINK_AT, 64);
  assert.equal(NAV_EXPAND_AT, 24);
  assert.equal(nextNavScrolled(false, 0), false);
  assert.equal(nextNavScrolled(false, 24), false);
  assert.equal(nextNavScrolled(false, 63), false);
  assert.equal(nextNavScrolled(false, 63.9), false);
  assert.equal(nextNavScrolled(false, 64), true);
  assert.equal(nextNavScrolled(false, 400), true);
});

test('nextNavScrolled: يطبّق hysteresis بين 25px و63px بدون رعشة', () => {
  // نازل تحت العتبة: يظل منكمش داخل المنطقة الميتة
  assert.equal(nextNavScrolled(true, 63), true);
  assert.equal(nextNavScrolled(true, 45), true);
  assert.equal(nextNavScrolled(true, 25), true);
  assert.equal(nextNavScrolled(true, 24.1), true);

  // يرجع ممدود عند 24px أو أقل
  assert.equal(nextNavScrolled(true, 24), false);
  assert.equal(nextNavScrolled(true, 0), false);

  // ارتداد iOS سالب يضمن التمدّد بأمان
  assert.equal(nextNavScrolled(true, -12), false);
  assert.equal(nextNavScrolled(false, -12), false);

  // لو طلع تاني جوه المنطقة الميتة بعد ما رجع، يظل ممدود لحد 64px
  assert.equal(nextNavScrolled(false, 25), false);
  assert.equal(nextNavScrolled(false, 50), false);
  assert.equal(nextNavScrolled(false, 64), true);
});

test('nextNavScrolled: يحافظ على الحالة السابقة عند قيمة غير صالحة', () => {
  assert.equal(nextNavScrolled(true, Number.NaN), true);
  assert.equal(nextNavScrolled(false, Number.NaN), false);
  assert.equal(nextNavScrolled(true, undefined), true);
  assert.equal(nextNavScrolled(false, Number.POSITIVE_INFINITY), false);
});

test('shouldCompactNav: يمنع الانكماش أثناء فتح قائمة الموبايل', () => {
  assert.equal(shouldCompactNav({ scrolled: false, menuOpen: false }), false);
  assert.equal(shouldCompactNav({ scrolled: false, menuOpen: true }), false);
  assert.equal(shouldCompactNav({ scrolled: true, menuOpen: true }), false);
  assert.equal(shouldCompactNav({ scrolled: true, menuOpen: false }), true);
});
