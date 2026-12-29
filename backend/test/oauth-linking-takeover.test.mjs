/**
 * اختبارات ربط حسابات OAuth — القرار اللي بيحدد مين بياخد الحساب.
 *
 * `resolveOAuthUser` هي نقطة القرار الوحيدة بعد ما المزوّد (Google/GitHub)
 * يرجّع إيميل موثّق. فيها أربع نتايج مختلفة، وكل واحدة صلاحية:
 *
 *   1. فيه هوية مربوطة بالفعل → ادخل على صاحبها.
 *   2. الإيميل بتاع حساب متأكد وعنده باسورد → ارفض (المستخدم لازم يثبت
 *      إنه صاحب الحساب قبل الربط). لو الشرط ده اتكسر، أي حد يعمل حساب
 *      Google بإيميل حد تاني ياخد حسابه.
 *   3. الإيميل بتاع حساب مش متأكد → ده حساب محدش أثبت إنه صاحبه، فآمن
 *      إننا نلغيه ونأكده ونربطه (مع مسح الباسورد والجلسات).
 *   4. مفيش حساب → أنشئ واحد بصلاحية student مهما قال المزوّد.
 *
 * مفيش داتابيز ولا شبكة هنا: عميل مزيّف بيرجّع الردود اللي السيناريو محتاجها.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { db } from '../src/lib/db.js';
import { resolveOAuthUser } from '../src/lib/oauth.js';

const UNIQUE_IDENTITY = { code: '23505', constraint: 'user_identities_provider_uid_key' };
const UNIQUE_EMAIL = { code: '23505', constraint: 'users_email_key' };
const UNIQUE_HANDLE = { code: '23505', constraint: 'users_handle_key' };

/**
 * عميل مزيّف بيقلّد أجزاء `db` اللي `oauth.js` بيستخدمها:
 * `query` (SQL خام)، `from` (سلسلة supabase)، و`transaction`.
 * كل كتابة بتتسجّل عشان الاختبار يتأكد إنها حصلت أو ما حصلتش.
 */
