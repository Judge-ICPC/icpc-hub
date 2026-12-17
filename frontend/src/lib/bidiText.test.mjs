import test from 'node:test';
import assert from 'node:assert/strict';
import { splitBidiRuns } from './bidiText.js';

const rebuild = (text) => splitBidiRuns(text).map((r) => r.text).join('');
const isolated = (text) => splitBidiRuns(text).filter((r) => r.bidi).map((r) => r.text);

test('الأمثلة اللي فيها أقواس لاتينية بتتعزل', () => {
  assert.deepEqual(isolated('مثال: [2, 3, 1] و [1] → YES'), [': [2, 3, 1] ', ' [1] → YES']);
});

test('النص بيتقسّم من غير ما يضيع منه حرف', () => {
  const text = 'مثال: [2, 3, 1] و [1] → YES. المصفوفة مرتبة.';
  assert.equal(rebuild(text), text);
});

test('النص العربي الخالص ما بيتعزلش', () => {
  assert.deepEqual(splitBidiRuns('المصفوفة مرتبة تصاعديًا'), [{ text: 'المصفوفة مرتبة تصاعديًا', bidi: false }]);
});

test('الأرقام لوحدها ما بتتعزلش (الترقيم العربي يفضل زي ما هو)', () => {
  assert.deepEqual(splitBidiRuns('١٢٣ و ٤٥٦').filter((r) => r.bidi), []);
});

test('مدخلات فاضية أو مش نص', () => {
  assert.deepEqual(splitBidiRuns(''), []);
  assert.deepEqual(splitBidiRuns(null), []);
  assert.deepEqual(splitBidiRuns(undefined), []);
});
