/**
 * إدخال المستخدم في تقارير Codeforces — النص اللي بيتحول لـhandles.
 *
 * ده المدخل الوحيد في الصفحتين (تحليل ما بعد المسابقة + تدريب الفريق)، وأي
 * غلط فيه بيظهر في التقرير نفسه: اسم مرفوض، أو نفس الشخص مرتين وأرقامه
 * محسوبة مرتين.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { parseHandles, validateContestId, validateHandle } from './codeforces.js';

test('فصل بالفاصلة العربية والإنجليزي والمسافات', () => {
  assert.deepEqual(parseHandles('tourist, Benq،  Petr\n rng_58'), ['tourist', 'Benq', 'Petr', 'rng_58']);
});

test('نفس الشخص بحالات حروف مختلفة بيتحسب مرة واحدة', () => {
  // Codeforces مش بيفرّق بين Mike وmike — سيب الاتنين = صفين لنفس الشخص.
  assert.deepEqual(parseHandles('Mike, mike, MIKE'), ['Mike']);
  assert.deepEqual(parseHandles('tourist, Tourist'), ['tourist']);
});

test('لينك بروفايل بيتحوّل لاسم المستخدم', () => {
  assert.deepEqual(parseHandles('https://codeforces.com/profile/tourist'), ['tourist']);
  assert.deepEqual(parseHandles('codeforces.com/profile/Benq, https://www.codeforces.com/profile/petr?locale=en'), ['Benq', 'petr']);
});

test('لينك مش بتاع بروفايل بيفضل زي ما هو (وبعدين validateHandle بيرفضه)', () => {
  const [handle] = parseHandles('https://codeforces.com/contest/1234');
  assert.equal(handle, 'https://codeforces.com/contest/1234');
  assert.ok(validateHandle(handle));
});

test('اسم صحيح وحالة فاضية', () => {
  assert.deepEqual(parseHandles(''), []);
  assert.deepEqual(parseHandles(null), []);
  assert.equal(validateHandle('rng_58'), null);
  assert.equal(validateHandle('a.b-c'), null);
});

test('رقم المسابقة أرقام بس', () => {
  assert.equal(validateContestId('1987'), null);
  assert.ok(validateContestId(''));
  assert.ok(validateContestId('1987abc'));
});
