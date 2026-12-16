import test from 'node:test';
import assert from 'node:assert/strict';

import { register, updateProfile } from './endpoints.js';
import { getSession, saveSession, clearSession } from './session.js';

/** يستبدل fetch طول الاختبار ويرجّعه زي ما كان. */
function stubFetch(handler) {
  const original = globalThis.fetch;
  globalThis.fetch = handler;
  return () => {
    globalThis.fetch = original;
  };
}

const jsonResponse = (status, payload) => ({
  ok: status >= 200 && status < 300,
  status,
  text: async () => JSON.stringify(payload),
});

test('register: رد 202 يبعت role = coach أو student حسب الاختيار، ومن غير admin', async () => {
  let sent = null;
  const restore = stubFetch(async (url, options) => {
    sent = { url, body: JSON.parse(options.body) };
    return jsonResponse(202, {
      message: 'لو الإيميل ده مش مستخدم قبل كده، الحساب اتعمل وبقى شغال من دلوقتي. بعتنالك رسالة تأكيد — لو أكدت الإيميل هيختفي بادج «غير مؤكد» من حسابك.',
    });
  });

  try {
    const result = await register({
      email: 'student@cis.asu.edu.eg',
      password: '1234567890',
      name: 'مدرب',
      role: 'coach',
    });

    assert.equal(result.needsEmailConfirmation, true);
    assert.match(result.message, /تأكيد/);
    assert.equal('session' in result, false);
    assert.equal('user' in result, false);
    assert.equal(sent.url.endsWith('/api/auth/register'), true);
    assert.equal(sent.body.role, 'coach');
    assert.deepEqual(Object.keys(sent.body).sort(), ['email', 'name', 'password', 'role']);
  } finally {
    restore();
  }
});

test('updateProfile: يبعت PATCH /api/auth/me ويحدّث بيانات الجلسة فورًا', async () => {
  const store = new Map();
  globalThis.window = {
    localStorage: {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v)),
      removeItem: (k) => store.delete(k),
    },
    sessionStorage: {
      getItem: () => null,
      setItem: () => {},
      removeItem: () => {},
    },
  };
  saveSession({
    access_token: 'tok-1',
    refresh_token: 'ref-1',
    expires_at: Math.floor(Date.now() / 1000) + 3600,
    user: { id: 'u1', name: 'قديم', role: 'student' },
  });

  let sent = null;
  const restore = stubFetch(async (url, options) => {
    sent = { url, method: options.method, body: JSON.parse(options.body) };
    return jsonResponse(200, {
      user: { id: 'u1', name: 'جديد', role: 'coach', handle: 'moataz', avatar_url: null },
    });
  });

  try {
    const res = await updateProfile({ name: 'جديد', role: 'coach' });
    assert.equal(sent.method, 'PATCH');
    assert.equal(sent.url.endsWith('/api/auth/me'), true);
    assert.deepEqual(sent.body, { name: 'جديد', role: 'coach' });
    assert.equal(res.user.role, 'coach');
    assert.equal(getSession().user.name, 'جديد');
    assert.equal(getSession().user.role, 'coach');
  } finally {
    clearSession();
    restore();
  }
});

test('register: رسالة افتراضية واضحة لو السيرفر مابعتش رسالة', async () => {
  const restore = stubFetch(async () => jsonResponse(202, {}));

  try {
    const result = await register({ email: 'a@b.edu.eg', password: '1234567890', name: 'أ' });
    assert.equal(result.needsEmailConfirmation, true);
    assert.match(result.message, /إيميل تأكيد/);
    assert.match(result.message, /سجّل الدخول/);
  } finally {
    restore();
  }
});

test('register: لو الرد فيه جلسة بيرجعها مع البروفايل', async () => {
  const calls = [];
  const restore = stubFetch(async (url) => {
    calls.push(url);
    if (url.endsWith('/api/auth/register')) {
      return jsonResponse(201, { session: { access_token: 't1', refresh_token: 'r1' } });
    }
    if (url.endsWith('/api/auth/me')) {
      return jsonResponse(200, { user: { id: 'u1', role: 'student' } });
    }
    throw new Error(`نداء غير متوقع: ${url}`);
  });

  try {
    const result = await register({ email: 'a@b.edu.eg', password: '1234567890', name: 'أ' });
    assert.equal(result.needsEmailConfirmation, false);
    assert.equal(result.session.access_token, 't1');
    assert.equal(result.user.role, 'student');
    assert.equal(calls.length, 2);
  } finally {
    restore();
  }
});
