import test from 'node:test';
import assert from 'node:assert/strict';
import { safeNextPath, workspaceHomeFor } from './safeNext.js';

test('safeNextPath يقبل المسارات الداخلية ويرفض روابط التحويل الخارجية أو الخطرة', () => {
  assert.equal(safeNextPath('/coach'), '/coach');
  assert.equal(safeNextPath('/profile?tab=1'), '/profile?tab=1');
  assert.equal(safeNextPath('/duel/abc-123#room'), '/duel/abc-123#room');
  assert.equal(safeNextPath('  /submissions  '), '/submissions');

  for (const unsafe of [
    '',
    '   ',
    null,
    undefined,
    'https://evil.com/phish',
    'http://evil.com',
    '//evil.com/steal',
    '/\\evil.com',
    'javascript:alert(1)',
    '/login',
    '/login?next=/coach',
    '/forgot-password',
    '/reset-password',
    '/confirm-email',
    '/coach\nLocation: https://evil.com',
  ]) {
    assert.equal(safeNextPath(unsafe), null, `expected null for ${String(unsafe)}`);
  }
});

test('workspaceHomeFor يرجّع وجهة العمل المناسبة لكل دور', () => {
  assert.equal(workspaceHomeFor('admin'), '/admin');
  assert.equal(workspaceHomeFor('coach'), '/coach');
  assert.equal(workspaceHomeFor('student'), '/problems');
  assert.equal(workspaceHomeFor(null), '/problems');
});
