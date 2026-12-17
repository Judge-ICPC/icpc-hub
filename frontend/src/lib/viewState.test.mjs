import test from 'node:test';
import assert from 'node:assert/strict';
import { viewState } from './viewState.js';

test('من غير مسابقة مختارة: رسالة «اختار مسابقة»', () => {
  assert.equal(viewState({}), 'no_input');
  assert.equal(viewState({ hasInput: false, loading: true }), 'no_input');
});

test('مسابقة مختارة والطلب فشل: خطأ ظاهر مش صفحة فاضية', () => {
  assert.equal(viewState({ hasInput: true, error: 'فشل' }), 'error');
  // حتى لو فيه تقرير قديم، الخطأ بيظهر (مع التقرير القديم)
  assert.equal(viewState({ hasInput: true, hasData: true, error: 'فشل' }), 'error');
});

test('أول تحميل: حالة تحميل', () => {
  assert.equal(viewState({ hasInput: true, loading: true }), 'loading');
});

test('تقرير موجود: نعرضه', () => {
  assert.equal(viewState({ hasInput: true, hasData: true }), 'data');
  assert.equal(viewState({ hasInput: true, hasData: true, loading: true }), 'data');
});

test('مسابقة مختارة وخلص التحميل من غير تقرير ومن غير خطأ: «مفيش تقرير»', () => {
  assert.equal(viewState({ hasInput: true }), 'empty');
});
