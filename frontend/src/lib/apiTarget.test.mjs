import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { apiTarget } from './api.js';

test('العنوان المهيّأ بيطلع منه الـ host بس', () => {
  const t = apiTarget({ VITE_API_URL: 'https://icpc-api.example.com/v1/' });
  assert.equal(t.configured, true);
  assert.equal(t.base, 'https://icpc-api.example.com/v1');
  assert.equal(t.host, 'icpc-api.example.com');
});

test('من غير متغير بيئة مفيش host خالص والـ base بيرجع للمحلي', () => {
  for (const env of [{}, { VITE_API_URL: '' }, { VITE_API_URL: '   ' }, { VITE_API_URL: undefined }, { VITE_API_URL: null }]) {
    const t = apiTarget(env);
    assert.equal(t.configured, false);
    assert.equal(t.host, '', 'مفيش host لما المتغير مش موجود');
    assert.equal(t.base, 'http://localhost:8787');
  }
});

test('لو المتغير مش URL كامل بنعرضه زي ما هو بدل ما نكسر الصفحة', () => {
  const t = apiTarget({ VITE_API_URL: '/api/' });
  assert.equal(t.configured, true);
  assert.equal(t.base, '/api');
  assert.equal(t.host, '/api');
});

test('صفحة الدخول مبتسربش عنوان الـ API الداخلي أو localhost للمستخدم', () => {
  const login = readFileSync(new URL('../pages/Login.jsx', import.meta.url), 'utf8');
  assert.doesNotMatch(login, /API_BASE|API_HOST|localhost/);
});
