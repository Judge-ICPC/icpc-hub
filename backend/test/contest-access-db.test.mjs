/**
 * اختبارات `canAccessContest` — القرار اللي بيعتمد على الداتابيز.
 *
 * الملف التاني (`contest-access.test.mjs`) بيختبر الدالة النقية
 * `contestAccessDecision`. هنا بنختبر اللي بيقرأ الحقائق فعليًا من الجداول:
 * عضوية الفريق، مدرب الفريق، ومسابقات المدرب القديمة اللي مالهاش team_id.
 * دي الطبقة اللي لو اتكسرت، أي طالب يقدر يدخل مسابقة مش بتاعته.
 *
 * مفيش داتابيز هنا: عميل Supabase مزيّف بيرجّع ردود محددة بالترتيب.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { canAccessContest } from '../src/lib/contestAccess.js';

/**
 * عميل Supabase مزيّف: كل استعلام بياخد الرد التالي من القايمة.
 * بيدعم السلسلة المستخدمة في الكود: select().eq().in().limit().maybeSingle()
 * وكمان انتظار الاستعلام مباشرة (thenable) عشان استعلام «فرق المدرب».
 */
function fakeSupabase(responses = []) {
  const queries = [];
  let next = 0;
  const take = () => responses[next++] ?? { data: null, error: null };

  const builder = (table) => {
    const query = { table, filters: [] };
    queries.push(query);
    const chain = {
      select(columns) {
        query.columns = columns;
        return chain;
      },
      eq(column, value) {
        query.filters.push(['eq', column, value]);
        return chain;
      },
      in(column, values) {
        query.filters.push(['in', column, values]);
        return chain;
      },
      limit(value) {
        query.limit = value;
        return chain;
      },
      maybeSingle() {
        const row = take();
        return Promise.resolve({ data: row.data ?? null, error: row.error ?? null });
      },
      then(onFulfilled, onRejected) {
        const row = take();
        return Promise.resolve({ data: row.data ?? null, error: row.error ?? null }).then(onFulfilled, onRejected);
      },
    };
    return chain;
  };

  return { from: builder, queries, consumed: () => next };
}

const admin = { id: 'admin-1', role: 'admin' };
const coach = { id: 'coach-1', role: 'student' };
const student = { id: 'student-1', role: 'student' };

test('مسابقة مش موجودة = مفيش وصول، ومن غير أي استعلام', async () => {
  const db = fakeSupabase();
  assert.equal(await canAccessContest(db, student, null), false);
  assert.equal(db.queries.length, 0);
});

test('مسابقة عامة = أي حد مسجل، والأدمن كذلك', async () => {
  const contest = { id: 'c1', is_public: true, created_by: 'coach-1' };
  assert.equal(await canAccessContest(fakeSupabase(), student, contest), true);
  assert.equal(await canAccessContest(fakeSupabase(), admin, contest), true);
});

test('مسابقة خاصة واللي بيسأل مش مسجل = ممنوع', async () => {
  const contest = { id: 'c2', is_public: false, created_by: 'coach-1' };
  const db = fakeSupabase();
  assert.equal(await canAccessContest(db, null, contest), false);
  assert.equal(db.queries.length, 0, 'مفيش استعلام من غير مستخدم');
});

test('الأدمن بيدخل أي مسابقة خاصة من غير استعلامات', async () => {
  const contest = { id: 'c2', is_public: false, created_by: 'coach-1' };
  const db = fakeSupabase();
  assert.equal(await canAccessContest(db, admin, contest), true);
  assert.equal(db.queries.length, 0);
});

test('اللي أنشأ المسابقة بيدخلها من غير استعلامات', async () => {
  const contest = { id: 'c2', is_public: false, created_by: 'coach-1' };
  const db = fakeSupabase();
  assert.equal(await canAccessContest(db, coach, contest), true);
  assert.equal(db.queries.length, 0);
});

test('مسابقة فريق: المدرب بيدخل', async () => {
  const contest = { id: 'c3', is_public: false, created_by: 'someone-else', team_id: 'team-1' };
  const db = fakeSupabase([{ data: { id: 'team-1', coach_id: 'coach-1' } }]);
  assert.equal(await canAccessContest(db, coach, contest), true);
  assert.equal(db.queries.length, 1, 'استعلام واحد بس على الفريق');
});

test('مسابقة فريق: عضو الفريق بيدخل، والغريب لأ', async () => {
  const contest = { id: 'c3', is_public: false, created_by: 'someone-else', team_id: 'team-1' };

  const member = fakeSupabase([
    { data: { id: 'team-1', coach_id: 'coach-1' } },
    { data: { team_id: 'team-1' } },
  ]);
  assert.equal(await canAccessContest(member, student, contest), true);

  const outsider = fakeSupabase([
    { data: { id: 'team-1', coach_id: 'coach-1' } },
    { data: null },
  ]);
  assert.equal(await canAccessContest(outsider, student, contest), false);
});

test('مسابقة فريق مش موجودة = ممنوع', async () => {
  const contest = { id: 'c3', is_public: false, created_by: 'someone-else', team_id: 'team-x' };
  const db = fakeSupabase([{ data: null }]);
  assert.equal(await canAccessContest(db, student, contest), false);
});

test('خطأ في قراءة الفريق بيطلع للأعلى (مش بيتحوّل لـ«مسموح»)', async () => {
  const contest = { id: 'c3', is_public: false, created_by: 'someone-else', team_id: 'team-1' };
  const db = fakeSupabase([{ data: null, error: new Error('db down') }]);
  await assert.rejects(() => canAccessContest(db, student, contest), /db down/);
});

test('مسابقة خاصة قديمة (من غير team_id): عضو فريق اللي أنشأها بيدخل', async () => {
  const contest = { id: 'c4', is_public: false, created_by: 'coach-1' };
  const db = fakeSupabase([
    { data: [{ id: 'team-1' }, { id: 'team-2' }] },
    { data: { team_id: 'team-2' } },
  ]);
  assert.equal(await canAccessContest(db, student, contest), true);
  assert.equal(db.queries.length, 2);
});

test('مسابقة خاصة قديمة: مش عضو في أي فريق للمدرب = ممنوع', async () => {
  const contest = { id: 'c4', is_public: false, created_by: 'coach-1' };
  const db = fakeSupabase([{ data: [{ id: 'team-1' }] }, { data: null }]);
  assert.equal(await canAccessContest(db, student, contest), false);
});

test('مسابقة خاصة قديمة والمدرب ماعندهوش فرق = ممنوع من غير استعلام عضوية', async () => {
  const contest = { id: 'c4', is_public: false, created_by: 'coach-1' };
  const db = fakeSupabase([{ data: [] }]);
  assert.equal(await canAccessContest(db, student, contest), false);
  assert.equal(db.queries.length, 1);
});

test('مسابقة خاصة من غير created_by = ممنوع', async () => {
  const contest = { id: 'c5', is_public: false, created_by: null };
  const db = fakeSupabase();
  assert.equal(await canAccessContest(db, student, contest), false);
  assert.equal(db.queries.length, 0);
});

test('خطأ في قراءة العضوية بيطلع للأعلى', async () => {
  const contest = { id: 'c4', is_public: false, created_by: 'coach-1' };
  const db = fakeSupabase([{ data: [{ id: 'team-1' }] }, { data: null, error: new Error('membership down') }]);
  await assert.rejects(() => canAccessContest(db, student, contest), /membership down/);
});
