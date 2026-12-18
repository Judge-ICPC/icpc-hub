import test from 'node:test';
import assert from 'node:assert/strict';
import { publicProfileUrl } from './profileShare.js';

test('لينك البروفايل العام: handle عادي، بـ@، مسافات، وقيم فاضية', () => {
  assert.equal(publicProfileUrl('moataz', 'https://icpchub.app'), 'https://icpchub.app/u/moataz');
  assert.equal(publicProfileUrl('moataz', 'https://icpchub.app/'), 'https://icpchub.app/u/moataz');
  assert.equal(publicProfileUrl('@moataz'), '/u/moataz');
  assert.equal(publicProfileUrl('  moataz  ', ''), '/u/moataz');
  assert.equal(publicProfileUrl('mo ataz'), '/u/mo%20ataz');
  assert.equal(publicProfileUrl(''), null);
  assert.equal(publicProfileUrl('   '), null);
  assert.equal(publicProfileUrl(null), null);
  assert.equal(publicProfileUrl(undefined, 'https://x.dev'), null);
});
