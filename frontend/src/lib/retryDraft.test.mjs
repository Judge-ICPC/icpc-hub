import test from 'node:test';
import assert from 'node:assert/strict';
import { retryTarget, initialLanguage } from './retryDraft.js';

const problem = { slug: 'b2-dp-knapsack-exactly-k-items', title: 'حقيبة' };
const submission = { language: 'python', code: 'print(1)\n', verdict: 'wrong_answer' };

test('تسليم صالح بيرجّع مسار المسألة بنفس اللغة', () => {
  assert.deepEqual(retryTarget(submission, problem), {
    slug: 'b2-dp-knapsack-exactly-k-items',
    language: 'python',
    code: 'print(1)\n',
    path: '/problem/b2-dp-knapsack-exactly-k-items?lang=python',
  });
});

test('لغة بحروف كبيرة بتتوحّد', () => {
  assert.equal(retryTarget({ ...submission, language: 'Java' }, problem).language, 'java');
});

test('من غير كود أو بلغة مش من لغات المحرر مفيش مسار', () => {
  assert.equal(retryTarget({ ...submission, code: '' }, problem), null);
  assert.equal(retryTarget({ ...submission, code: '   ' }, problem), null);
  assert.equal(retryTarget({ ...submission, code: undefined }, problem), null);
  assert.equal(retryTarget({ ...submission, language: 'cobol' }, problem), null);
  assert.equal(retryTarget({ ...submission, language: '' }, problem), null);
});

test('من غير مسألة مفيش مسار (ولا لينك مكسور)', () => {
  assert.equal(retryTarget(submission, null), null);
  assert.equal(retryTarget(submission, { slug: '' }), null);
});

test('اسم المسألة بيتعمل له encode في المسار', () => {
  const target = retryTarget(submission, { slug: 'a/b c' });
  assert.equal(target.path, '/problem/a%2Fb%20c?lang=python');
});

test('اللغة الابتدائية بتتقرا من الرابط', () => {
  assert.equal(initialLanguage('?lang=python'), 'python');
  assert.equal(initialLanguage('?lang=JAVA&x=1'), 'java');
  assert.equal(initialLanguage('?x=1&lang=cpp'), 'cpp');
});

test('لغة غلط أو غايبة بترجع للافتراضي', () => {
  assert.equal(initialLanguage('?lang=cobol'), 'cpp');
  assert.equal(initialLanguage(''), 'cpp');
  assert.equal(initialLanguage(null), 'cpp');
  assert.equal(initialLanguage('?lang='), 'cpp');
  assert.equal(initialLanguage('?lang=cobol', 'java'), 'java');
  assert.equal(initialLanguage('', 'java'), 'java');
});
