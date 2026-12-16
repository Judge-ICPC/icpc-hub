import test from 'node:test';
import assert from 'node:assert/strict';

/**
 * الجلسة لازم تفضل بعد الدخول في ٣ حالات تخزين مختلفة، وأهمها الحالة اللي
 * كان فيها المستخدم بيدخل ويرجع لصفحة الدخول تاني: متصفح بيمنع التخزين.
 */

function fakeStore() {
  const map = new Map();
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => {
      map.set(key, String(value));
    },
    removeItem: (key) => {
      map.delete(key);
    },
    dump: () => Object.fromEntries(map),
  };
}

function blockedStore() {
  const boom = () => {
    throw new DOMException('blocked', 'SecurityError');
  };
  return { getItem: boom, setItem: boom, removeItem: boom };
}

function useWindow(local, session) {
  globalThis.window = { localStorage: local, sessionStorage: session };
}

const {
  getSession,
  saveSession,
  updateSessionUser,
  isRememberedSession,
  clearSession,
  getAccessToken,
  currentUser,
} = await import('./session.js');
const { request, ApiUnavailable } = await import('./api.js');

const sample = {
  access_token: 'tok-1',
  refresh_token: 'ref-1',
  expires_at: 1796824009,
  user: { id: 'u-1', name: 'Test', role: 'student' },
};

test('التخزين الدائم شغال: الجلسة بتتحفظ في localStorage (تاب جديد بيلاقيها)', () => {
  const local = fakeStore();
  const session = fakeStore();
  useWindow(local, session);

  saveSession(sample);

  assert.deepEqual(getSession(), sample);
  assert.equal(local.dump()['icpc.session'], JSON.stringify(sample), 'الجلسة لازم تتكتب في localStorage');
  assert.equal(getAccessToken(), 'tok-1');
  assert.equal(currentUser().id, 'u-1');
});

test('لو localStorage مقفول: بنكمل على sessionStorage', () => {
  const session = fakeStore();
  useWindow(blockedStore(), session);

  saveSession(sample);

  assert.deepEqual(getSession(), sample);
  assert.equal(session.dump()['icpc.session'], JSON.stringify(sample));
});

test('لو التخزين كله مقفول: الجلسة بتفضل في الذاكرة ومش بترجع لصفحة الدخول', () => {
  useWindow(blockedStore(), blockedStore());

  saveSession(sample);

  assert.deepEqual(getSession(), sample, 'الجلسة لازم تفضل متاحة في التاب الحالي');
  assert.equal(getAccessToken(), 'tok-1');
});

test('الجلسة اللي في التخزين بتتقرا حتى لو الذاكرة فاضية (تاب جديد)', () => {
  const local = fakeStore();
  useWindow(local, fakeStore());
  clearSession(); // الذاكرة فاضية، والتخزين فاضي
  local.setItem('icpc.session', JSON.stringify(sample));

  assert.deepEqual(getSession(), sample);
});

test('قيمة بايظة في التخزين مبتكسرش الصفحة', () => {
  const local = fakeStore();
  useWindow(local, fakeStore());
  clearSession();
  local.setItem('icpc.session', '{not json');

  assert.equal(getSession(), null);
  assert.equal(local.getItem('icpc.session'), null, 'القيمة البايظة لازم تتشال');
});

test('"افتكرني" متشال: الجلسة في sessionStorage بس ومش في localStorage', () => {
  const local = fakeStore();
  const session = fakeStore();
  useWindow(local, session);

  saveSession(sample, { remember: false });

  assert.deepEqual(getSession(), sample, 'الجلسة شغالة في التاب الحالي');
  assert.equal(local.dump()['icpc.session'], undefined, 'مفيش نسخة دائمة في localStorage');
  assert.equal(session.dump()['icpc.session'], JSON.stringify(sample), 'الجلسة في sessionStorage بس');
});

test('تسجيل الخروج بيمسح الجلسة من كل الأماكن', () => {
  const local = fakeStore();
  const session = fakeStore();
  useWindow(local, session);

  saveSession(sample);
  clearSession();

  assert.equal(getSession(), null);
  assert.equal(local.dump()['icpc.session'], undefined);
  assert.equal(session.dump()['icpc.session'], undefined);
});

test('updateSessionUser بيحدّث بيانات المستخدم ويحافظ على اختيار افتكرني والتوكنات', () => {
  const local = fakeStore();
  const session = fakeStore();
  useWindow(local, session);

  saveSession(sample, { remember: false });
  assert.equal(isRememberedSession(), false);

  updateSessionUser({ name: 'Renamed', role: 'coach', avatar_url: 'data:image/png;base64,AAA' });
  assert.equal(currentUser().name, 'Renamed');
  assert.equal(currentUser().role, 'coach');
  assert.equal(local.dump()['icpc.session'], undefined, 'ما يرجعش يكتب في localStorage');
  assert.equal(getSession().refresh_token, 'ref-1');
});

test('تجديد الجلسة مش بيمسح الجلسة لو السيرفر 503 أو الشبكة وقعت، بس بيمسحها في 401 الحقيقي', async () => {
  const local = fakeStore();
  const session = fakeStore();
  useWindow(local, session);
  saveSession({
    ...sample,
    expires_at: Math.floor(Date.now() / 1000) + 3600,
  });

  const origFetch = globalThis.fetch;
  try {
    // 1) الطلب يرجع 401 وبعدها /refresh يرجع 503 مؤقت -> الجلسة تفضل محفوظة
    globalThis.fetch = async (url) => {
      if (String(url).endsWith('/api/auth/refresh')) {
        return new Response(JSON.stringify({ error: { message: 'busy' } }), { status: 503 });
      }
      return new Response(JSON.stringify({ error: { message: 'expired' } }), { status: 401 });
    };

    await assert.rejects(() => request('/api/auth/me'), (err) => err instanceof ApiUnavailable);
    assert.ok(getSession()?.refresh_token === 'ref-1', 'الجلسة ما تتمسحش بسبب 503 مؤقت');

    // 2) لما /refresh يرجع 401 حقيقي -> الجلسة تتمسح
    globalThis.fetch = async () =>
      new Response(JSON.stringify({ error: { message: 'revoked' } }), { status: 401 });

    await assert.rejects(() => request('/api/auth/me'));
    assert.equal(getSession(), null, 'الجلسة تتمسح لما /refresh يترفض بـ 401');
  } finally {
    globalThis.fetch = origFetch;
    clearSession();
  }
});
