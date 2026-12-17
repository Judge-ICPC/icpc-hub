import test from 'node:test';
import assert from 'node:assert/strict';

import { shouldRequestFullDict } from './dictFallback.js';

test('بنطلب القاموس كله مرة واحدة بس، وللإنجليزي بس', () => {
  assert.equal(shouldRequestFullDict({ found: false, requested: false }), true);
  assert.equal(shouldRequestFullDict({ found: true }), false, 'المفتاح موجود: مفيش داعي');
  assert.equal(shouldRequestFullDict({ requested: true }), false, 'طلبنا قبل كده');
  assert.equal(shouldRequestFullDict({ lang: 'ar' }), false, 'العربي مش محتاج قاموس');
});
