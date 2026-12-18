import test from 'node:test';
import assert from 'node:assert/strict';
import { CSV_HEADER, csvCell, submissionsToCsv } from './submissionsCsv.js';

test('الهروب من الفواصل والاقتباسات والأسطر', () => {
  assert.equal(csvCell('عادي'), 'عادي');
  assert.equal(csvCell('a,b'), '"a,b"');
  assert.equal(csvCell('قول "كذا"'), '"قول ""كذا"""');
  assert.equal(csvCell('سطر\nجديد'), '"سطر\nجديد"');
  assert.equal(csvCell(null), '');
  assert.equal(csvCell(undefined), '');
  assert.equal(csvCell(0), '0');
});

test('التصدير فيه هيدر وصف لكل تسليمة', () => {
  const csv = submissionsToCsv([
    { id: 's1', title: 'مجموع, عددين', verdict: 'مقبول', lang: 'C++17', runtime: '0.04s', points: 100, iso: '2026-12-18T00:00:00Z' },
    { id: 's2', title: 'أقصر مسار', verdict: 'مرفوض', lang: 'Python 3', runtime: '—', points: 0, iso: '' },
  ]);
  const lines = csv.split('\n');
  assert.equal(lines[0], CSV_HEADER.join(','));
  assert.equal(lines.length, 3);
  assert.ok(lines[1].includes('"مجموع, عددين"'), 'العنوان اللي فيه فاصلة بيتلفّ');
  assert.ok(lines[1].includes('0.04'), 'الوقت من غير حرف s');
  assert.ok(lines[2].startsWith(','), 'التاريخ الفاضي بيسيب خلية فاضية');
});

test('قائمة فاضية = هيدر بس', () => {
  assert.equal(submissionsToCsv([]), CSV_HEADER.join(','));
  assert.equal(submissionsToCsv(null), CSV_HEADER.join(','));
});

test('الحكم في الملف هو الخام مش النص المعروض', () => {
  const csv = submissionsToCsv([{ id: 'x', title: 'مسألة', verdict: 'مقبول', rawVerdict: 'accepted' }]);
  assert.ok(csv.includes('accepted'), 'بيستخدم الحكم الخام');
  assert.ok(!csv.includes('مقبول'));
  const fallback = submissionsToCsv([{ id: 'y', title: 'مسألة', verdict: 'مقبول' }]);
  assert.ok(fallback.includes('مقبول'), 'من غير خام بيرجع للنص المعروض');
});
