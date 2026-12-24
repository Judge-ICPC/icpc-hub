import test from 'node:test';
import assert from 'node:assert/strict';
import { svgHitRadius } from './svgHitArea.js';

test('svgHitRadius: عند عرض التصميم (430) بيرجع نصف قطر التصميم 14', () => {
  assert.equal(svgHitRadius(430), 14);
});

test('svgHitRadius: على الموبايل القطر المرسوم بيبقى ≥24 CSS px', () => {
  // عرض الـ SVG الفعلي داخل كارت البنتو عند فيوبورت 390 و320.
  for (const cssW of [390, 350, 320, 270, 200]) {
    const r = svgHitRadius(cssW);
    const renderedDiameterPx = 2 * r * (cssW / 430);
    assert.ok(renderedDiameterPx >= 24, `cssW=${cssW}: rendered diameter ${renderedDiameterPx.toFixed(2)}px < 24px`);
  }
});

test('svgHitRadius: الشاشات الأكبر من التصميم ما بتصغّرش عن حد التصميم', () => {
  assert.equal(svgHitRadius(860), 14);
  assert.equal(svgHitRadius(1720), 14);
});

test('svgHitRadius: من غير قياس (قبل أول ResizeObserver) بيرجع لحد التصميم', () => {
  assert.equal(svgHitRadius(0), 14);
  assert.equal(svgHitRadius(undefined), 14);
  assert.equal(svgHitRadius(null), 14);
});
