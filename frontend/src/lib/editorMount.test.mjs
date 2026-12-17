import test from 'node:test';
import assert from 'node:assert/strict';

import { hasIdleCallback, revealWhenSettled } from './editorMount.js';

test('بيستخدم requestIdleCallback لما يكون موجود ويلغي بالـhandle الصح', () => {
  const calls = [];
  const win = {
    requestIdleCallback: (fn, opts) => {
      calls.push({ fn, opts });
      return 7;
    },
    cancelIdleCallback: (h) => calls.push({ cancelled: h }),
  };
  assert.equal(hasIdleCallback(win), true);
  let revealed = 0;
  const cancel = revealWhenSettled(() => revealed++, { target: win, timeout: 1500 });
  assert.equal(calls[0].opts.timeout, 1500);
  calls[0].fn();
  assert.equal(revealed, 1);
  cancel();
  assert.deepEqual(calls[1], { cancelled: 7 });
});

test('من غير idle callback بيرجع لـsetTimeout بالمهلة القصيرة', () => {
  let scheduled = null;
  const win = {
    setTimeout: (fn, ms) => {
      scheduled = { fn, ms };
      return 3;
    },
    clearTimeout: (h) => {
      scheduled = { cleared: h };
    },
  };
  assert.equal(hasIdleCallback(win), false);
  let revealed = 0;
  const cancel = revealWhenSettled(() => revealed++, { target: win, delay: 600 });
  assert.equal(scheduled.ms, 600);
  scheduled.fn();
  assert.equal(revealed, 1);
  cancel();
  assert.deepEqual(scheduled, { cleared: 3 });
});

test('من غير onReveal أو من غير بيئة مابيعملش حاجة', () => {
  assert.equal(typeof revealWhenSettled(undefined, { target: {} }), 'function');
  assert.equal(typeof revealWhenSettled(() => {}, { target: null }), 'function');
});
