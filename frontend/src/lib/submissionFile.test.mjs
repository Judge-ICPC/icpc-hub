import test from 'node:test';
import assert from 'node:assert/strict';
import { fileExtension, submissionFileName } from './submissionFile.js';

test('الامتداد بيتطابق مع لغة التسليمة', () => {
  assert.equal(fileExtension('cpp'), 'cpp');
  assert.equal(fileExtension('C++'), 'cpp');
  assert.equal(fileExtension('python'), 'py');
  assert.equal(fileExtension('java'), 'java');
  assert.equal(fileExtension('  Java  '), 'java');
  assert.equal(fileExtension('cobol'), 'txt');
  assert.equal(fileExtension(null), 'txt');
});

test('اسم الملف نضيف وآمن وبيمشي مع الـslug والمعرّف', () => {
  assert.equal(
    submissionFileName({ language: 'cpp', problemSlug: 'sum-two', submissionId: '9f2a1b7c-1111' }),
    'icpc-sum-two-9f2a1b7c.cpp',
  );
  assert.equal(submissionFileName({ language: 'python', problemSlug: 'A B/C' }), 'icpc-a-b-c.py');
  assert.equal(submissionFileName({ language: 'java' }), 'icpc-submission.java');
  assert.equal(submissionFileName({}), 'icpc-submission.txt');
  assert.equal(submissionFileName({ language: 'cpp', problemSlug: '---' }), 'icpc-submission.cpp');
});
