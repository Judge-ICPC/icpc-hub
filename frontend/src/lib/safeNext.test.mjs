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

test('safeNextPath يرفض حيل الـ open-redirect الحديثة (round-2)', () => {
  for (const unsafe of [
    '///evil.com/steal',
    '%2f%2fevil.com',
    '%2F%2Fevil.com',
    '\t//evil.com',
    '\n//evil.com',
    '  //evil.com/phish',
    'data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==',
    'JaVaScRiPt:alert(1)',
    '\\/evil.com',
    '/\t/evil.com',
    '\u0001/evil.com',
    '/coach\u0000.evil.com',
    'https:evil.com',
    '//evil.com%2f..',
  ]) {
    assert.equal(safeNextPath(unsafe), null, `expected null for ${JSON.stringify(unsafe)}`);
  }
  // Internal paths with encoded chars stay internal (relative, same-origin).
  assert.equal(safeNextPath('/problems/%D9%85%D8%B3%D8%A3%D9%84%D8%A9'), '/problems/%D9%85%D8%B3%D8%A3%D9%84%D8%A9');
});

test('workspaceHomeFor يرجّع وجهة العمل المناسبة لكل دور', () => {
  assert.equal(workspaceHomeFor('admin'), '/admin');
  assert.equal(workspaceHomeFor('coach'), '/coach');
  assert.equal(workspaceHomeFor('student'), '/problems');
  assert.equal(workspaceHomeFor(null), '/problems');
});
