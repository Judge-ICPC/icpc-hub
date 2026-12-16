import test from 'node:test';
import assert from 'node:assert/strict';
import { crashRef, crashSummary, CRASH_SUMMARY_MAX } from './crashScreen.js';

test('المرجع بشكل ثابت: CR- + وقت بالثواني + أربع خانات', () => {
  assert.match(crashRef(1_700_000_000_000, 0.5), /^CR-[0-9A-Z]{6}-[0-9A-Z]{4}$/);
});

test('نفس الوقت ونفس العشوائي = نفس المرجع (ينفع ندوّر بيه)', () => {
  assert.equal(crashRef(1_700_000_000_000, 0.42), crashRef(1_700_000_000_000, 0.42));
});

test('مراجع مختلفة لثواني مختلفة أو عشوائي مختلف', () => {
  const a = crashRef(1_700_000_000_000, 0.1);
  const b = crashRef(1_700_000_001_000, 0.1);
  const c = crashRef(1_700_000_000_000, 0.9);
  assert.notEqual(a, b);
  assert.notEqual(a, c);
});

test('مفيش حروف بتتلخبط مع أرقام في المرجع', () => {
  for (const random of [0, 0.01, 0.25, 0.5, 0.75, 0.99]) {
    const tail = crashRef(1_700_000_000_000, random).split('-')[2];
    assert.equal(/[ILOU]/.test(tail), false, tail);
  }
});

test('العشوائي الغلط ما يكسرش المرجع', () => {
  assert.match(crashRef(1_700_000_000_000, Number.NaN), /^CR-[0-9A-Z]{6}-[0-9A-Z]{4}$/);
  assert.match(crashRef(1_700_000_000_000, -5), /^CR-[0-9A-Z]{6}-[0-9A-Z]{4}$/);
  assert.match(crashRef(1_700_000_000_000, 7), /^CR-[0-9A-Z]{6}-[0-9A-Z]{4}$/);
});

test('الملخص بيحط نوع الخطأ ورسالته في سطر واحد', () => {
  const err = new TypeError('x is undefined\n  at Page (App.jsx:12)');
  assert.equal(crashSummary(err), 'TypeError: x is undefined at Page (App.jsx:12)');
});

test('خطأ من غير رسالة بيفضل مفهوم', () => {
  assert.equal(crashSummary(new Error('')), 'Error');
});

test('الملخص بيتعامل مع اللي مش Error', () => {
  assert.equal(crashSummary(null), 'Unknown error');
  assert.equal(crashSummary(undefined), 'Unknown error');
  assert.equal(crashSummary('  '), 'Unknown error');
  assert.equal(crashSummary('boom'), 'boom');
  assert.equal(crashSummary({ code: 500 }), '{"code":500}');
});

test('الملخص محدود الطول وبيعلّم إنه اتقطع', () => {
  const out = crashSummary(new Error('x'.repeat(CRASH_SUMMARY_MAX * 3)));
  assert.equal(out.length, CRASH_SUMMARY_MAX);
  assert.equal(out.endsWith('…'), true);
  assert.equal(out.startsWith('Error: xxx'), true);
});

test('حد غلط بيرجع للحد الافتراضي بدل ما يقطع لصفر', () => {
  const long = new Error('y'.repeat(CRASH_SUMMARY_MAX * 2));
  assert.equal(crashSummary(long, 0).length, CRASH_SUMMARY_MAX);
  assert.equal(crashSummary(long, Number.NaN).length, CRASH_SUMMARY_MAX);
});
