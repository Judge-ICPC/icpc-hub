/**
 * حارس على مسارات الديمو في الـdocs.
 *
 * ليه؟ لأن سيناريو الديمو اتكتب زمان بمسارات كانت صح وقتها (`server/`،
 * `supabase/`، `../content/problems.json`) وبعد كده المشروع اتقسم لـ`backend/`
 * و`frontend/`، فبقى اللي يمشي على الـdocs يدوّر على ملفات مش موجودة قبل
 * الديمو بدقايق. التست ده بيمنع رجوع نفس الغلطة: أي مسار متكتوب بين علامتين
 * backtick في ملفات الديمو لازم يكون موجود فعلًا في الريبو.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../..');

export const DEMO_DOCS = ['docs/demo-script.md', 'docs/demo/DEMO-SCRIPT.md'];

// مجلدات كانت في جذر الريبو واتنقلت جوه `backend/` — أي إشارة ليها من غير
// البادئة دي بتودّي لمكان مش موجود.
export const MOVED_DIRS = ['server/', 'supabase/'];

const TRACKED_DIRS = ['backend/', 'frontend/', 'docs/', 'server/', 'supabase/'];

/** المسارات المتكتوبة بين backtick واللي بتشاور على مجلد جوه الريبو. */
export function repoPathsIn(text) {
  const out = new Set();
  for (const match of text.matchAll(/`([^`\n]+)`/g)) {
    const token = match[1].trim();
    if (!TRACKED_DIRS.some((dir) => token.startsWith(dir))) continue;
    // مسار فيه مسافة أو placeholder مش مسار حقيقي، فمش دورنا نتحقق منه.
    if (/[\s<>{}*]/.test(token)) continue;
    out.add(token);
  }
  return [...out];
}

/** المسارات اللي بتشاور على مجلد اتنقل، فبقت غلط. */
export function movedPathsIn(text) {
  return repoPathsIn(text).filter((token) => MOVED_DIRS.some((dir) => token.startsWith(dir)));
}

for (const doc of DEMO_DOCS) {
  test(`${doc}: كل مسار مكتوب فيه موجود في الريبو`, () => {
    const text = readFileSync(join(root, doc), 'utf8');
    const paths = repoPathsIn(text);
    assert.ok(paths.length > 0, `مفيش أي مسار اتقرا من ${doc} — التست مش بيتحقق من حاجة`);
    const missing = paths.filter((token) => !existsSync(join(root, token)));
    assert.deepEqual(missing, [], `${doc} بيشاور على مسارات مش موجودة`);
  });

  test(`${doc}: مفيش إشارة لمجلدات اتنقلت لـ backend/`, () => {
    const text = readFileSync(join(root, doc), 'utf8');
    assert.deepEqual(movedPathsIn(text), [], `${doc} لسه بيشاور على مسار قديم`);
  });
}

test('سيناريو الديمو الطويل بيشاور على السيناريو المختصر المعتمد', () => {
  const text = readFileSync(join(root, 'docs/demo-script.md'), 'utf8');
  assert.ok(
    text.includes('docs/demo/DEMO-SCRIPT.md'),
    'docs/demo-script.md لازم يقول إن DEMO-SCRIPT.md هو المعتمد عشان الملفين ميتعارضوش',
  );
});

test('repoPathsIn بيسيب النص العادي وياخد المسارات بس', () => {
  const text = 'شغّل `cd frontend && npm run dev` وبعدين `backend/supabase/seed/0002_demo_contest.sql` و`server/x.js`';
  assert.deepEqual(repoPathsIn(text), ['backend/supabase/seed/0002_demo_contest.sql', 'server/x.js']);
  assert.deepEqual(movedPathsIn(text), ['server/x.js']);
});
