import test from 'node:test';
import assert from 'node:assert/strict';
import { solveShortcut } from './solveShortcuts.js';

test('Ctrl+Enter بيشغّل وCtrl+Shift+Enter بيسلّم', () => {
  assert.equal(solveShortcut({ ctrlKey: true, key: 'Enter', code: 'Enter' }), 'run');
  assert.equal(solveShortcut({ ctrlKey: true, shiftKey: true, key: 'Enter', code: 'Enter' }), 'submit');
  assert.equal(solveShortcut({ metaKey: true, key: 'Enter', code: 'Enter' }), 'run');
  assert.equal(solveShortcut({ metaKey: true, shiftKey: true, key: 'Enter', code: 'Enter' }), 'submit');
  assert.equal(solveShortcut({ ctrlKey: true, code: 'NumpadEnter' }), 'run');
});

test('من غير Ctrl أو ⌘ مفيش اختصار — Enter عادي بيكتب سطر جديد', () => {
  assert.equal(solveShortcut({ key: 'Enter', code: 'Enter' }), null);
  assert.equal(solveShortcut({ shiftKey: true, key: 'Enter', code: 'Enter' }), null);
});

test('مفاتيح تانية وضغطة متكررة وIME مش اختصار تسليم', () => {
  assert.equal(solveShortcut({ ctrlKey: true, key: 'k', code: 'KeyK' }), null);
  assert.equal(solveShortcut({ ctrlKey: true, key: 'Enter', code: 'Enter', repeat: true }), null);
  assert.equal(solveShortcut({ ctrlKey: true, key: 'Enter', code: 'Enter', isComposing: true }), null);
  assert.equal(solveShortcut({ ctrlKey: true, altKey: true, key: 'Enter', code: 'Enter' }), null);
  assert.equal(solveShortcut(null), null);
});
