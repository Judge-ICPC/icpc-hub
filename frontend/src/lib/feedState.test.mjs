import test from 'node:test';
import assert from 'node:assert/strict';

import { feedState } from './feedState.js';

test('الفشل مش فاضي، والبيانات بتغلب الاتنين', () => {
  assert.equal(feedState({ count: 3, error: true }), 'ready');
  assert.equal(feedState({ error: true }), 'failed');
  assert.equal(feedState({ error: true, loading: true }), 'failed');
  assert.equal(feedState({ loading: true }), 'loading');
  assert.equal(feedState({}), 'empty');
  assert.equal(feedState(), 'empty');
});
