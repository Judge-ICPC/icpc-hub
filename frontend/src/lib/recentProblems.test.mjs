import test from 'node:test';
import assert from 'node:assert/strict';
import { RECENT_KEY, RECENT_MAX, normalizeRecent, readRecent, recordRecent } from './recentProblems.js';

function memoryStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    dump: () => Object.fromEntries(map),
  };
}

test('التسجيل بيحط الأحدث الأول وما بيكررش نفس المسألة', () => {
  const store = memoryStorage();
  recordRecent(store, { slug: 'a', title: 'أ' }, 1000);
  recordRecent(store, { slug: 'b', title: 'ب' }, 2000);
  const list = recordRecent(store, { slug: 'a', title: 'أ' }, 3000);
  assert.deepEqual(list.map((i) => i.slug), ['a', 'b']);
  assert.equal(list[0].at, 3000);
  assert.deepEqual(readRecent(store).map((i) => i.slug), ['a', 'b']);
});

test('السقف بيتحترم والمسألة من غير slug ما بتتسجلش', () => {
  const store = memoryStorage();
  for (let i = 0; i < RECENT_MAX + 3; i += 1) recordRecent(store, { slug: `p${i}` }, i);
  const list = readRecent(store);
  assert.equal(list.length, RECENT_MAX);
  assert.equal(list[0].slug, `p${RECENT_MAX + 2}`);
  const before = store.dump()[RECENT_KEY];
  recordRecent(store, { title: 'بدون slug' }, 9999);
  assert.equal(store.dump()[RECENT_KEY], before);
});

test('التخزين البايظ بيرجع قائمة فاضية', () => {
  assert.deepEqual(readRecent(memoryStorage({ [RECENT_KEY]: 'nope' })), []);
  assert.deepEqual(readRecent(memoryStorage({ [RECENT_KEY]: '{"a":1}' })), []);
  assert.deepEqual(readRecent(null), []);
  assert.deepEqual(normalizeRecent([{ slug: 'a' }, { slug: 'a' }, 'a', { slug: '' }, null]), [{ slug: 'a' }]);
});
