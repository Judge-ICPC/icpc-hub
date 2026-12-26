import test from 'node:test';
import assert from 'node:assert/strict';
import { SOLVED_LINE, problemSolvedLine } from './contestProblemLine.js';

test('مسابقة من غير فرق: مفيش «0 من 0» ولا «أول حل»', () => {
  const line = problemSolvedLine({ solvedBy: 0, teams: 0 });
  assert.deepEqual(line, { key: SOLVED_LINE.noTeams, vars: {} });
});

test('فيه فرق ومحدش حل: بيقول من كام فريق بدل صفر', () => {
  const line = problemSolvedLine({ solvedBy: 0, teams: 7 });
  assert.deepEqual(line, { key: SOLVED_LINE.none, vars: { b: 7 } });
});

test('فيه حل: السطر القديم زي ما هو ومعاه أول حل', () => {
  const line = problemSolvedLine({ solvedBy: 3, teams: 7 });
  assert.deepEqual(line, { key: SOLVED_LINE.some, vars: { a: 3, b: 7 }, needsFirst: true });
});

test('قيم سالبة أو ناقصة بتتعامل كصفر من غير ما تكسر السطر', () => {
  assert.deepEqual(problemSolvedLine(), { key: SOLVED_LINE.noTeams, vars: {} });
  assert.deepEqual(problemSolvedLine({ solvedBy: -1, teams: 2 }), { key: SOLVED_LINE.none, vars: { b: 2 } });
});