function fakeDb({ users = [], identities = [], tokenRows = 0 } = {}) {
  const state = {
    users: users.map((row) => ({ ...row })),
    identities: identities.map((row) => ({ ...row })),
    revokedUsers: [],
    deletedTokenUsers: [],
    createdUsers: [],
    deletedUsers: [],
    identityInserts: [],
    transactions: 0,
    /** لو اتحدد، أول إدخال هوية بيرمي الخطأ ده (لمحاكاة سباق). */
    identityInsertError: null,
    /** الهوية اللي «كسبت» السباق وبتتكتب وقت ما الإدخال بتاعنا يفشل. */
    identityRacer: null,
    /** أخطاء الإدخال بالترتيب لحسابات جديدة (23505 على الإيميل أو الـhandle). */
    insertErrors: [],
  };

  const byEmail = (email) =>
    state.users.find((row) => String(row.email).toLowerCase() === String(email).toLowerCase()) ?? null;
  const byId = (id) => state.users.find((row) => row.id === id) ?? null;

  const query = async (sql, params = []) => {
    const text = String(sql);

    if (/FROM public\.users WHERE lower\(email\)/i.test(text)) {
      const found = byEmail(params[0]);
      return { rows: found ? [{ ...found }] : [] };
    }

    if (/UPDATE public\.users/i.test(text) && /email_confirmed_at IS NULL/i.test(text)) {
      const target = byId(params[0]);
      if (!target || target.email_confirmed_at !== null) return { rows: [] };
      target.password_hash = null;
      target.email_confirmed_at = new Date().toISOString();
      return { rows: [{ id: target.id }] };
    }

    return { rows: [] };
  };

  const builder = (table) => {
    const op = { table, kind: 'select', filters: [], payload: null };

    const run = async () => {
      if (op.table === 'user_identities' && op.kind === 'select') {
        const provider = op.filters.find(([col]) => col === 'provider')?.[1];
        const uid = op.filters.find(([col]) => col === 'provider_user_id')?.[1];
        const found = state.identities.find(
          (row) => row.provider === provider && String(row.provider_user_id) === String(uid),
        );
        return { data: found ? { user_id: found.user_id } : null, error: null };
      }

      if (op.table === 'users' && op.kind === 'select') {
        const id = op.filters.find(([col]) => col === 'id')?.[1];
        const found = byId(id);
        return { data: found ? { id: found.id, email: found.email, role: found.role } : null, error: null };
      }

      if (op.table === 'user_identities' && op.kind === 'insert') {
        state.identityInserts.push({ ...op.payload });
        if (state.identityInsertError) {
          const error = state.identityInsertError;
          state.identityInsertError = null;
          if (state.identityRacer) state.identities.push({ ...state.identityRacer });
          return { data: null, error };
        }
        const taken = state.identities.some(
          (row) =>
            row.provider === op.payload.provider &&
            String(row.provider_user_id) === String(op.payload.provider_user_id),
        );
        if (taken) return { data: null, error: UNIQUE_IDENTITY };
        state.identities.push({ ...op.payload });
        return { data: null, error: null };
      }

      if (op.table === 'users' && op.kind === 'insert') {
        const forced = state.insertErrors.shift();
        if (forced) return { data: null, error: forced };
        const created = { id: `user-new-${state.users.length + 1}`, ...op.payload };
        state.users.push(created);
        state.createdUsers.push(created);
        return { data: { id: created.id, email: created.email, role: created.role }, error: null };
      }

      if (op.table === 'users' && op.kind === 'delete') {
        const id = op.filters.find(([col]) => col === 'id')?.[1];
        state.deletedUsers.push(id);
        state.users = state.users.filter((row) => row.id !== id);
        return { data: null, error: null };
      }

      if (op.table === 'auth_tokens' && op.kind === 'delete') {
        const userId = op.filters.find(([col]) => col === 'user_id')?.[1];
        state.deletedTokenUsers.push(userId);
        return { data: null, error: null, count: tokenRows };
      }

      if (op.table === 'refresh_tokens' && op.kind === 'update') {
        const userId = op.filters.find(([col]) => col === 'user_id')?.[1];
        state.revokedUsers.push(userId);
        return { data: null, error: null };
      }

      if (op.table === 'users' && op.kind === 'update') {
        return { data: null, error: null };
      }

      return { data: null, error: null };
    };

    const chain = {
      select() {
        return chain;
      },
      eq(column, value) {
        op.filters.push([column, value]);
        return chain;
      },
      is(column, value) {
        op.filters.push([column, value]);
        return chain;
      },
      insert(payload) {
        op.kind = 'insert';
        op.payload = payload;
        return chain;
      },
      update(payload) {
        op.kind = 'update';
        op.payload = payload;
        return chain;
      },
      delete() {
        op.kind = 'delete';
        return chain;
      },
      single() {
        return run();
      },
      maybeSingle() {
        return run();
      },
      then(onFulfilled, onRejected) {
        return run().then(onFulfilled, onRejected);
      },
    };
    return chain;
  };

  const fake = {
    state,
    query,
    from: builder,
    async transaction(callback) {
      state.transactions += 1;
      return callback({ from: builder, query });
    },
  };
  return fake;
}

/** يركّب العميل المزيّف مكان `db` الحقيقي ويرجّعه بعد الاختبار. */
function withFakeDb(fake, fn) {
  const original = { from: db.from, query: db.query, transaction: db.transaction };
  db.from = fake.from;
  db.query = fake.query;
  db.transaction = fake.transaction;
  const restore = () => {
    db.from = original.from;
    db.query = original.query;
    db.transaction = original.transaction;
  };
  return Promise.resolve()
    .then(fn)
    .finally(restore);
}

const confirmed = (overrides = {}) => ({
  id: 'user-1',
  email: 'student@example.com',
  role: 'student',
  email_confirmed_at: '2026-12-01T10:00:00.000Z',
  password_hash: '$2b$12$realhash',
  ...overrides,
});

const unconfirmed = (overrides = {}) => confirmed({ email_confirmed_at: null, ...overrides });

const profile = (overrides = {}) => ({
  provider: 'google',
  providerUserId: 'google-uid-1',
  email: 'student@example.com',
  name: 'Student Name',
  handleHint: 'student',
  avatarUrl: 'https://example.com/a.png',
  ...overrides,
});

test('هوية OAuth مربوطة بالفعل بترجّع صاحبها من غير ما تلمس الباسورد', async () => {
  const fake = fakeDb({
    users: [confirmed({ id: 'user-7', email: 'bound@example.com' })],
    identities: [{ user_id: 'user-7', provider: 'google', provider_user_id: 'google-uid-1' }],
  });

  await withFakeDb(fake, async () => {
    const user = await resolveOAuthUser(profile({ email: 'bound@example.com' }));
    assert.equal(user.id, 'user-7');
    assert.equal(user.role, 'student');
  });

  assert.equal(fake.state.identityInserts.length, 0);
  assert.equal(fake.state.revokedUsers.length, 0);
  assert.equal(fake.state.users[0].password_hash, '$2b$12$realhash');
});

