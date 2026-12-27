/**
 * قفل مسائل المسابقة **الجارية** — الشرح مايظهرش والمسابقة شغالة.
 *
 * فيه قفلين مختلفين في المشروع:
 *   • القفل العادي (`sealedProblemIds`): المسألة مقفولة قبل بدايتها.
 *   • القفل ده: المسألة ظاهرة (المتسابق محتاج يقراها ويحلها)، بس **الشرح
 *     والحل** ممنوعين لحد ما المسابقة تخلص. من غير القفل ده أي متسابق يفتح
 *     صفحة المسألة أثناء المسابقة ويقرا الفكرة والحل خطوة بخطوة.
 *
 * `loadRunningContestProblemIds` هي الطبقة اللي بتقرأ الحقائق من الداتابيز.
 * المهم فيها إنها **تفشل مقفولة**: لو الاستعلام رجّع خطأ لازم ترمي، مش ترجّع
 * Set فاضي — لأن الـSet الفاضي معناه «مفيش مسابقة شغالة» = الشرح مفتوح للكل.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadRunningContestProblemIds, runningContestProblemIds } from '../src/lib/contestSeal.js';

const NOW = Date.parse('2026-12-27T10:00:00.000Z');
const P1 = '11111111-1111-4111-8111-111111111111';
const P2 = '22222222-2222-4222-8222-222222222222';
const P3 = '33333333-3333-4333-8333-333333333333';
const C_RUNNING = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const C_FUTURE = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const C_DONE = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';

const contest = (id, start, end) => ({ id, start_time: start, end_time: end });

/** عميل مزيّف بيرجّع صفوف محددة، وبيسجّل كل جدول اتقرأ. */
function fakeSupabase({ contests = [], links = [], contestError = null, linkError = null } = {}) {
  const readTables = [];
  const queries = [];

  const builder = (table) => {
    readTables.push(table);
    const q = { table, filters: [] };
    queries.push(q);
    const chain = {
      select() {
        return chain;
      },
      lte(column, value) {
        q.filters.push([column, value]);
        return chain;
      },
      gte(column, value) {
        q.filters.push([column, value]);
        return chain;
      },
      eq() {
        return chain;
      },
      in(column, values) {
        q.filters.push([column, values]);
        return chain;
      },
      then(onFulfilled, onRejected) {
        let payload;
        if (table === 'contests') {
          if (contestError) return Promise.resolve({ data: null, error: contestError }).then(onFulfilled, onRejected);
          const startFilter = q.filters.find(([col]) => col === 'start_time');
          const endFilter = q.filters.find(([col]) => col === 'end_time');
          const rows = contests.filter(
            (c) =>
              (!startFilter || String(c.start_time) <= String(startFilter[1])) &&
              (!endFilter || String(c.end_time) >= String(endFilter[1])),
          );
          payload = { data: rows, error: null };
        } else if (table === 'contest_problems') {
          if (linkError) return Promise.resolve({ data: null, error: linkError }).then(onFulfilled, onRejected);
          const inFilter = q.filters.find(([col]) => col === 'contest_id');
          const ids = new Set(inFilter?.[1] ?? []);
          payload = { data: links.filter((l) => ids.has(l.contest_id)), error: null };
        } else {
          payload = { data: [], error: null };
        }
        return Promise.resolve(payload).then(onFulfilled, onRejected);
      },
    };
    return chain;
  };

  return { from: builder, readTables, queries };
}

test('الدالة النقية: المسابقة الجارية بس اللي بتحمي مسائلها', () => {
  const ids = runningContestProblemIds({
    contests: [
      contest(C_RUNNING, '2026-12-27T09:00:00.000Z', '2026-12-27T12:00:00.000Z'),
      contest(C_FUTURE, '2026-12-28T09:00:00.000Z', '2026-12-28T12:00:00.000Z'),
      contest(C_DONE, '2026-12-26T09:00:00.000Z', '2026-12-26T12:00:00.000Z'),
    ],
    contestProblems: [
      { contest_id: C_RUNNING, problem_id: P1 },
      { contest_id: C_RUNNING, problem_id: P2 },
      { contest_id: C_FUTURE, problem_id: P3 },
      { contest_id: C_DONE, problem_id: P3 },
    ],
    now: NOW,
  });
  assert.deepEqual([...ids].sort(), [P1, P2].sort());
});

