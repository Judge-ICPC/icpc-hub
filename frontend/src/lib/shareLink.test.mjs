import test from 'node:test';
import assert from 'node:assert/strict';
import { absoluteUrl, problemShareUrl } from './shareLink.js';

test('لينك المسألة بيتبني من الـslug والـorigin', () => {
  assert.equal(problemShareUrl({ origin: 'https://icpc-hub.example', slug: 'sum-two' }), 'https://icpc-hub.example/problem/sum-two');
  assert.equal(problemShareUrl({ origin: 'https://icpc-hub.example/', slug: 'sum-two' }), 'https://icpc-hub.example/problem/sum-two');
  assert.equal(problemShareUrl({ origin: 'http://localhost:5199', slug: 'a b' }), 'http://localhost:5199/problem/a%20b');
  assert.equal(problemShareUrl({ origin: '', slug: 'sum-two' }), '/problem/sum-two');
});

test('من غير slug مفيش لينك', () => {
  assert.equal(problemShareUrl({ origin: 'https://x', slug: '' }), null);
  assert.equal(problemShareUrl({ origin: 'https://x' }), null);
  assert.equal(problemShareUrl(), null);
  assert.equal(problemShareUrl({ origin: 'https://x', slug: '   ' }), null);
});

test('absoluteUrl: مسار داخلي + origin، والمطلق بيفضل زي ما هو', () => {
  assert.equal(absoluteUrl('/contest?contest=demo', 'https://icpchub.app'), 'https://icpchub.app/contest?contest=demo');
  assert.equal(absoluteUrl('/contest', 'https://icpchub.app/'), 'https://icpchub.app/contest');
  assert.equal(absoluteUrl('contest', 'https://icpchub.app'), 'https://icpchub.app/contest');
  assert.equal(absoluteUrl('/u/moataz'), '/u/moataz');
  assert.equal(absoluteUrl('https://x.dev/duel/d1', 'https://icpchub.app'), 'https://x.dev/duel/d1');
  assert.equal(absoluteUrl('', 'https://x.dev'), null);
  assert.equal(absoluteUrl(null), null);
});
