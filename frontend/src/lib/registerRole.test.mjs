import test from 'node:test';
import assert from 'node:assert/strict';

import { register } from './endpoints.js';

/**
 * عقد التسجيل الجديد: الدور مسموح student أو coach بس من الواجهة، وأي
 * محاولة لتمرير admin بتتحوّل لـ student (محدش يرقّي نفسه لأدمن).
 */
const json = (status, body) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

function stubFetch(handler) {
  const calls = [];
  const original = globalThis.fetch;
  globalThis.fetch = async (url, opts = {}) => {
    const call = {
      url: String(url),
      method: opts.method || 'GET',
      body: opts.body ? JSON.parse(opts.body) : undefined,
    };
    calls.push(call);
    return handler(call, calls.length);
  };
  return { calls, restore: () => { globalThis.fetch = original; } };
}

const accepted = () => json(202, { message: 'اتعمل حسابك وهيوصلك إيميل تأكيد' });

test('التسجيل كمدرب يبعت role: coach مباشرة، وadmin يتحوّل لـ student', async () => {
  const stub = stubFetch(accepted);
  try {
    const coachRes = await register({
      email: 'coach@uni.edu.eg',
      password: 'a-long-password',
      name: 'مدرب',
      role: 'coach',
      remember: false,
    });
    assert.equal(stub.calls.length, 1);
    assert.match(stub.calls[0].url, /\/api\/auth\/register$/);
    assert.equal(stub.calls[0].body.role, 'coach');
    assert.equal(coachRes.needsEmailConfirmation, true);

    await register({
      email: 'fake@uni.edu.eg',
      password: 'a-long-password',
      name: 'مزيف',
      role: 'admin',
      remember: false,
    });
    assert.equal(stub.calls[1].body.role, 'student');
  } finally {
    stub.restore();
  }
});

test('تسجيل طالب افتراضيًا بيبعت role: student', async () => {
  const stub = stubFetch(accepted);
  try {
    await register({ email: 'student@uni.edu.eg', password: 'a-long-password', name: 'طالب' });
    assert.equal(stub.calls.length, 1);
    assert.equal(stub.calls[0].body.role, 'student');
  } finally {
    stub.restore();
  }
});

test('خطأ السيرفر بيعدي زي ما هو من غير إعادة محاولة', async () => {
  const stub = stubFetch(() => json(500, { error: { message: 'السيرفر وقع' } }));
  try {
    await assert.rejects(() =>
      register({ email: 'x@uni.edu.eg', password: 'a-long-password', name: 'x' }),
    );
    assert.equal(stub.calls.length, 1);
  } finally {
    stub.restore();
  }
});