test('حساب متأكد وعنده باسورد: الربط بيترفض ومفيش هوية بتتكتب', async () => {
  const fake = fakeDb({ users: [confirmed()] });

  await withFakeDb(fake, async () => {
    await assert.rejects(
      () => resolveOAuthUser(profile()),
      (error) => error.code === 'oauth_account_link_required',
    );
  });

  assert.equal(fake.state.identityInserts.length, 0);
  assert.equal(fake.state.users.length, 1);
  assert.equal(fake.state.users[0].password_hash, '$2b$12$realhash');
  assert.equal(fake.state.users[0].email_confirmed_at, '2026-12-01T10:00:00.000Z');
});

test('حساب أدمن متأكد: محاولة الدخول بإيميله عبر OAuth بترفض وما بتنزّلش صلاحيته', async () => {
  const fake = fakeDb({
    users: [confirmed({ id: 'admin-1', email: 'admin@example.com', role: 'admin' })],
  });

  await withFakeDb(fake, async () => {
    await assert.rejects(
      () => resolveOAuthUser(profile({ email: 'ADMIN@example.com' })),
      (error) => error.code === 'oauth_account_link_required',
    );
  });

  assert.equal(fake.state.users[0].role, 'admin');
  assert.equal(fake.state.identityInserts.length, 0);
  assert.equal(fake.state.users[0].password_hash, '$2b$12$realhash');
});

test('حساب مش متأكد: بيتأكد والباسورد بيتمسح والجلسات بتتقفل قبل الربط', async () => {
  const fake = fakeDb({ users: [unconfirmed({ id: 'user-3' })], tokenRows: 2 });

  await withFakeDb(fake, async () => {
    const user = await resolveOAuthUser(profile({ provider: 'github', providerUserId: 'gh-9' }));
    assert.equal(user.id, 'user-3');
  });

  const [row] = fake.state.users;
  assert.equal(row.password_hash, null);
  assert.ok(row.email_confirmed_at, 'الحساب لازم يبقى متأكد بعد الربط');
  assert.deepEqual(fake.state.revokedUsers, ['user-3']);
  assert.deepEqual(fake.state.deletedTokenUsers, ['user-3']);
  assert.equal(fake.state.identityInserts.length, 1);
  assert.equal(fake.state.identityInserts[0].provider, 'github');
  assert.equal(fake.state.identityInserts[0].provider_user_id, 'gh-9');
});

test('حساب متأكد من غير باسورد (اتعمل بـOAuth): الربط بيكمل من غير رفض', async () => {
  const fake = fakeDb({
    users: [confirmed({ id: 'user-4', email: 'oauth-only@example.com', password_hash: null })],
  });

  await withFakeDb(fake, async () => {
    const user = await resolveOAuthUser(profile({ email: 'oauth-only@example.com' }));
    assert.equal(user.id, 'user-4');
  });

  assert.equal(fake.state.identityInserts.length, 1);
  assert.equal(fake.state.identityInserts[0].user_id, 'user-4');
});

test('الإيميل بيتقارن بعد trim وتوحيد الحالة، فالرفض بيمسك الحساب المتأكد', async () => {
  const fake = fakeDb({ users: [confirmed({ id: 'user-5', email: 'Mixed.Case@Example.com' })] });

  await withFakeDb(fake, async () => {
    await assert.rejects(
      () => resolveOAuthUser(profile({ email: '   MIXED.CASE@example.COM  ' })),
      (error) => error.code === 'oauth_account_link_required',
    );
  });

  assert.equal(fake.state.users.length, 1, 'مايتعملش حساب تاني بنفس الإيميل');
  assert.equal(fake.state.identityInserts.length, 0);
});

test('إيميل جديد: الحساب بيتعمل student مهما ادّعى المزوّد، والهاندل بيتنضف', async () => {
  const fake = fakeDb();

  await withFakeDb(fake, async () => {
    const user = await resolveOAuthUser(
      profile({
        email: '  New.Person@Example.com ',
        name: 'New Person',
        handleHint: '  New--Person!!  ',
        role: 'admin',
        avatarUrl: 'http://insecure.example.com/a.png',
      }),
    );
    assert.equal(user.role, 'student');
    assert.equal(user.email, 'new.person@example.com');
  });

  const [created] = fake.state.createdUsers;
  assert.equal(created.role, 'student');
  assert.equal(created.email, 'new.person@example.com');
  assert.equal(created.password_hash, null);
  assert.ok(created.email_confirmed_at, 'حساب OAuth بيتعمل متأكد');
  assert.equal(created.handle, 'new_person');
  assert.equal(created.avatar_url, null, 'أفاتار على http مش بيتخزن');
  assert.equal(fake.state.identityInserts.length, 1);
});

