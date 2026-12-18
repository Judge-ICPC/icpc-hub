import test from 'node:test';
import assert from 'node:assert/strict';
import { discussionHref, discussionHash } from './communityLink.js';

test('لينك النقاش: منشور بعينه، القسم، والمدخلات الفاضية', () => {
  assert.equal(discussionHref('sum-two', 'p-1'), '/problem/sum-two#post-p-1');
  assert.equal(discussionHref('sum-two'), '/problem/sum-two#discussion');
  assert.equal(discussionHref('sum two', ''), '/problem/sum%20two#discussion');
  assert.equal(discussionHref('', 'p-1'), null);
  assert.equal(discussionHref(null), null);
  assert.equal(discussionHref(undefined), null);
});

test('قراءة الـhash: قسم النقاش أو منشور، وغير كده بيتجاهل', () => {
  assert.deepEqual(discussionHash('#discussion'), { kind: 'section', id: 'discussion' });
  assert.deepEqual(discussionHash('discussion'), { kind: 'section', id: 'discussion' });
  assert.deepEqual(discussionHash('#post-abc'), { kind: 'post', id: 'post-abc' });
  assert.equal(discussionHash('#post-'), null);
  assert.equal(discussionHash('#other'), null);
  assert.equal(discussionHash(''), null);
  assert.equal(discussionHash(null), null);
});
