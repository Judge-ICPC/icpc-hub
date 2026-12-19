import test from 'node:test';
import assert from 'node:assert/strict';
import { TOPIC_LABELS, arabicTopic, topicLabel } from './topicLabels.js';

test('كل موضوع في البنك ليه اسم عربي', () => {
  for (const topic of ['DP', 'Graphs', 'Greedy', 'Data Structures', 'Strings', 'Math', 'Binary Search', 'Geometry']) {
    assert.ok(arabicTopic(topic), topic);
  }
});

test('العربي بياخد الاسم العربي، والإنجليزي بيفضل إنجليزي', () => {
  assert.equal(topicLabel('Data Structures', 'ar'), 'هياكل البيانات');
  assert.equal(topicLabel('Data Structures', 'en'), 'Data Structures');
  // الافتراضي عربي، زي باقي الواجهة.
  assert.equal(topicLabel('Math'), 'الرياضيات');
});

test('نص مش موضوع معروف بيرجع زي ما هو', () => {
  assert.equal(arabicTopic('Chemistry'), null);
  assert.equal(topicLabel('Chemistry', 'ar'), 'Chemistry');
  assert.equal(topicLabel(null, 'ar'), null);
  assert.equal(topicLabel(undefined, 'ar'), undefined);
});

test('الفراغات حوالين الاسم مش بتكسر المطابقة', () => {
  assert.equal(arabicTopic('  DP  '), TOPIC_LABELS.DP);
});
