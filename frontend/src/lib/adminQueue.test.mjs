import test from 'node:test';
import assert from 'node:assert/strict';

import { recheckNotice } from './adminQueue.js';

test('كل رد من إعادة التصحيح بيقول للأدمن حصل إيه', () => {
  assert.deepEqual(recheckNotice({ claimed: true, verdict: 'accepted' }), { kind: 'judged', verdict: 'accepted' });
  assert.deepEqual(recheckNotice({ claimed: true, verdict: 'pending' }), { kind: 'queued' });
  assert.deepEqual(recheckNotice({ claimed: false, verdict: 'pending' }), { kind: 'claimed-elsewhere' });
  assert.deepEqual(recheckNotice(null), { kind: 'unknown' });
  assert.deepEqual(recheckNotice({ claimed: true }), { kind: 'queued' });
});
