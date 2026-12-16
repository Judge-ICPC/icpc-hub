import test from 'node:test';
import assert from 'node:assert/strict';
import { buildBookmarkletHref, buildDnaSummaryText, cfRankTone } from './cfTools.js';

test('cfRankTone maps Codeforces ranks cleanly and falls back safely', () => {
  assert.equal(cfRankTone('Legendary Grandmaster'), 'gm');
  assert.equal(cfRankTone('Candidate Master'), 'cm');
  assert.equal(cfRankTone('Specialist'), 'specialist');
  assert.equal(cfRankTone(''), 'unrated');
  assert.equal(cfRankTone(null), 'unrated');
});

test('buildBookmarkletHref produces safe javascript URI pointing to origin', () => {
  const href = buildBookmarkletHref('https://icpc-hub.vercel.app/tools?x=1');
  assert.ok(href.startsWith('javascript:'));
  assert.ok(decodeURI(href).includes('"https://icpc-hub.vercel.app"'));
  assert.ok(decodeURI(href).includes('/cf-postmortem?contestId='));
  assert.ok(decodeURI(href).includes('/tools?handle='));

  const badOrigin = buildBookmarkletHref('javascript:alert(1)');
  assert.ok(decodeURI(badOrigin).includes('"https://icpc-hub.vercel.app"'));
});

test('buildDnaSummaryText formats readable summary for team/coach sharing', () => {
  const text = buildDnaSummaryText({
    user: { handle: 'tourist', rating: 3800, maxRating: 4009, rank: 'legendary grandmaster' },
    stats: { uniqueSolved: 120, acceptanceRate: 78.5, activeStreakDays: 9 },
    weakTopics: [{ topic: 'Bitmask', solved: 1, attempted: 3 }],
    missedUpsolves: [{ contestId: 2000, index: 'F', name: 'Hard DP', attempts: 4, url: 'https://codeforces.com/contest/2000/problem/F' }],
    recommendedBankProblems: [{ title_en: 'Bitmask Trick', topic: 'Bitmask', difficulty: 'Hard' }],
  });
  assert.ok(text.includes('@tourist'));
  assert.ok(text.includes('3800'));
  assert.ok(text.includes('Bitmask (1/3)'));
  assert.ok(text.includes('2000F Hard DP'));
  assert.ok(text.includes('Bitmask Trick'));
  assert.equal(buildDnaSummaryText(null), '');
});
