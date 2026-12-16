import test from 'node:test';
import assert from 'node:assert/strict';
import { needsFix, verdictHelp } from './verdictHelp.js';

test('كل حكم معروف ليه شرح وخطوة تالية', () => {
  for (const status of [
    'accepted',
    'wrong_answer',
    'time_limit',
    'memory_limit',
    'runtime_error',
    'compilation_error',
    'internal_error',
  ]) {
    const help = verdictHelp(status);
    assert.ok(help.what.length > 10, `شرح ناقص لـ${status}`);
    assert.ok(help.next.length > 10, `خطوة تالية ناقصة لـ${status}`);
  }
});

test('حكم غير معروف بيرجع نص افتراضي بدل ما يوقع', () => {
  const help = verdictHelp('something_new');
  assert.ok(help.what && help.next);
  assert.equal(verdictHelp(undefined).what, help.what);
});

test('needsFix بيميّز الأحكام اللي محتاجة تعديل كود', () => {
  assert.equal(needsFix('accepted'), false);
  assert.equal(needsFix('pending'), false);
  assert.equal(needsFix('internal_error'), false);
  assert.equal(needsFix('wrong_answer'), true);
  assert.equal(needsFix('compilation_error'), true);
});

test('أسماء الأحكام اللي الباك إند بيبعتها فعلاً كلها ليها شرح', () => {
  // نفس القايمة اللي في backend/src/judge/verdict.js — لو اتغيرت هناك
  // والواجهة ما اتغيرتش، الطالب بيشوف «الحكم مش معروف للواجهة».
  for (const status of ['accepted', 'wrong_answer', 'time_limit', 'memory_limit', 'runtime_error', 'compilation_error', 'internal_error']) {
    assert.notEqual(verdictHelp(status), verdictHelp('verdict_does_not_exist'), `مفيش شرح لـ${status}`);
  }
});

test('الصيغة الطويلة *_exceeded بتوصل لنفس الشرح', () => {
  assert.equal(verdictHelp('time_limit_exceeded'), verdictHelp('time_limit'));
  assert.equal(verdictHelp('memory_limit_exceeded'), verdictHelp('memory_limit'));
  assert.equal(verdictHelp('tle').what, verdictHelp('time_limit').what);
});

test('الباك إند مش بيبعت أسماء أحكام الواجهة ما تعرفهاش', async () => {
  const { existsSync, readFileSync } = await import('node:fs');
  const path = new URL('../../../backend/src/judge/verdict.js', import.meta.url);
  if (!existsSync(path)) return; // الاختبار بيتشغّل من غير الريبو كامل
  const src = readFileSync(path, 'utf8');
  const block = src.slice(src.indexOf('FAILURE_VERDICTS'), src.indexOf('};', src.indexOf('FAILURE_VERDICTS')));
  const fromBackend = [...block.matchAll(/^\s*(\w+):\s*'([a-z_]+)'/gm)].map((m) => m[2]);
  const known = new Set(['accepted', ...fromBackend]);
  for (const status of known) {
    assert.notEqual(verdictHelp(status), verdictHelp('verdict_does_not_exist'), `الحكم ${status} جاي من الباك إند ومفيش له شرح في الواجهة`);
  }
});
