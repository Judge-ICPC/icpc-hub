import test from 'node:test';
import assert from 'node:assert/strict';
import { safeHref } from './safeHref.js';

test('safeHref: روابط آمنة بتعدي زي ما هي', () => {
  assert.equal(safeHref('https://codeforces.com/contest/1/problem/A'), 'https://codeforces.com/contest/1/problem/A');
  assert.equal(safeHref('http://example.com/x'), 'http://example.com/x');
  assert.equal(safeHref('mailto:a@b.io'), 'mailto:a@b.io');
  assert.equal(safeHref('/problems'), '/problems');
  assert.equal(safeHref('#top'), '#top');
});

test('safeHref: بروتوكولات خطرة بتترفض', () => {
  assert.equal(safeHref('javascript:alert(1)'), '#');
  assert.equal(safeHref('JaVaScRiPt:alert(1)'), '#');
  assert.equal(safeHref('  javascript:alert(1)'), '#');
  assert.equal(safeHref('data:text/html,<script>alert(1)</script>'), '#');
  assert.equal(safeHref('vbscript:msgbox(1)'), '#');
  assert.equal(safeHref('//evil.example/phish'), '#');
});

test('safeHref: قيم مش نصية أو فاضية بترجع للـfallback', () => {
  assert.equal(safeHref(''), '#');
  assert.equal(safeHref('   '), '#');
  assert.equal(safeHref(null), '#');
  assert.equal(safeHref(undefined), '#');
  assert.equal(safeHref(42), '#');
  assert.equal(safeHref('javascript:x', '/fallback'), '/fallback');
});
