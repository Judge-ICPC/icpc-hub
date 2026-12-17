/**
 * مراجعة الكود لما الفلاج مقفول: 403 برسالة مفهومة، مش 503.
 *
 * ليه الاختبار ده؟ Sentry سجّل خطأ إنتاجي على `POST /api/submissions/:id/review`
 * وهو بيرجع 503 لمجرد إن الميزة مش مفعّلة. أي 5xx بيروح Sentry كعطل، والميزة
 * المقفولة مش عطل — والطالب محتاج رسالة يفهمها، مش «حصل خطأ في السيرفر».
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { featureDisabled } from '../src/lib/errors.js';

test('الميزة المقفولة = 403 مش 5xx (فمافيش حدث Sentry)', () => {
  const err = featureDisabled('مراجعة الكود مش متاحة دلوقتي — جرّب تاني بعد شوية.');
  assert.equal(err.status, 403);
  assert.equal(err.code, 'feature_disabled');
  assert.ok(err.status < 500, 'أي 5xx بيتسجل في Sentry كخطأ إنتاجي');
  assert.match(err.message, /مش متاحة/);
});

test('مسار المراجعة بيستخدم الـ403 ومش بيرمي 503', () => {
  const src = readFileSync(new URL('../src/routes/submissions.js', import.meta.url), 'utf8');
  const block = src.slice(src.indexOf("post('/:id/review'"), src.indexOf("post('/:id/review'") + 900);
  assert.match(block, /featureDisabled\(/, 'المسار لازم يرمي featureDisabled');
  assert.doesNotMatch(block, /unavailable\(\s*'feature_disabled'/, 'مش 503 للميزة المقفولة');
});
