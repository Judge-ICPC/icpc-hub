import test from 'node:test';
import assert from 'node:assert/strict';

import { AR_EG_DICT } from '../i18n/arEg.js';
import { loadDictionary, translate, setLanguage } from '../i18n/index.js';

await loadDictionary();

const extractVars = (str) => (str.match(/\{\w+\}/g) || []).sort();

test('قاموس العامية المصرية فيه تغطية شاملة ومفيش قيم فاضية', () => {
  const entries = Object.entries(AR_EG_DICT);
  assert.ok(entries.length >= 150, `المتوقع 150+ مدخل، الموجود ${entries.length}`);

  for (const [key, val] of entries) {
    assert.equal(typeof val, 'string', `القيمة للمفتاح "${key}" مش نص`);
    assert.ok(val.trim().length > 0, `القيمة للمفتاح "${key}" فاضية`);
  }
});

test('كل متغير تنسيق {var} في المفتاح محفوظ زي ما هو في العامية المصرية', () => {
  const mismatches = [];
  for (const [key, val] of Object.entries(AR_EG_DICT)) {
    const expected = extractVars(key);
    const actual = extractVars(val);
    if (JSON.stringify(expected) !== JSON.stringify(actual)) {
      mismatches.push({ key, expected, actual });
    }
  }
  assert.deepEqual(mismatches, [], `اختلاف في المتغيرات: ${JSON.stringify(mismatches)}`);
});

test('الترجمة بالعامية المصرية شغالة ومش بتأثر على الإنجليزي', () => {
  try {
    setLanguage('ar');
    assert.equal(translate('من أول مسألة'), 'من أول مسألة تحلّها');
    assert.equal(
      translate('من {n} مسألة', { n: 1048 }),
      'من أصل 1048 مسألة',
    );

    setLanguage('en');
    assert.equal(translate('من أول مسألة'), 'From first problem');
    assert.equal(translate('من {n} مسألة', { n: 1048 }), 'of 1048 problems');
  } finally {
    setLanguage('en');
  }
});
