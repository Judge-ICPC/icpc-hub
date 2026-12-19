/**
 * مساعدات كارت ربط Codeforces: عدّاد التحدي وكولداون المزامنة —
 * منطق نقي من غير DOM، زائد حراسة مصدر للمكوّن (safeHref + صفر innerHTML).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { cooldownRemainingSeconds, formatCountdown, cfViewState, CF_SYNC_COOLDOWN_MS } from './cfConnect.js';

test('cooldownRemainingSeconds: بلا آخر مزامنة = 0، ومستقبلية = المتبقي', () => {
  const now = Date.parse('2026-01-01T12:00:00.000Z');
  assert.equal(cooldownRemainingSeconds(null, now), 0);
  assert.equal(cooldownRemainingSeconds(undefined, now), 0);
  const syncedAt = new Date(now - 60_000).toISOString();
  assert.equal(cooldownRemainingSeconds(syncedAt, now), 240);
  const past = new Date(now - CF_SYNC_COOLDOWN_MS - 1000).toISOString();
  assert.equal(cooldownRemainingSeconds(past, now), 0);
});

test('formatCountdown: m:ss وh:mm:ss', () => {
  assert.equal(formatCountdown(0), '0:00');
  assert.equal(formatCountdown(5000), '0:05');
  assert.equal(formatCountdown(65_000), '1:05');
  assert.equal(formatCountdown(3_661_000), '1:01:01');
  assert.equal(formatCountdown(-1000), '0:00');
});

test('cfViewState: transitions بين idle وpending وexpired وlinked', () => {
  const now = Date.parse('2026-01-01T12:00:00.000Z');
  const future = new Date(now + 60_000).toISOString();
  const past = new Date(now - 60_000).toISOString();
  assert.equal(cfViewState({ nowMs: now }), 'idle');
  assert.equal(cfViewState({ pendingExpiresAt: future, nowMs: now }), 'pending');
  assert.equal(cfViewState({ pendingExpiresAt: past, nowMs: now }), 'expired');
  assert.equal(cfViewState({ linked: true, pendingExpiresAt: future, nowMs: now }), 'linked');
});

test('CodeforcesConnect: روابط خارجية بتعدي على safeHref ومفيش innerHTML خطرة', () => {
  const src = readFileSync(new URL('../components/CodeforcesConnect.jsx', import.meta.url), 'utf8');
  assert.ok(src.includes('safeHref(challenge.problemUrl)'), 'problem link must go through safeHref');
  assert.ok(!src.includes('dangerouslySetInnerHTML'));
});

test('CodeforcesConnect: displays rank and rating without a CF avatar', () => {
  const src = readFileSync(new URL('../components/CodeforcesConnect.jsx', import.meta.url), 'utf8');
  assert.ok(!src.includes('me.avatarUrl'));
  assert.ok(src.includes('me.rank') && src.includes('me.rating'));
});
