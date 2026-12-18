import test from 'node:test';
import assert from 'node:assert/strict';

import { paletteEmptyMessage, paletteEmptyState } from './paletteEmpty.js';

test('لوحة الأوامر: فشل تحميل المسائل مش «مفيش نتايج»', () => {
  assert.equal(paletteEmptyState({ failed: true }), 'failed');
  assert.match(paletteEmptyMessage('failed'), /مش قادر أحمّل المسائل/);
  // الفشل بيكسب على التحميل: لو فشلنا مش بنفضل نقول «بيحمّل».
  assert.equal(paletteEmptyState({ failed: true, loading: true, searching: true }), 'failed');
});

test('لوحة الأوامر: التحميل والباقي فاضي', () => {
  assert.equal(paletteEmptyState({ loading: true, searching: true }), 'loading');
  assert.equal(paletteEmptyMessage('loading'), 'بيحمّل المسائل…');
  assert.equal(paletteEmptyState({ loading: true, searching: false }), 'empty');
  assert.equal(paletteEmptyState({}), 'empty');
  assert.equal(paletteEmptyMessage('empty'), 'مفيش نتايج');
});
