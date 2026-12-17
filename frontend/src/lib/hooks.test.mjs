/**
 * pollUntil — الحلقة اللي بتستنى نتيجة التحكيم.
 *
 * التسليم بيعتمد عليها: لو وقفت بدري الطالب يفتكر حله ضاع، ولو ماوقفتش
 * بيفضل مستني للأبد. اللي بيتثبت هنا: بتخلص أول ما الشرط يتحقق، بتستحمل
 * عدد أخطاء متتالية محدود، وبتوقف عند المهلة.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { pollUntil } from './hooks.js';

const opts = { intervalMs: 5, timeoutMs: 300 };

test('بتخلص أول ما shouldStop يبقى true', async () => {
  let calls = 0;
  const value = await pollUntil(
    async () => {
      calls += 1;
      return { status: calls >= 3 ? 'done' : 'pending' };
    },
    { ...opts, shouldStop: (v) => v.status === 'done' },
  );
  assert.deepEqual(value, { status: 'done' });
  assert.equal(calls, 3);
});

test('خطأ مؤقت واحد مايوقفش الحلقة لو maxErrors بيسمح', async () => {
  let calls = 0;
  const value = await pollUntil(
    async () => {
      calls += 1;
      if (calls === 1) throw new Error('شبكة');
      return { status: calls >= 3 ? 'done' : 'pending' };
    },
    { ...opts, maxErrors: 2, shouldStop: (v) => v.status === 'done' },
  );
  assert.equal(value.status, 'done');
  assert.equal(calls, 3);
});

test('أخطاء متتالية أكتر من maxErrors بترمي آخر خطأ', async () => {
  let calls = 0;
  await assert.rejects(
    pollUntil(
      async () => {
        calls += 1;
        throw new Error(`خطأ ${calls}`);
      },
      { ...opts, maxErrors: 1 },
    ),
    /خطأ 2/,
  );
});

test('maxErrors الافتراضي صفر: أول خطأ بيوقف', async () => {
  await assert.rejects(pollUntil(async () => { throw new Error('بوم'); }, opts), /بوم/);
});

test('المهلة بتوقف الحلقة وبترجّع آخر قيمة وصلت', async () => {
  const value = await pollUntil(async () => ({ status: 'pending' }), {
    intervalMs: 5,
    timeoutMs: 40,
    shouldStop: (v) => v.status === 'done',
  });
  assert.deepEqual(value, { status: 'pending' }, 'آخر قيمة معروفة أحسن من رمي');
});

test('من غير أي قيمة خالص المهلة بترمي', async () => {
  await assert.rejects(
    pollUntil(async () => { throw new Error('لسه'); }, { intervalMs: 5, timeoutMs: 40, maxErrors: 100 }),
    /لسه/,
  );
});
