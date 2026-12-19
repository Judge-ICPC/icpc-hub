/**
 * Wave 4 — منطق واجهة Relay وChemistry (نقي من غير DOM):
 * حالة قفل المحرر للحامل/غير الحامل، عداد الحيازة، أهداف
 * التسليم، وحراسة مصدر للمكونات (safeHref، صفر innerHTML خطرة،
 * القواميس المخصصة relay/chemistry بلا تصادم).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  relayLockInfo, holderElapsedSeconds, formatHoldClock, handoffTargets,
} from './teamRelayState.js';

const MEMBERS = [
  { userId: 'u1', displayName: 'Leader' },
  { userId: 'u2', displayName: 'Mate' },
];
const activePayload = {
  currentUserId: 'u1',
  members: MEMBERS,
  session: {
    status: 'active', activeHolderUserId: 'u1', holderSince: '2026-01-01T10:00:00.000Z',
    requestedByUserId: null, version: 3,
  },
};

test('relayLockInfo: الحامل مش مقفول، الزميل مقفول، والمنتهية مفتوحة للكل', () => {
  assert.equal(relayLockInfo(activePayload, 'u1').locked, false);
  assert.equal(relayLockInfo(activePayload, 'u1').isHolder, true);

  const mate = relayLockInfo(activePayload, 'u2');
  assert.equal(mate.locked, true);
  assert.equal(mate.holderName, 'Leader');

  const ended = relayLockInfo(
    { ...activePayload, session: { ...activePayload.session, status: 'ended' } },
    'u2',
  );
  assert.equal(ended.locked, false);
  assert.equal(ended.active, false);

  assert.equal(relayLockInfo(null, 'u1').locked, false);
});

test('relayLockInfo: طلب الكيبورد بيظهر لصاحبه وللحامل (requesterName)', () => {
  const payload = {
    ...activePayload,
    session: { ...activePayload.session, requestedByUserId: 'u2' },
  };
  const holderView = relayLockInfo(payload, 'u1');
  assert.equal(holderView.requesterName, 'Mate');
  assert.equal(holderView.requestedByMe, false);

  const requesterView = relayLockInfo(payload, 'u2');
  assert.equal(requesterView.requestedByMe, true);
});

test('holderElapsedSeconds وformatHoldClock', () => {
  const since = Date.parse('2026-01-01T10:00:00.000Z');
  assert.equal(holderElapsedSeconds({ holderSince: new Date(since).toISOString() }, since + 95_000), 95);
  assert.equal(holderElapsedSeconds({ holderSince: 'مش تاريخ' }, since), 0);
  assert.equal(holderElapsedSeconds(null, since), 0);

  assert.equal(formatHoldClock(0), '0:00');
  assert.equal(formatHoldClock(65), '1:05');
  assert.equal(formatHoldClock(3661), '1:01:01');
  assert.equal(formatHoldClock(-5), '0:00');
});

test('handoffTargets: الفريق كله ما عدا الحامل', () => {
  assert.deepEqual(handoffTargets(activePayload).map((m) => m.userId), ['u2']);
  assert.deepEqual(handoffTargets(null), []);
});

test('TeamRelayPanel: قفل المحرر والسكراتشباد والتسليم من غير innerHTML خطرة', () => {
  const src = readFileSync(new URL('../components/TeamRelayPanel.jsx', import.meta.url), 'utf8');
  assert.ok(src.includes('onLockChange'), 'الصفحة لازم تعرف حالة القفل');
  assert.ok(src.includes('updateRelayScratchpad'), 'حفظ الملاحظات مربوط بالـ API');
  assert.ok(src.includes('handoffRelayKeyboard'), 'التسليم مربوط');
  assert.ok(src.includes('utilization'), 'PC Utilization معروض');
  assert.ok(!src.includes('dangerouslySetInnerHTML'));
});

test('CodeEditor والمحرر: readOnly بيقفل الكتابة لغير الحامل', () => {
  const editor = readFileSync(new URL('../components/CodeEditor.jsx', import.meta.url), 'utf8');
  assert.ok(editor.includes('EditorState.readOnly.of(readOnly)'));
  assert.ok(editor.includes('EditorView.editable.of(!readOnly)'));

  const solve = readFileSync(new URL('../pages/ProblemSolve.jsx', import.meta.url), 'utf8');
  assert.ok(solve.includes('TeamRelayPanel'));
  assert.ok(solve.includes('readOnly={relayLocked}'));
});

test('TeamChemistryPanel: روابط CF عبر safeHref والتبديل مربوط بالـ opt-in', () => {
  const src = readFileSync(new URL('../components/TeamChemistryPanel.jsx', import.meta.url), 'utf8');
  assert.ok(src.includes('safeHref(CF_PROFILE'), 'روابط الـ handles لازم تعدي على safeHref');
  assert.ok(src.includes('setTeamChemistryOptIn'), 'زر الـ opt-in مربوط بالسيرفر');
  assert.ok(src.includes('aria-pressed={optIn}'), 'التبديل له حالة معلنة');
  assert.ok(src.includes('chemistry__fill'), 'أعمدة المهارات مرسومة');
  assert.ok(!src.includes('dangerouslySetInnerHTML'));

  const lab = readFileSync(new URL('../pages/CfLab.jsx', import.meta.url), 'utf8');
  assert.ok(lab.includes('TeamChemistryPanel'), 'القسم جوه CfLab');
});

test('قواميس relay وchemistry: مفاتيح متماثلة بين اللغتين ومن غير تصادم بينهما', async () => {
  const relay = await import('../i18n/dict/relay.js');
  const chemistry = await import('../i18n/dict/chemistry.js');

  assert.deepEqual(Object.keys(relay.arabic).sort(), Object.keys(relay.default).sort());
  assert.deepEqual(Object.keys(chemistry.arabic).sort(), Object.keys(chemistry.default).sort());

  const relayKeys = new Set(Object.keys(relay.default));
  for (const key of Object.keys(chemistry.default)) {
    assert.ok(!relayKeys.has(key), `تصادم مفتاح: ${key}`);
    assert.ok(key.startsWith('chemistry.'), `مفتاح chemistry مش في الـ namespace: ${key}`);
  }
  for (const key of relayKeys) assert.ok(key.startsWith('relay.'));

  // المفاتيح اللي المكونات بتقراها فعلًا موجودة
  assert.ok(relay.default['relay.youHold']);
  assert.ok(chemistry.default['chemistry.optIn']);
  assert.ok(chemistry.arabic['chemistry.pillar.dp_greedy']);
});
