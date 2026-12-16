import test from 'node:test';
import assert from 'node:assert/strict';
import { buildGraph, learningPath, nextProblems, prerequisitesOf } from '../src/lib/knowledgeGraph.js';
import { createGraphCache } from '../src/lib/graphStore.js';

const problems = [
  { id: 'p1', slug: 'dp-easy', title: 'DP Easy', topic: 'DP', difficulty: 'Easy', tags: [] },
  { id: 'p2', slug: 'dp-med', title: 'DP Medium', topic: 'DP', difficulty: 'Medium', tags: [] },
  { id: 'p3', slug: 'dp-hard', title: 'DP Hard', topic: 'DP', difficulty: 'Hard', tags: [] },
  { id: 'g1', slug: 'graph-easy', title: 'Graph Easy', topic: 'Graphs', difficulty: 'Easy', tags: [] },
  { id: 'g2', slug: 'graph-med', title: 'Graph Medium', topic: 'Graphs', difficulty: 'Medium', tags: [] },
];
const solves = [
  { userId: 'u1', problemId: 'p1' },
  { userId: 'u2', problemId: 'p1' },
  { userId: 'u1', problemId: 'p2' },
  { userId: 'u2', problemId: 'p2' },
  { userId: 'u3', problemId: 'p2' },
  { userId: 'u3', problemId: 'p3' },
  { userId: 'u1', problemId: 'g1' },
];

test('buildGraph: بيربط الحلول بالمسائل وبيحسب عدد اللي حلوا', () => {
  const g = buildGraph(problems, solves);
  assert.equal(g.problemCount, 5);
  assert.equal(g.solveCount, 7);
  assert.equal(g.nodes.get('p1').solvers.size, 2);
  assert.deepEqual([...g.byTopic.keys()].sort(), ['DP', 'Graphs']);
});

test('nextProblems: بيقدّم المسائل اللي الناس حلوها مع نفس المسألة', () => {
  const g = buildGraph(problems, solves);
  const next = nextProblems(g, 'p1', { limit: 3 });
  assert.equal(next[0].id, 'p2');
  assert.equal(next[0].together, 2);
});

test('nextProblems: مسألة مش موجودة بترجع فاضي مش crash', () => {
  const g = buildGraph(problems, solves);
  assert.deepEqual(nextProblems(g, 'nope'), []);
});

test('nextProblems: بيحدد العدد المطلوب', () => {
  const g = buildGraph(problems, solves);
  assert.ok(nextProblems(g, 'p1', { limit: 1 }).length <= 1);
});

test('prerequisitesOf: أسهل مسائل نفس الموضوع بس', () => {
  const g = buildGraph(problems, solves);
  const pre = prerequisitesOf(g, 'p3', { limit: 3 });
  assert.deepEqual(pre.map((p) => p.id), ['p1', 'p2']);
});

test('learningPath: بيختار أضعف موضوع ويقترح المسألة اللي بعده', () => {
  const g = buildGraph(problems, solves);
  const path = learningPath(g, ['p1', 'p2', 'p3'], { limit: 2 });
  assert.equal(path.weakestTopic, 'Graphs');
  assert.equal(path.strongestTopic, 'DP');
  assert.deepEqual(path.next.map((p) => p.id), ['g1', 'g2']);
});

test('learningPath: طالب لسه مابدأش → كل المواضيع ضعيفة والمسار من الأول', () => {
  const g = buildGraph(problems, solves);
  const path = learningPath(g, [], { limit: 3 });
  assert.equal(path.next.length, 3);
  assert.equal(path.topics.every((t) => t.solvedCount === 0), true);
});

test('learningPath: جراف فاضي → نتيجة فاضية مش crash', () => {
  const path = learningPath(buildGraph([], []), []);
  assert.deepEqual(path.topics, []);
  assert.deepEqual(path.next, []);
  assert.equal(path.weakestTopic, null);
});

test('learningPath: النسبة بتتحسب على عدد مسائل الموضوع مش على الإجمالي', () => {
  const g = buildGraph(problems, solves);
  const path = learningPath(g, ['g1']);
  const graphs = path.topics.find((t) => t.topic === 'Graphs');
  assert.equal(graphs.total, 2);
  assert.equal(graphs.solvedCount, 1);
  assert.equal(graphs.ratio, 0.5);
});

test('graph cache: بيرجّع نفس الجراف جوه الـttl وبينتهي بعده', () => {
  const cache = createGraphCache({ ttlMs: 1000 });
  const g = buildGraph(problems, solves);
  cache.set(g, 0);
  assert.equal(cache.get(500), g);
  assert.equal(cache.get(5000), null);
});

// ---------------------------------------------------------------------------
// العنوان الإنجليزي لازم يوصل للرد النهائي.
//
// الباج اللي بانت على المنصة: صفحة المسألة في وضع en كانت بتعرض «Try next»
// و«قبلها» بعناوين عربية، لأن /api/graph/next بيرجّع title_en: null. الكود
// هنا بيمر على buildGraph → nextProblems/prerequisitesOf → publicNode، فأي
// حلقة في السلسلة تفقد العمود هتطلع عنوان عربي في الواجهة الإنجليزية.
// ---------------------------------------------------------------------------
const bilingual = [
  { id: 'p1', slug: 'sum', title: 'مجموع', title_en: 'Sum', topic: 'Math', difficulty: 'Easy', tags: [] },
  { id: 'p2', slug: 'max', title: 'الأكبر', title_en: 'Maximum', topic: 'Math', difficulty: 'Medium', tags: [] },
  { id: 'p3', slug: 'no-en', title: 'بدون إنجليزي', topic: 'Math', difficulty: 'Hard', tags: [] },
];

test('buildGraph: بيحفظ title_en والمسألة اللي من غيره بتبقى null مش undefined', () => {
  const graph = buildGraph(bilingual, []);
  assert.equal(graph.nodes.get('p1').title_en, 'Sum');
  assert.equal(graph.nodes.get('p3').title_en, null);
});

test('nextProblems/prerequisitesOf: العنوان الإنجليزي بيوصل للرد', () => {
  const graph = buildGraph(bilingual, []);
  const next = nextProblems(graph, 'p1', { limit: 3 });
  const pre = prerequisitesOf(graph, 'p3', { limit: 3 });

  assert.ok(next.length > 0, 'المفروض فيه اقتراحات بعد p1');
  for (const item of next) assert.ok('title_en' in item, `next[${item.slug}] مفيهوش title_en`);
  assert.equal(next.find((n) => n.id === 'p2')?.title_en, 'Maximum');

  assert.ok(pre.length > 0, 'المفروض فيه متطلبات قبل p3');
  for (const item of pre) assert.ok('title_en' in item, `pre[${item.slug}] مفيهوش title_en`);
});

test('publicNode: title_en غايب بيطلع null (الواجهة بتقع على العربي)', () => {
  const graph = buildGraph(bilingual, []);
  const pre = prerequisitesOf(graph, 'p3', { limit: 5 });
  const missing = pre.find((n) => n.slug === 'no-en');
  if (missing) assert.equal(missing.title_en, null);
  const withEn = pre.find((n) => n.slug === 'sum');
  assert.equal(withEn?.title_en, 'Sum');
});
