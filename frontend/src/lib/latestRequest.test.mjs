import test from 'node:test';
import assert from 'node:assert/strict';

import { createLatestGuard } from './latestRequest.js';

test('الحارس بيقبل الأحدث بس: الرد القديم مايكتبش فوق الجديد', () => {
  const guard = createLatestGuard();
  const first = guard.begin(); // طلب البحث القديم
  const second = guard.begin(); // المستخدم كتب حرف زيادة
  // الرد القديم وصل متأخر — لازم يتطنّش
  assert.equal(guard.isCurrent(first), false);
  assert.equal(guard.isCurrent(second), true);
});

test('الحارس بيسيب النداء الواحد يعدي', () => {
  const guard = createLatestGuard();
  const only = guard.begin();
  assert.equal(guard.isCurrent(only), true);
});

test('reset بيلغي اللي في الطريق', () => {
  const guard = createLatestGuard();
  const pending = guard.begin();
  guard.reset();
  assert.equal(guard.isCurrent(pending), false);
});
