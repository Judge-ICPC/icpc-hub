/**
 * تغطية الترجمة: أي نص بيمر على t('...') لازم يكون له مقابل إنجليزي في القاموس
 * (أو قاعدة في patterns.js للنصوص اللي بتتولّد وقت التشغيل).
 *
 * من غير الاختبار ده، نصوص جديدة بتتضاف عربي وبس، والمستخدم اللي بيحوّل
 * للإنجليزي بيلاقي جُمل عربي وسط الصفحة.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import fsx from 'node:fs';
import { EN_DICT as SHELL_DICT } from '../i18n/dict/index.js';

// القاموس بقى طبقات: طبقة الهيكل + مجموعات بتتحمّل مع صفحاتها. الاختبار ده
// بيسأل سؤال واحد: هل لكل نص ترجمة في مكان ما؟ (فين بالظبط بيتحقق في
// i18n-routes.test.mjs.)
const DICT_DIR = fileURLToPath(new URL('../i18n/dict/', import.meta.url));
const ALL_GROUPS = {};
for (const name of fsx.readdirSync(DICT_DIR)) {
  if (!name.endsWith('.js') || ['index.js', 'patterns.js', 'layers.js'].includes(name)) continue;
  const mod = await import(pathToFileURL(path.join(DICT_DIR, name)).href);
  Object.assign(ALL_GROUPS, mod.default ?? {});
}
const EN_DICT = { ...ALL_GROUPS, ...SHELL_DICT };
import PATTERNS from '../i18n/dict/patterns.js';

// fileURLToPath مش pathname: على ويندوز pathname بيبقى /C:/... ومتشفّر (non-ASCII)،
// فبيبوّظ المسار لو اسم المجلد فيه حروف غير لاتينية.
const SRC = fileURLToPath(new URL('..', import.meta.url));

function walk(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else if (/\.(jsx|js)$/.test(entry.name) && !entry.name.endsWith('.test.mjs')) out.push(full);
  }
  return out;
}

function keysInSource() {
  const keys = new Map();
  for (const file of walk(SRC)) {
    const src = fs.readFileSync(file, 'utf8');
    for (const m of src.matchAll(/\bt\(\s*'((?:[^'\\]|\\.)*)'/g)) {
      const key = m[1].replace(/\\'/g, "'");
      if (!keys.has(key)) keys.set(key, path.relative(SRC, file));
    }
  }
  return keys;
}

const covered = (key) =>
  EN_DICT[key] !== undefined || PATTERNS.some(([re]) => re.test(key));

test('كل نص t(…) له ترجمة إنجليزي أو قاعدة نمط', () => {
  const missing = [...keysInSource().entries()]
    .filter(([key]) => !covered(key))
    .map(([key, file]) => `${file}: ${key}`);

  assert.deepEqual(missing, [], `نصوص من غير ترجمة إنجليزي:\n${missing.join('\n')}`);
});

test('مفيش ترجمة فاضية أو نسخة عربي من نفس النص', () => {
  // أسماء النتائج (Accepted, Wrong Answer…) إنجليزي أصلًا، فتكرارها كنفس النص
  // مقبول؛ اللي مرفوض: قيمة فاضية، أو مفتاح عربي قيمته نفس المفتاح.
  const ARABIC = /[\u0600-\u06FF]/;
  const bad = Object.entries(EN_DICT)
    .filter(([ar, en]) => typeof en !== 'string' || !en.trim() || (en === ar && ARABIC.test(ar)))
    .map(([ar]) => ar);
  assert.deepEqual(bad, [], `مدخلات قاموس فاضية أو عربي زي ما هي: ${bad.join(' | ')}`);
});

test('مفيش نص عربي مباشر في JSX من غير t()', () => {
  // النصوص اللي بتتحوّل لازم تعدي على t(). النص العربي المكتوب مباشرة جوه JSX
  // بيفضل عربي في واجهة إنجليزي — الاختبار ده بيلقط السطور اللي كلها نص عربي
  // ومفيهاش استدعاء ترجمة (زي «التفاصيل والمراجعات» في سجل التسليمات).
  const AR = /[\u0600-\u06FF]/;
  const onlyArabic = /^[\u0600-\u06FF\s،؛:!؟.()«»\-\u2014\u060C0-9]+$/;
  const leaks = [];
  for (const file of walk(SRC)) {
    if (!file.endsWith('.jsx')) continue;
    const lines = fs.readFileSync(file, 'utf8').split('\n');
    lines.forEach((line, i) => {
      const text = line.trim();
      if (!text || text.startsWith('//') || text.startsWith('*') || text.startsWith('/*')) return;
      if (!AR.test(text)) return;
      if (/['"`]|t\(/.test(text)) return;
      if (onlyArabic.test(text)) leaks.push(`${path.relative(SRC, file)}:${i + 1}: ${text.slice(0, 60)}`);
    });
  }
  assert.deepEqual(leaks, [], `نص عربي مباشرة في JSX من غير t():\n${leaks.join('\n')}`);
});

test('رسايل السيرفر العربي كلها لها ترجمة', async () => {
  // رسايل الـbackend بتوصل للواجهة زي ما هي وبتتعرض عبر t()، فأي رسالة من
  // غير ترجمة بتطلع عربي في واجهة إنجليزي.
  const backend = fileURLToPath(new URL('../../../backend/src', import.meta.url));
  if (!fs.existsSync(backend)) return; // الواجهة لوحدها من غير الـrepo الكامل

  const walkBackend = (dir, out = []) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walkBackend(full, out);
      else if (entry.name.endsWith('.js') && !entry.name.endsWith('.test.js')) out.push(full);
    }
    return out;
  };

  const AR = /[\u0600-\u06FF]/;
  const missing = new Set();
  for (const file of walkBackend(backend)) {
    // config.js رسايل إعدادات بتطلع وقت تشغيل السيرفر، مش في صفحة.
    if (path.basename(file) === 'config.js') continue;
    const src = fs.readFileSync(file, 'utf8');
    for (const m of src.matchAll(/(?:message|error):\s*'((?:[^'\\]|\\.)*)'/g)) {
      const msg = m[1];
      if (!AR.test(msg) || msg.length < 3) continue;
      if (!covered(msg)) missing.add(`${path.relative(backend, file)}: ${msg.slice(0, 70)}`);
    }
  }
  assert.deepEqual([...missing], [], `رسايل سيرفر من غير ترجمة:\n${[...missing].join('\n')}`);
});
