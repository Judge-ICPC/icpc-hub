import test from 'node:test';
import assert from 'node:assert/strict';
import { hashPassword, verifyPassword, signAccessToken, verifyAccessToken, refreshSession } from '../src/lib/authService.js';
import { db } from '../src/lib/db.js';

test('كلمة المرور بتتخزن hash وبتتأكد صح وغلط', async () => {
  const stored = await hashPassword('correct-horse-123');
  assert.match(stored, /^scrypt:/);
  assert.equal(await verifyPassword('correct-horse-123', stored), true);
  assert.equal(await verifyPassword('wrong-password', stored), false);
  assert.equal(await verifyPassword('correct-horse-123', null), false);
});

test('JWT بيتوقع وبيتأكد، والتلاعب بيترفض', () => {
  const { token } = signAccessToken({ id: 'user-1', email: 'a@example.com' });
  assert.deepEqual(verifyAccessToken(token), { id: 'user-1', email: 'a@example.com' });
  // التلاعب لازم يغيّر التوقيع فعلًا: التوكن من غير jti، فالتوقيع بيتحدد
  // بالمفتاح والوقت — وقبل كده كان بيستبدل آخر حرفين بـ'xx'، ولو التوقيع
  // الحقيقي كان بينتهي بـ'xx' التوكن «المتلاعب بيه» يبقى هو نفسه والتست يفشل
  // من غير أي عيب في الكود (حصل فعلًا في CI).
  //
  // ولسه فيه فخ تاني في آخر حرف: توقيع HS256 = 32 بايت = 43 حرف base64url،
  // يعني آخر حرف فيه 4 بت معنى و2 بت حشو بيتجاهلهم فك التشفير. الحروف
  // A وB وC وD كلها نفس البتات الأربعة، فتبديل آخر حرف من A لـB (أو العكس)
  // بيرجّع نفس التوقيع بالظبط — وده كان بيخلي التست يفشل 6.5% من المرات.
  // أول حرف في التوقيع كل بتاته معنى، فبنقلبه هو.
  const parts = token.split('.');
  assert.equal(parts.length, 3);
  const sig = parts[2];
  const tamperedSig = (sig[0] === 'A' ? 'B' : 'A') + sig.slice(1);
  const tampered = `${parts[0]}.${parts[1]}.${tamperedSig}`;
  assert.notEqual(tampered, token);
  assert.equal(verifyAccessToken(tampered), null);
  assert.equal(verifyAccessToken('garbage'), null);
});

test('تجديد الجلسة بيلغي التوكن ذريًا، وطلب واحد بس في السباق بياخد جلسة جديدة', async (t) => {
  const user = { id: 'user-1', email: 'a@example.com' };
  const queries = [];
  const inserted = [];
  const tables = [];

  t.mock.method(db, 'query', async (sql, params) => {
    queries.push({ sql, params });
    return queries.length === 1
      ? { rows: [{ id: 'refresh-1', user_id: user.id }] }
      : { rows: [] };
  });
  t.mock.method(db, 'from', (table) => {
    tables.push(table);
    if (table === 'users') {
      return {
        select() { return this; },
        eq() { return this; },
        async maybeSingle() { return { data: user, error: null }; },
      };
    }
    if (table === 'refresh_tokens') {
      return {
        async insert(row) {
          inserted.push(row);
          return { error: null };
        },
      };
    }
    throw new Error(`unexpected table: ${table}`);
  });

  const [winner, loser] = await Promise.all([
    refreshSession('winner-token'),
    refreshSession('loser-token'),
  ]);

  assert.equal(queries.length, 2);
  for (const { sql } of queries) {
    const normalized = sql.replace(/\s+/g, ' ');
    assert.match(normalized, /UPDATE public\.refresh_tokens SET revoked_at = now\(\)/);
    assert.match(normalized, /WHERE token_hash = \$1 AND revoked_at IS NULL AND expires_at > now\(\)/);
    assert.match(normalized, /RETURNING id, user_id/);
  }
  assert.equal(winner.user.id, user.id);
  assert.ok(winner.session.access_token);
  assert.ok(winner.session.refresh_token);
  assert.equal(loser, null);
  assert.deepEqual(tables, ['users', 'refresh_tokens']);
  assert.equal(inserted.length, 1);
  assert.equal(inserted[0].user_id, user.id);
});
