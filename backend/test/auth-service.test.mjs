import test from 'node:test';
import assert from 'node:assert/strict';
import { hashPassword, verifyPassword, signAccessToken, verifyAccessToken } from '../src/lib/authService.js';

test('كلمة المرور بتتخزن hash وبتتأكد صح وغلط', async () => {
  const stored = await hashPassword('correct-horse-123');
  assert.match(stored, /^scrypt:/);
  assert.equal(await verifyPassword('correct-horse-123', stored), true);
  assert.equal(await verifyPassword('wrong-password', stored), false);
  assert.equal(await verifyPassword('correct-horse-123', null), false);
});

test('JWT بيتوقع وبيتأكد، والتلاعب بيترفض', () => {
  const { token } = signAccessToken({ id: 'user-1', email: 'a@example.com' });
  assert.deepEqual(verifyAccessToken(token), { id: 'user-1', email: 'a@example.com' });
  const tampered = token.slice(0, -2) + 'xx';
  assert.equal(verifyAccessToken(tampered), null);
  assert.equal(verifyAccessToken('garbage'), null);
});