test('تصادم الإيميل وقت الإنشاء بيرجع للحساب الموجود بدل ما يعمل تكرار', async () => {
  const fake = fakeDb({
    users: [confirmed({ id: 'user-8', email: 'race@example.com' })],
  });
  fake.state.insertErrors.push(UNIQUE_EMAIL);
  // الحساب الموجود متأكد وعنده باسورد، فالقرار الصح هو الرفض مش الدخول.
  const original = fake.query;
  fake.query = async (sql, params) => {
    // أول قراءة للإيميل بترجّع فاضي لمحاكاة سباق حصل بعد القراءة الأولى.
    if (/FROM public\.users WHERE lower\(email\)/i.test(String(sql))) {
      const rows = fake.state.users.some(
        (row) => String(row.email).toLowerCase() === String(params[0]).toLowerCase(),
      )
        ? [{ ...fake.state.users[0] }]
        : [];
      return { rows: fake.state.seenEmailRead ? rows : [] };
    }
    return original(sql, params);
  };

  await withFakeDb(fake, async () => {
    fake.state.seenEmailRead = true;
    await assert.rejects(
      () => resolveOAuthUser(profile({ email: 'race@example.com' })),
      (error) => error.code === 'oauth_account_link_required',
    );
  });

  assert.equal(fake.state.users.length, 1);
  assert.equal(fake.state.identityInserts.length, 0);
});

test('تصادم الهاندل بيتعاد بـsuffix بدل ما التسجيل يفشل', async () => {
  const fake = fakeDb();
  fake.state.insertErrors.push(UNIQUE_HANDLE);

  await withFakeDb(fake, async () => {
    const user = await resolveOAuthUser(profile({ email: 'fresh@example.com', handleHint: 'same' }));
    assert.equal(user.role, 'student');
  });

  const [created] = fake.state.createdUsers;
  assert.match(created.handle, /^same_[a-z0-9]{4}$/);
  assert.equal(fake.state.identityInserts.length, 1);
});

test('لو الهاندل اتاخد خمس مرات، الخطأ بيطلع صريح بدل حساب باسم غلط', async () => {
  const fake = fakeDb();
  for (let i = 0; i < 5; i += 1) fake.state.insertErrors.push(UNIQUE_HANDLE);

  await withFakeDb(fake, async () => {
    await assert.rejects(
      () => resolveOAuthUser(profile({ email: 'taken@example.com', handleHint: 'taken' })),
      /could not allocate unique handle/,
    );
  });

  assert.equal(fake.state.createdUsers.length, 0);
  assert.equal(fake.state.identityInserts.length, 0);
});

test('سباق على الهوية: الحساب الجديد بيتشال والمستخدم بيرجع لصاحب الهوية', async () => {
  const fake = fakeDb({
    users: [confirmed({ id: 'user-9', email: 'owner@example.com', password_hash: null })],
  });
  // الهوية بتتاخد بين القراءة الأولى والكتابة.
  fake.state.identityInsertError = UNIQUE_IDENTITY;
  fake.state.identityRacer = { user_id: 'user-9', provider: 'google', provider_user_id: 'google-uid-1' };

  await withFakeDb(fake, async () => {
    const user = await resolveOAuthUser(profile({ email: 'brand-new@example.com' }));
    assert.equal(user.id, 'user-9');
  });

  assert.equal(fake.state.deletedUsers.length, 1, 'الحساب المؤقت لازم يتشال');
  assert.equal(fake.state.users.length, 1);
});

test('سباق على الهوية مع حساب مش متأكد بيرجع صاحب الهوية مش الحساب التاني', async () => {
  const fake = fakeDb({
    users: [unconfirmed({ id: 'user-10', email: 'pending@example.com' })],
    identities: [{ user_id: 'user-11', provider: 'google', provider_user_id: 'google-uid-1' }],
  });
  fake.state.users.push(confirmed({ id: 'user-11', email: 'other@example.com' }));
  fake.state.identityInsertError = UNIQUE_IDENTITY;

  await withFakeDb(fake, async () => {
    const user = await resolveOAuthUser(profile({ email: 'pending@example.com' }));
    assert.equal(user.id, 'user-11');
  });

  const pending = fake.state.users.find((row) => row.id === 'user-10');
  assert.equal(pending.password_hash, '$2b$12$realhash', 'باسورد الحساب التاني مايتمسحش');
});
