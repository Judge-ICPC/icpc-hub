import test from 'node:test';
import assert from 'node:assert/strict';
import { validateAvatarInput, MAX_AVATAR_DATA_URL_LEN } from '../src/lib/avatar.js';

const pad16 = (bytes) => Buffer.concat([Buffer.from(bytes), Buffer.alloc(16)]);

test('validateAvatarInput يقبل null أو نص فاضي لحذف الصورة', () => {
  assert.deepEqual(validateAvatarInput(null), { ok: true, value: null });
  assert.deepEqual(validateAvatarInput(''), { ok: true, value: null });
  assert.deepEqual(validateAvatarInput('   '), { ok: true, value: null });
});

test('validateAvatarInput يقبل صور Google و GitHub بـ https بس', () => {
  const g = 'https://lh3.googleusercontent.com/a/ACg8ocTest';
  const gh = 'https://avatars.githubusercontent.com/u/12345?v=4';
  assert.deepEqual(validateAvatarInput(g), { ok: true, value: g });
  assert.deepEqual(validateAvatarInput(gh), { ok: true, value: gh });

  assert.equal(validateAvatarInput('https://evil.example.com/a.png').ok, false);
  assert.equal(validateAvatarInput('http://avatars.githubusercontent.com/u/1').ok, false);
});

test('validateAvatarInput يفحص magic bytes للـ PNG و JPEG و WebP', () => {
  const png = `data:image/png;base64,${pad16([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).toString('base64')}`;
  const jpg = `data:image/jpeg;base64,${pad16([0xff, 0xd8, 0xff, 0xe0]).toString('base64')}`;
  const webp = `data:image/webp;base64,${Buffer.concat([
    Buffer.from('RIFF'),
    Buffer.from([0x24, 0, 0, 0]),
    Buffer.from('WEBP'),
    Buffer.alloc(12),
  ]).toString('base64')}`;

  assert.equal(validateAvatarInput(png).ok, true);
  assert.equal(validateAvatarInput(jpg).ok, true);
  assert.equal(validateAvatarInput(webp).ok, true);
});

test('validateAvatarInput يرفض SVG والملفات المتنكرة والحجم الزايد', () => {
  const svg = `data:image/svg+xml;base64,${Buffer.from('<svg onload=alert(1)/>').toString('base64')}`;
  const html = `data:text/html;base64,${Buffer.from('<script>alert(1)</script>').toString('base64')}`;
  const fakePng = `data:image/png;base64,${Buffer.from('not-actually-a-png-payload').toString('base64')}`;
  const huge = `data:image/png;base64,${'A'.repeat(MAX_AVATAR_DATA_URL_LEN)}`;

  assert.equal(validateAvatarInput(svg).ok, false);
  assert.equal(validateAvatarInput(html).ok, false);
  assert.equal(validateAvatarInput(fakePng).ok, false);
  assert.equal(validateAvatarInput(huge).ok, false);
  assert.equal(validateAvatarInput(123).ok, false);
});
