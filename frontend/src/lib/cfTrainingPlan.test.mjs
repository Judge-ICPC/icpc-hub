import test from 'node:test';
import assert from 'node:assert/strict';

import { PLAN_MAX, PLAN_MIN, trainingPlan } from './cfTrainingPlan.js';

const bank = [
  { slug: 'graphs-medium-2', title: 'Graphs Medium 2', topic: 'Graphs', difficulty: 'Medium', points: 300 },
  { slug: 'graphs-medium-1', title: 'Graphs Medium 1', topic: 'Graphs', difficulty: 'Medium', points: 300 },
  { slug: 'graphs-hard-1', topic: 'Graphs', difficulty: 'Hard' },
  { slug: 'graphs-easy-1', topic: 'Graphs', difficulty: 'Easy' },
  { slug: 'graphs-medium-0', topic: 'Graphs', difficulty: 'Medium', solved: true },
  { slug: 'graphs-sealed-1', topic: 'Graphs', difficulty: 'Medium', sealed: true },
  { slug: 'dp-easy-1', topic: 'DP', difficulty: 'Easy' },
  { slug: 'dp-easy-2', topic: 'DP', difficulty: 'Easy' },
  { slug: 'dp-easy-3', topic: 'DP', difficulty: 'Easy' },
  { slug: 'dp-medium-1', topic: 'DP', difficulty: 'Medium' },
  { slug: 'math-easy-1', topic: 'Math', difficulty: 'Easy' },
  { slug: 'impl-easy-1', topic: 'Implementation', difficulty: 'Easy' },
  { slug: 'strings-easy-1', topic: 'Strings', difficulty: 'Easy' },
  { slug: 'brute-easy-1', topic: 'Brute Force', difficulty: 'Easy' },
];

function contestProblem(index, { solved = false, attempts = 0, tags = [] } = {}) {
  return { index, name: 'Problem ' + index, tags, solved, attempts };
}

function analysis(problems) {
  return { problems };
}

test('trainingPlan بيرتب الأولويات: المسألة اللي اتجربت ومااتحلتش قبل الباقي', () => {
  const report = trainingPlan(
    analysis([
      contestProblem('A', { solved: true, attempts: 1, tags: ['implementation', 'strings'] }),
      contestProblem('B', { attempts: 0, tags: ['dp', 'math'] }),
      contestProblem('C', { attempts: 3, tags: ['graphs'] }),
      contestProblem('D', { solved: true, attempts: 1, tags: ['brute force'] }),
    ]),
    bank,
  );

  assert.equal(report.items.length, PLAN_MAX);
  assert.equal(report.complete, true);
  assert.equal(report.items[0].slug, 'graphs-medium-1');
  assert.equal(report.items[0].reason, 'missed');
  assert.equal(report.items[0].fromIndex, 'C');
  assert.equal(report.focus[0].index, 'C');
});

test('trainingPlan بيستبعد مسائل البنك المحلولة والمقفولة', () => {
  const report = trainingPlan(
    analysis([contestProblem('C', { attempts: 2, tags: ['graphs'] })]),
    bank,
  );

  const slugs = report.items.map((item) => item.slug);
  assert.ok(!slugs.includes('graphs-medium-0'));
  assert.ok(!slugs.includes('graphs-sealed-1'));
  assert.equal(slugs[0], 'graphs-medium-1');
});

test('trainingPlan بيرجع لأي مستوى لو مفيش مسألة بنفس المستوى المقترح', () => {
  const report = trainingPlan(
    analysis([contestProblem('C', { attempts: 2, tags: ['graphs'] })]),
    [{ slug: 'graphs-easy-only', topic: 'Graphs', difficulty: 'Easy' }],
  );

  assert.deepEqual(report.items.map((item) => item.slug), ['graphs-easy-only']);
  assert.equal(report.items[0].level, 'Medium');
  assert.equal(report.complete, false);
});

test('trainingPlan مابيكررش مسألة وبيسقّف كل موضوع بمسألتين', () => {
  const report = trainingPlan(
    analysis([
      contestProblem('A', { attempts: 2, tags: ['dp'] }),
      contestProblem('B', { attempts: 2, tags: ['dp'] }),
      contestProblem('D', { attempts: 1, tags: ['dp'] }),
    ]),
    bank,
  );

  const slugs = report.items.map((item) => item.slug);
  assert.equal(new Set(slugs).size, slugs.length);
  assert.ok(slugs.filter((slug) => slug.startsWith('dp-')).length <= 2);
  assert.ok(slugs.length <= PLAN_MAX);
});

test('trainingPlan حتمي مهما كان ترتيب البنك', () => {
  const first = trainingPlan(
    analysis([contestProblem('C', { attempts: 2, tags: ['graphs'] })]),
    bank,
  );
  const second = trainingPlan(
    analysis([contestProblem('C', { attempts: 2, tags: ['graphs'] })]),
    bank.slice().reverse(),
  );

  assert.deepEqual(first.items, second.items);
});

test('trainingPlan بيرجع خطة ناقصة بدل ما يخترع مسائل', () => {
  const report = trainingPlan(
    analysis([contestProblem('C', { attempts: 2, tags: ['graphs'] })]),
    [{ slug: 'graphs-medium-1', topic: 'Graphs', difficulty: 'Medium' }],
  );

  assert.equal(report.items.length, 1);
  assert.ok(report.items.length < PLAN_MIN);
  assert.equal(report.complete, false);
});

test('trainingPlan بيتعامل مع مدخلات فاضية', () => {
  assert.deepEqual(trainingPlan(null, []), {
    items: [],
    focus: [],
    min: PLAN_MIN,
    max: PLAN_MAX,
    complete: false,
  });

  const noTopics = trainingPlan(analysis([contestProblem('A', { attempts: 1 })]), bank);
  assert.deepEqual(noTopics.items, []);
});