test('الدالة النقية: حدود المسابقة شاملة — البداية والنهاية بالظبط جوه القفل', () => {
  const inside = runningContestProblemIds({
    contests: [contest(C_RUNNING, '2026-12-27T10:00:00.000Z', '2026-12-27T12:00:00.000Z')],
    contestProblems: [{ contest_id: C_RUNNING, problem_id: P1 }],
    now: NOW,
  });
  assert.ok(inside.has(P1), 'لحظة البداية لازم تبقى مقفولة');

  const atEnd = runningContestProblemIds({
    contests: [contest(C_RUNNING, '2026-12-27T08:00:00.000Z', '2026-12-27T10:00:00.000Z')],
    contestProblems: [{ contest_id: C_RUNNING, problem_id: P1 }],
    now: NOW,
  });
  assert.ok(atEnd.has(P1), 'لحظة النهاية لسه مقفولة');

  const afterEnd = runningContestProblemIds({
    contests: [contest(C_RUNNING, '2026-12-27T08:00:00.000Z', '2026-12-27T09:59:59.000Z')],
    contestProblems: [{ contest_id: C_RUNNING, problem_id: P1 }],
    now: NOW,
  });
  assert.equal(afterEnd.size, 0, 'بعد النهاية الشرح بيرجع');
});

test('الدالة النقية: تواريخ بايظة أو ناقصة مش بتقفل حاجة ومش بتكسر', () => {
  const ids = runningContestProblemIds({
    contests: [{ id: C_RUNNING, start_time: null, end_time: undefined }, { id: C_FUTURE }],
    contestProblems: [{ contest_id: C_RUNNING, problem_id: P1 }],
    now: NOW,
  });
  assert.equal(ids.size, 0);
});

test('من الداتابيز: بترجّع مسائل المسابقة الشغالة دلوقتي', async () => {
  const supabase = fakeSupabase({
    contests: [contest(C_RUNNING, '2026-12-27T09:00:00.000Z', '2026-12-27T12:00:00.000Z')],
    links: [
      { contest_id: C_RUNNING, problem_id: P1 },
      { contest_id: C_RUNNING, problem_id: P2 },
    ],
  });
  const ids = await loadRunningContestProblemIds(supabase, { now: NOW });
  assert.deepEqual([...ids].sort(), [P1, P2].sort());
  assert.deepEqual(supabase.readTables, ['contests', 'contest_problems']);
});

test('من الداتابيز: مفيش مسابقة شغالة = مفيش قراءة تانية أصلًا', async () => {
  const supabase = fakeSupabase({ contests: [], links: [] });
  const ids = await loadRunningContestProblemIds(supabase, { now: NOW });
  assert.equal(ids.size, 0);
  assert.deepEqual(supabase.readTables, ['contests'], 'مايستعلمش عن المسائل من غير داعي');
});

test('من الداتابيز: خطأ في قراءة المسابقات بيرمي — مش Set فاضي', async () => {
  const supabase = fakeSupabase({ contestError: { code: '42P01', message: 'relation "contests" does not exist' } });
  await assert.rejects(
    () => loadRunningContestProblemIds(supabase, { now: NOW }),
    (error) => /does not exist/.test(String(error?.message ?? '')),
    'الفشل لازم يطلع فوق (fail closed) بدل ما يفتح الشرح للكل',
  );
});

test('من الداتابيز: خطأ في قراءة مسائل المسابقة بيرمي كمان', async () => {
  const supabase = fakeSupabase({
    contests: [contest(C_RUNNING, '2026-12-27T09:00:00.000Z', '2026-12-27T12:00:00.000Z')],
    linkError: { code: '57014', message: 'canceling statement due to statement timeout' },
  });
  await assert.rejects(
    () => loadRunningContestProblemIds(supabase, { now: NOW }),
    (error) => /statement timeout/.test(String(error?.message ?? '')),
  );
});

test('من الداتابيز: مسائل مسابقة لسه ما بدأتش مش بتتقفل', async () => {
  const supabase = fakeSupabase({
    contests: [contest(C_FUTURE, '2026-12-28T09:00:00.000Z', '2026-12-28T12:00:00.000Z')],
    links: [{ contest_id: C_FUTURE, problem_id: P3 }],
  });
  const ids = await loadRunningContestProblemIds(supabase, { now: NOW });
  assert.equal(ids.size, 0);
});
