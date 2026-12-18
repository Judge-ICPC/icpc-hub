/**
 * قائمة اقتراحات الجامعات: استرشادية، بس لازم تفضل سليمة الشكل —
 * كل عنصر له قيمة عربية بتتحفظ وتسمية إنجليزية للعرض، ومن غير تكرار.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { EGYPT_UNIVERSITIES } from './universities.js';

test('القائمة غير فاضية وكل عنصر له value/label', () => {
  assert.ok(Array.isArray(EGYPT_UNIVERSITIES) && EGYPT_UNIVERSITIES.length >= 30);
  for (const u of EGYPT_UNIVERSITIES) {
    assert.equal(typeof u.value, 'string');
    assert.ok(u.value.trim().length > 1, `value فاضية: ${JSON.stringify(u)}`);
    assert.equal(typeof u.label, 'string');
    assert.ok(u.label.trim().length > 1, `label فاضية: ${JSON.stringify(u)}`);
  }
});

test('مفيش جامعة مكررة', () => {
  const values = EGYPT_UNIVERSITIES.map((u) => u.value);
  assert.equal(new Set(values).size, values.length);
});
