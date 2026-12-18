import test from 'node:test';
import assert from 'node:assert/strict';
import { topicProgress, weakTopics } from './topicProgress.js';

const p = (topic, extra = {}) => ({ id: `${topic}-${Math.random()}`, topic, ...extra });

test('التجميع بالموضوع: محلولة / متعثرة / جرّبها', () => {
  const rows = topicProgress([
    p('DP', { solved: true }),
    p('DP', { attempted: true }),
    p('DP'),
    p('Math'),
    null,
    { id: 'x' },
  ]);
  const dp = rows.find((r) => r.topic === 'DP');
  assert.deepEqual(dp, { topic: 'DP', total: 3, solved: 1, stuck: 1, tried: 2, ratio: 50 });
  const math = rows.find((r) => r.topic === 'Math');
  assert.equal(math.ratio, null, 'من غير محاولات النسبة مش معروفة');
});

test('أضعف المواضيع: المتعثرة الأول وبعدها الأقل نسبة', () => {
  const items = [
    p('Graphs', { attempted: true }), p('Graphs', { attempted: true }), p('Graphs', { attempted: true }),
    p('Math', { solved: true }), p('Math', { solved: true }), p('Math'),
    p('Strings', { solved: true }), p('Strings', { solved: true }), p('Strings', { solved: true }),
  ];
  const weak = weakTopics(items, { limit: 2 });
  assert.deepEqual(weak.map((w) => w.topic), ['Graphs', 'Math']);
});

test('المواضيع الصغيرة والكاملة مش بتظهر', () => {
  const items = [p('Tiny', { attempted: true }), p('Tiny', { attempted: true }), p('Done', { solved: true }), p('Done', { solved: true }), p('Done', { solved: true })];
  assert.deepEqual(weakTopics(items), []);
  assert.deepEqual(weakTopics([]), []);
  assert.deepEqual(topicProgress(null), []);
  assert.equal(weakTopics(items, { minProblems: 1 }).length, 1, 'مع حد أدنى ١ الموضوع الصغير بيظهر');
});
