import test from 'node:test';
import assert from 'node:assert/strict';
import { routeTitleKey, pageTitle, SITE_SUFFIX } from './routeTitles.js';
import { NAV_LINKS, ADMIN_NAV_LINKS } from './nav.js';

test('كل رابط في التنقّل ليه عنوان صفحة', () => {
  for (const link of [...NAV_LINKS, ...ADMIN_NAV_LINKS]) {
    assert.equal(routeTitleKey(link.to), link.label, link.to);
  }
});

test('العنوان بيفضل صح مع الشرطة الأخيرة والـquery', () => {
  assert.equal(routeTitleKey('/problems/'), 'بنك المسائل');
  assert.equal(routeTitleKey('/problems?page=2'), 'بنك المسائل');
  assert.equal(routeTitleKey('/contest#board'), 'المحاكاة الحية');
});

test('مسارات بمعرّف بتاخد عنوان نوعها', () => {
  assert.equal(routeTitleKey('/problem/12'), 'مسألة');
  assert.equal(routeTitleKey('/u/moataz'), 'ملف متسابق');
  assert.equal(routeTitleKey('/submissions/abc123'), 'مراجعة تسليم');
  assert.equal(routeTitleKey('/duel/7'), 'غرفة تحدي');
});

test('البادئة لوحدها من غير معرّف مش عنوان عنصر', () => {
  assert.equal(routeTitleKey('/problem/'), '');
  assert.equal(routeTitleKey('/u/'), '');
});

test('مسار مش معروف مالوش عنوان مخترع', () => {
  assert.equal(routeTitleKey('/nope'), '');
  assert.equal(routeTitleKey(''), 'الصفحة الرئيسية');
  assert.equal(routeTitleKey(null), '');
  assert.equal(routeTitleKey(undefined), '');
});

test('العنوان النهائي فيه اسم الصفحة والمنصة', () => {
  assert.equal(pageTitle('مسألة'), `مسألة · ${SITE_SUFFIX}`);
  assert.equal(pageTitle('مسألة', (text) => (text === 'مسألة' ? 'Problem' : text)), `Problem · ${SITE_SUFFIX}`);
  assert.equal(pageTitle(''), null);
});
