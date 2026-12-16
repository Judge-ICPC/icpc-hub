import test from 'node:test';
import assert from 'node:assert/strict';
import { isPaletteShortcut } from './paletteShortcut.js';

test('isPaletteShortcut: Ctrl+K و ⌘K شغالين بالإنجليزي وبالكيبورد العربي', () => {
  assert.equal(isPaletteShortcut({ ctrlKey: true, key: 'k', code: 'KeyK' }), true);
  assert.equal(isPaletteShortcut({ ctrlKey: true, key: 'ن', code: 'KeyK' }), true);
  assert.equal(isPaletteShortcut({ metaKey: true, key: 'k', code: 'KeyK' }), true);
  assert.equal(isPaletteShortcut({ ctrlKey: true, shiftKey: true, key: 'k', code: 'KeyK' }), false);
  assert.equal(isPaletteShortcut({ altKey: true, key: 'k', code: 'KeyK' }), false);
});

test('isPaletteShortcut: / يفتح البحث برا الحقول ويتجاهل INPUT و TEXTAREA والمحرر', () => {
  assert.equal(isPaletteShortcut({ key: '/', target: { tagName: 'BODY' } }), true);
  assert.equal(isPaletteShortcut({ key: '/', target: { tagName: 'INPUT' } }), false);
  assert.equal(isPaletteShortcut({ key: '/', target: { tagName: 'TEXTAREA' } }), false);
  assert.equal(isPaletteShortcut({ key: '/', target: { tagName: 'DIV', isContentEditable: true } }), false);
});
