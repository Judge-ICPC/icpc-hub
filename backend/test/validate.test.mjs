// الإعدادات بتيجي من test/env.test عبر --env-file (شوف scripts.test في package.json)

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parse,
  submissionSchema,
  reviewSchema,
  registerSchema,
  loginSchema,
  profileUpdateSchema,
  paginationSchema,
  problemFilterSchema,
  mineSubmissionsSchema,
} from '../src/lib/validate.js';

const uuid = '11111111-1111-4111-8111-111111111111';

test('التسليم الصالح بيعدي', () => {
  const body = parse(submissionSchema, {
    problem_id: uuid,
    language: 'cpp',
    code: 'int main(){return 0;}',
  });
  assert.equal(body.language, 'cpp');
});

test('حقول verdict/points من العميل بتترفض (strict — مفيش حقن نتائج)', () => {
  assert.throws(() =>
    parse(submissionSchema, {
      problem_id: uuid,
      language: 'cpp',
      code: 'int main(){return 0;}',
      verdict: 'accepted',
      points: 9999,
      user_id: '22222222-2222-4222-8222-222222222222',
    }),
  );
});

test('التسجيل والدخول (strict): أي حقل مجهول بيترفض — مفيش حقن email_confirmed_at/role', () => {
  const base = { name: 'معتز', email: 'a@b.co', password: 'longenough1' };
  assert.throws(() => parse(registerSchema, { ...base, email_confirmed_at: '2020-01-01T00:00:00.000Z' }));
  assert.throws(() => parse(registerSchema, { ...base, id: uuid }));
  assert.throws(() => parse(loginSchema, { email: 'a@b.co', password: 'x', role: 'admin' }));
  assert.throws(() => parse(loginSchema, { email: 'a@b.co', password: 'x', remember: true }));
  assert.equal(parse(loginSchema, { email: 'a@b.co', password: 'x' }).email, 'a@b.co');
});

test('لغة غير مدعومة بتترفض', () => {
  assert.throws(() => parse(submissionSchema, { problem_id: uuid, language: 'brainfuck', code: 'x' }));
});

test('كود فيه بايت صفري بيترفض', () => {
  assert.throws(() => parse(submissionSchema, { problem_id: uuid, language: 'cpp', code: 'int\0main' }));
});

test('كود أكبر من الحد بيترفض', () => {
  const big = 'a'.repeat(70000);
  assert.throws(() => parse(submissionSchema, { problem_id: uuid, language: 'cpp', code: big }));
});

test('problem_id لازم يكون UUID', () => {
  assert.throws(() => parse(submissionSchema, { problem_id: 'p1', language: 'cpp', code: 'x' }));
});

test('المراجعة: التقييم من 1 لـ 5 بس', () => {
  assert.throws(() => parse(reviewSchema, { submission_id: uuid, comment: 'تمام', rating: 0 }));
  assert.throws(() => parse(reviewSchema, { submission_id: uuid, comment: 'تمام', rating: 6 }));
  const ok = parse(reviewSchema, { submission_id: uuid, comment: 'تمام', rating: 5 });
  assert.equal(ok.rating, 5);
});

test('الباسورد الضعيف بيترفض', () => {
  assert.throws(() => parse(registerSchema, { name: 'معتز', email: 'a@b.co', password: '12345678' }));
  assert.throws(() => parse(registerSchema, { name: 'معتز', email: 'a@b.co', password: 'short' }));
  assert.throws(() => parse(registerSchema, { name: 'معتز', email: 'not-an-email', password: 'longenough1' }));
  const ok = parse(registerSchema, { name: 'معتز', email: 'a@b.co', password: 'longenough1' });
  assert.equal(ok.email, 'a@b.co');
});

test('الدور في التسجيل يقبل طالب ومدرب فقط — أي دور تاني بيتحوّل لـ student', () => {
  const base = { name: 'معتز', email: 'a@b.co', password: 'longenough1' };
  assert.equal(parse(registerSchema, base).role, 'student');
  assert.equal(parse(registerSchema, { ...base, role: 'student' }).role, 'student');
  assert.equal(parse(registerSchema, { ...base, role: 'coach' }).role, 'coach');
  for (const role of ['admin', 'root', '', null, 123]) {
    assert.equal(parse(registerSchema, { ...base, role }).role, 'student');
  }
});

test('تعديل البروفايل: يقبل الحقول المسموحة ويرفض admin والحقول الغريبة', () => {
  const ok = parse(profileUpdateSchema, {
    name: 'معتز',
    handle: 'moataz_1',
    university: 'عين شمس',
    faculty: null,
    avatar_url: null,
    role: 'coach',
  });
  assert.equal(ok.role, 'coach');
  assert.throws(() => parse(profileUpdateSchema, { role: 'admin' }));
  assert.throws(() => parse(profileUpdateSchema, { id: '123' }));
  assert.throws(() => parse(profileUpdateSchema, { email: 'x@y.z', points: 999 }));
});

test('الـ handle بصيغة محددة', () => {
  assert.throws(() => parse(registerSchema, { name: 'معتز', email: 'a@b.co', password: 'longenough1', handle: 'أحمد' }));
  const ok = parse(registerSchema, { name: 'معتز', email: 'a@b.co', password: 'longenough1', handle: 'ahmed_99' });
  assert.equal(ok.handle, 'ahmed_99');
});

test('الباجينيشن: قيم افتراضية وحد أقصى', () => {
  assert.deepEqual(parse(paginationSchema, {}), { limit: 20, offset: 0 });
  assert.equal(parse(paginationSchema, { limit: '100' }).limit, 100);
  assert.throws(() => parse(paginationSchema, { limit: '500' }));
  assert.throws(() => parse(paginationSchema, { offset: '-1' }));
});

test('فلتر المسائل: صعوبة محددة', () => {
  assert.equal(parse(problemFilterSchema, { difficulty: 'Hard' }).difficulty, 'Hard');
  assert.throws(() => parse(problemFilterSchema, { difficulty: 'Impossible' }));
});


// ---- سجل التسليمات: فلتر مسألة واحدة ----

test('سجل التسليمات بيقبل فلتر مسألة بمعرّف UUID', () => {
  const query = parse(mineSubmissionsSchema, { problem_id: uuid, limit: '50' });
  assert.equal(query.problem_id, uuid);
  assert.equal(query.limit, 50);
  assert.equal(query.offset, 0);
});

test('سجل التسليمات من غير فلتر زي ما هو', () => {
  const query = parse(mineSubmissionsSchema, {});
  assert.equal(query.problem_id, undefined);
  assert.equal(query.limit, 20);
});

test('معرّف مسألة غلط بيترفض 400 مش بيروح لقاعدة البيانات', () => {
  for (const bad of ['not-a-uuid', "1' or 1=1", '1111', '']) {
    let err = null;
    try {
      parse(mineSubmissionsSchema, { problem_id: bad });
    } catch (thrown) {
      err = thrown;
    }
    assert.ok(err, `المعرّف «${bad}» كان لازم يترفض`);
    assert.equal(err.status, 400);
    assert.equal(err.details?.[0]?.field, 'problem_id');
  }
});
