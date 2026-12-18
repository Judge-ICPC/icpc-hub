import test from 'node:test';
import assert from 'node:assert/strict';

import {
  SAVED_KEY,
  SAVED_MAX,
  filterSavedProblems,
  isSaved,
  normalizeSaved,
  problemKey,
  readSaved,
  savedKeys,
  savedListSummary,
  toggleSaved,
  writeSaved,
} from './savedProblems.js';

function memoryStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
    dump: () => Object.fromEntries(map),
  };
}

const p1 = { slug: 'sum', title: 'مجموع', topic: 'Math', difficulty: 'Easy' };
const p2 = { id: 7, title: 'مسار', topic: 'Graphs', difficulty: 'Medium' };

test('مفتاح المسألة: slug ثم id ثم code', () => {
  assert.equal(problemKey(p1), 'sum');
  assert.equal(problemKey(p2), '7');
  assert.equal(problemKey({ code: 'A' }), 'A');
  assert.equal(problemKey(null), '');
});

test('الحفظ والإزالة بيدوروا على نفس المسألة', () => {
  const added = toggleSaved([], p1, 1000);
  assert.equal(added.saved, true);
  assert.equal(added.list.length, 1);
  assert.equal(added.list[0].key, 'sum');
  assert.equal(added.list[0].at, 1000);
  assert.equal(isSaved(added.list, 'sum'), true);

  const removed = toggleSaved(added.list, p1, 2000);
  assert.equal(removed.saved, false);
  assert.deepEqual(removed.list, []);
});

test('الحفظ مرتين ما بيكررش المسألة', () => {
  const once = toggleSaved([], p1).list;
  const twice = toggleSaved([{ key: 'sum' }, ...once], p1).list;
  assert.deepEqual(twice, []);
  const normalized = normalizeSaved([{ key: 'sum' }, { key: 'sum' }, 'sum']);
  assert.equal(normalized.length, 1);
});

test('الأحدث الأول والسقف بيتحترم', () => {
  const many = Array.from({ length: SAVED_MAX }, (_, i) => ({ key: `p${i}` }));
  const next = toggleSaved(many, p1);
  assert.equal(next.list.length, SAVED_MAX);
  assert.equal(next.list[0].key, 'sum');
  assert.equal(next.list[next.list.length - 1].key, `p${SAVED_MAX - 2}`);
});

test('التخزين: قراءة وكتابة وبوظان', () => {
  const store = memoryStorage();
  assert.equal(writeSaved(store, [p1, p2]), true);
  assert.equal(store.getItem(SAVED_KEY).includes('sum'), true);
  assert.deepEqual(readSaved(store).map((i) => i.key), ['sum', '7']);

  const broken = memoryStorage({ [SAVED_KEY]: '{oops' });
  assert.deepEqual(readSaved(broken), []);
  assert.deepEqual(readSaved(memoryStorage({ [SAVED_KEY]: '{"a":1}' })), []);
  assert.deepEqual(readSaved(null), []);
});

test('الفلترة بترجع المحفوظ بس بنفس ترتيب البنك', () => {
  const bank = [p1, p2, { slug: 'grid', title: 'شبكة' }];
  const list = toggleSaved(toggleSaved([], p1).list, bank[2]).list;
  assert.deepEqual(filterSavedProblems(bank, list).map((p) => p.slug), ['sum', 'grid']);
  assert.deepEqual([...savedKeys(list)], ['grid', 'sum']);
  assert.deepEqual(filterSavedProblems(bank, []), []);
});

test('ملخّص القائمة: العدد والمواضيع المختلفة', () => {
  assert.deepEqual(savedListSummary([]), { count: 0, topics: 0 });
  const list = [
    { key: 'a', topic: 'Math' },
    { key: 'b', topic: 'Math' },
    { key: 'c', topic: 'DP' },
    { key: 'd' },
  ];
  assert.deepEqual(savedListSummary(list), { count: 4, topics: 2 });
});
