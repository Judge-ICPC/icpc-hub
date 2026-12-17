/**
 * ملخص طابور التصحيح: الأدمن لازم يشوف التسليمات الواقفة قبل ما الطلبة
 * يشتكوا، والملخص نفسه مايغلطش في العد.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { STUCK_AFTER_MS, stuckSummary } from '../src/lib/judgeQueue.js';

const NOW = Date.parse('2026-12-17T10:00:00.000Z');
const ago = (minutes) => new Date(NOW - minutes * 60000).toISOString();

test('بيعد المعلّق كله، والواقف بس هو اللي بيتفصّل', () => {
  const rows = [
    { id: 'a', verdict: 'pending', created_at: ago(9), user_id: 'u1', problem_id: 'p1' },
    { id: 'b', verdict: 'pending', created_at: ago(1), user_id: 'u2', problem_id: 'p2' },
    { id: 'c', verdict: 'accepted', created_at: ago(30) },
    { id: 'd', verdict: 'pending', created_at: ago(4), user_id: 'u3', problem_id: 'p3', judged_at: ago(3) },
    null,
  ];
  const summary = stuckSummary(rows, { now: NOW });
  assert.equal(summary.pending, 3);
  assert.equal(summary.stuck, 2, 'اللي عمره دقيقة واحدة مش واقف');
  assert.equal(summary.oldestMinutes, 9);
  assert.deepEqual(summary.items.map((i) => i.id), ['a', 'd']);
  assert.equal(summary.items[1].claimed, true, 'الحجز بيبان في الملخص');
});

test('الحد الزمني والعدد بيتحكموا من برّه', () => {
  const rows = [
    { id: 'a', verdict: 'pending', created_at: ago(5) },
    { id: 'b', verdict: 'pending', created_at: ago(3) },
  ];
  assert.equal(stuckSummary(rows, { now: NOW, stuckMs: 60000 }).stuck, 2);
  assert.equal(stuckSummary(rows, { now: NOW, stuckMs: STUCK_AFTER_MS, limit: 1 }).items.length, 1);
  assert.deepEqual(stuckSummary([], { now: NOW }), { pending: 0, stuck: 0, oldestMinutes: 0, items: [] });
});

test('تاريخ مش صالح مايكسرش الملخص', () => {
  const summary = stuckSummary([{ id: 'x', verdict: 'pending', created_at: 'not-a-date' }], { now: NOW });
  assert.equal(summary.pending, 1);
  assert.equal(summary.stuck, 0);
  assert.equal(summary.oldestMinutes, 0);
});

test('الصفوف الواقفة بتيجي باسم الطالب واسم المسألة', () => {
  const rows = [
    { id: 'a', verdict: 'pending', created_at: ago(9), user_id: 'u1', problem_id: 'p1' },
    { id: 'b', verdict: 'pending', created_at: ago(7), user_id: 'gone', problem_id: 'p2' },
  ];
  const summary = stuckSummary(rows, {
    now: NOW,
    users: [{ id: 'u1', name: 'Moataz Mohamed', handle: 'moataz' }],
    problems: [{ id: 'p1', title: 'Knapsack', slug: 'knapsack' }],
  });
  assert.deepEqual(summary.items[0].user, { name: 'Moataz Mohamed', handle: 'moataz' });
  assert.deepEqual(summary.items[0].problem, { title: 'Knapsack', slug: 'knapsack' });
  assert.equal(summary.items[1].user, null, 'حساب مش موجود مايكسرش الصف');
  assert.equal(summary.items[1].problem, null);
});
