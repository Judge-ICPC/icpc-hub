import test from 'node:test';
import assert from 'node:assert/strict';

import {
  HISTORY_KEY,
  HISTORY_MAX,
  bestRound,
  formatRoundDate,
  historySeries,
  historySummary,
  normalizeHistory,
  readHistory,
  recordRound,
  writeHistory,
} from './practiceHistory.js';

function memoryStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    dump: () => Object.fromEntries(map),
  };
}

const round = (id, solved, penalty, mode = 'custom') => ({
  id,
  mode,
  solved,
  total: 4,
  penalty,
  startedAt: 1000,
  finishedAt: 2000,
});

test('التسجيل بيحط الأحدث الأول وما بيكررش نفس الجولة', () => {
  const first = recordRound([], round('r1', 2, 90));
  assert.equal(first.length, 1);
  assert.equal(first[0].id, 'r1');
  const twice = recordRound(first, round('r1', 3, 60));
  assert.equal(twice.length, 1);
  assert.equal(twice[0].solved, 2, 'الجولة القديمة ما بتتغيّرش بعد ما تتسجل');
  const next = recordRound(twice, round('r2', 4, 30, 'rehearsal'));
  assert.deepEqual(next.map((r) => r.id), ['r2', 'r1']);
  assert.equal(next[0].mode, 'rehearsal');
});

test('السقف بيتحترم والمدخلات الباظة بتتشال', () => {
  let list = [];
  for (let i = 0; i < HISTORY_MAX + 5; i += 1) list = recordRound(list, round(`r${i}`, 1, 10));
  assert.equal(list.length, HISTORY_MAX);
  assert.equal(list[0].id, `r${HISTORY_MAX + 4}`);
  assert.deepEqual(normalizeHistory([{ id: 'a' }, { id: 'a' }, null, { solved: 2 }, 'x']), [{ id: 'a' }]);
  assert.deepEqual(recordRound([], { solved: 1 }), []);
});

test('أفضل جولة: أعلى محلول وبعدها أقل جزاء', () => {
  const list = [round('a', 3, 120), round('b', 3, 80), round('c', 1, 10)];
  assert.equal(bestRound(list).id, 'b');
  assert.equal(bestRound([]), null);
  const summary = historySummary(list);
  assert.equal(summary.rounds, 3);
  assert.equal(summary.averageSolved, 2.3);
  assert.deepEqual(historySummary([]), { rounds: 0, best: null, averageSolved: 0 });
});

test('التخزين: قراءة وكتابة وبوظان', () => {
  const store = memoryStorage();
  assert.equal(writeHistory(store, [round('r1', 2, 50)]), true);
  assert.equal(store.getItem(HISTORY_KEY).includes('r1'), true);
  assert.equal(readHistory(store).length, 1);
  assert.deepEqual(readHistory(memoryStorage({ [HISTORY_KEY]: 'not json' })), []);
  assert.deepEqual(readHistory(memoryStorage({ [HISTORY_KEY]: '{"a":1}' })), []);
  assert.deepEqual(readHistory(null), []);
});

test('تاريخ الجولة بصيغة ثابتة', () => {
  assert.equal(formatRoundDate(0), '—');
  assert.equal(formatRoundDate(null), '—');
  assert.match(formatRoundDate(1797546121817), /^\d{2}\/\d{2} \d{2}:\d{2}$/);
});

test('سلسلة الرسم من الأقدم للأحدث والقيم الباظة صفر', () => {
  const list = [round('c', 4, 20), round('b', 2, 40), round('a', 1, 60)];
  assert.deepEqual(historySeries(list), [1, 2, 4]);
  assert.deepEqual(historySeries(list, 'penalty'), [60, 40, 20]);
  assert.deepEqual(historySeries([]), []);
  assert.deepEqual(historySeries([{ id: 'x', solved: 'oops' }]), [0]);
});

// تاريخ الجولة بيتعرض بتوقيت القاهرة زي باقي المنصة، مش بتوقيت جهاز الطالب.
test('formatRoundDate: يوم القاهرة مش يوم الجهاز', () => {
  // ٢٢:٣٠ UTC = ١٢:٣٠ بعد نص الليل بتوقيت القاهرة (UTC+2)، فالليلة دي يوم ١٨.
  assert.equal(formatRoundDate(Date.parse('2026-12-17T22:30:00Z')), '18/12 00:30');
  // وقت النهار: ٠٩:٠٥ UTC = ١١:٠٥ بالقاهرة.
  assert.equal(formatRoundDate(Date.parse('2026-12-18T09:05:00Z')), '18/12 11:05');
});

test('formatRoundDate: قيم باظة بترجع شرطة', () => {
  assert.equal(formatRoundDate(0), '—');
  assert.equal(formatRoundDate(-5), '—');
  assert.equal(formatRoundDate('مش رقم'), '—');
  assert.equal(formatRoundDate(undefined), '—');
});
