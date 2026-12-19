/**
 * حارس ثابت: أي دالة من `src/lib` بتتنده من ملف تاني لازم تكون مستوردة.
 *
 * العيب اللي الاختبار بيمنعه: `routes/auth.js` كان بينده `profileRoleDecision()`
 * من غير ما يستوردها. الـCI فضل أخضر لأن التستات بتغطي الدالة النقية نفسها،
 * والمشكلة بتظهر وقت التشغيل بس: `ReferenceError` → 500 «حصل خطأ في السيرفر»
 * لأي طلب فيه `role` على `PATCH /api/auth/me`. على الإنتاج ده حصل فعلًا.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const SRC = join(dirname(fileURLToPath(import.meta.url)), '..', 'src');
const LIB = join(SRC, 'lib');

const read = (p) => readFileSync(p, 'utf8');
const LIB_FILES = readdirSync(LIB).filter((f) => f.endsWith('.js'));

/** أسماء الدوال/الثوابت المصدَّرة من src/lib. */
function libExports() {
  const names = new Set();
  for (const file of LIB_FILES) {
    const text = read(join(LIB, file));
    for (const m of text.matchAll(/export\s+(?:async\s+)?function\s+([A-Za-z_$][\w$]*)/g)) names.add(m[1]);
    for (const m of text.matchAll(/export\s+const\s+([A-Za-z_$][\w$]*)/g)) names.add(m[1]);
  }
  return names;
}

/** أسماء مستوردة أو معرّفة محليًا في الملف. */
function localNames(text) {
  const names = new Set();
  for (const m of text.matchAll(/import\s*\{([^}]+)\}\s*from/g)) {
    for (const part of m[1].split(',')) {
      const name = part.trim().split(/\s+as\s+/).pop().trim();
      if (name) names.add(name);
    }
  }
  for (const m of text.matchAll(/(?:function|const|let|var)\s+([A-Za-z_$][\w$]*)/g)) names.add(m[1]);
  return names;
}

test('مفيش نداء على دالة من lib من غير استيراد', () => {
  const exported = libExports();
  assert.ok(exported.size > 30, `قريت ${exported.size} اسم من lib — قليل، يمكن المسار غلط`);

  const files = [
    ...readdirSync(join(SRC, 'routes')).filter((f) => f.endsWith('.js')).map((f) => join('routes', f)),
    ...readdirSync(SRC).filter((f) => f.endsWith('.js')),
  ];

  const offenders = [];
  for (const rel of files) {
    const raw = read(join(SRC, rel));
    // بنشيل التعليقات وسطور الاستيراد: ذكر الاسم في تعليق أو في مسار import
    // مش نداء.
    const text = raw
      .replace(/\/\*[\s\S]*?\*\//g, ' ')
      .replace(/(^|\s)\/\/.*$/gm, ' ')
      .split('\n')
      .filter((line) => !/^\s*import\b/.test(line))
      .join('\n');
    const known = localNames(raw);
    for (const name of exported) {
      if (known.has(name)) continue;
      // نداء أو استخدام لعضو: name( أو name.
      if (!new RegExp(`\\b${name}\\s*[(.]`).test(text)) continue;
      offenders.push(`${rel} → ${name}`);
    }
  }
  assert.deepEqual(offenders, [], `دوال مستخدمة من غير استيراد:\n${offenders.join('\n')}`);
});
