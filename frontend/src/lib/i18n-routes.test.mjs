/**
 * طبقات القاموس: مفيش نص عربي يتسرّب لواجهة إنجليزي.
 *
 * الفكرة: كل ملف بيستخدم نصوص من مجموعات معيّنة في القاموس. الملفات اللي
 * بتتحمّل مع الهيكل (App.jsx وكل استيراد ثابت منه) لازم مجموعاتها تكون في
 * SHELL_GROUPS — يعني موجودة من أول رسم. وكل صفحة لازم مجموعاتها تكون موجودة
 * قبل ما ترسم: SHELL_GROUPS + ROUTE_GROUPS[الصفحة].
 *
 * الاختبار بيعيد حساب الجدول ده من الكود نفسه، فأي نص جديد في صفحة (أو في
 * كومبوننت مشترك) بيستخدم مجموعة مش مسجّلة بيفشل هنا قبل ما المستخدم يشوف
 * نص عربي وسط واجهة إنجليزي.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { GROUP_LOADERS, ROUTE_GROUPS, SHELL_GROUPS, groupsMissing } from '../i18n/dict/layers.js';

const SRC = fileURLToPath(new URL('..', import.meta.url));
const DICT_DIR = path.join(SRC, 'i18n/dict');

const groupFiles = fs
  .readdirSync(DICT_DIR)
  .filter((n) => n.endsWith('.js') && !['index.js', 'patterns.js', 'layers.js'].includes(n));

const keyToGroup = new Map();
for (const file of groupFiles) {
  const mod = await import(pathToFileURL(path.join(DICT_DIR, file)).href);
  for (const key of Object.keys(mod.default ?? {})) {
    if (!keyToGroup.has(key)) keyToGroup.set(key, file.replace(/\.js$/, ''));
  }
}

const walk = (dir, out = []) => {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else if (/\.(jsx|js)$/.test(entry.name) && !entry.name.endsWith('.test.mjs')) out.push(full);
  }
  return out;
};

const sources = walk(SRC).filter((f) => !f.startsWith(DICT_DIR) && !f.startsWith(path.join(SRC, 'i18n')));

/** نصوص t('…') في ملف واحد (نفس تعبير اختبار التغطية). */
const keysOf = (file) => {
  const src = fs.readFileSync(file, 'utf8');
  const out = new Set();
  for (const m of src.matchAll(/\bt\(\s*'((?:[^'\\]|\\.)*)'/g)) out.add(m[1].replace(/\\'/g, "'"));
  return out;
};

/** الاستيرادات الثابتة بس: import() الديناميكي حدّ كسول (lazy boundary). */
const staticImports = (file) => {
  const src = fs.readFileSync(file, 'utf8');
  const out = [];
  for (const m of src.matchAll(/(?:^|\n)\s*import\s+(?:[^'"]*?from\s*)?['"](\.[^'"]+)['"]/g)) {
    const base = path.resolve(path.dirname(file), m[1]);
    for (const cand of [base, `${base}.js`, `${base}.jsx`, `${base}.mjs`, path.join(base, 'index.js'), path.join(base, 'index.jsx')]) {
      if (fs.existsSync(cand) && fs.statSync(cand).isFile()) {
        out.push(cand);
        break;
      }
    }
  }
  return out;
};

const closure = (roots) => {
  const seen = new Set();
  const stack = [...roots];
  while (stack.length) {
    const file = stack.pop();
    if (seen.has(file)) continue;
    seen.add(file);
    for (const next of staticImports(file)) stack.push(next);
  }
  return seen;
};

const groupsOf = (files) => {
  const out = new Set();
  for (const file of files) {
    for (const key of keysOf(file)) {
      const group = keyToGroup.get(key);
      if (group) out.add(group);
    }
  }
  return out;
};

const shellFiles = closure([path.join(SRC, 'main.jsx'), path.join(SRC, 'App.jsx')]);
const shellNeeded = [...groupsOf(shellFiles)].sort();

test('طبقة الهيكل فيها كل المجموعات اللي بيستخدمها الهيكل', () => {
  const missing = shellNeeded.filter((g) => !SHELL_GROUPS.includes(g));
  assert.deepEqual(
    missing,
    [],
    `مجموعات بيستخدمها الهيكل ومش في SHELL_GROUPS (هتظهر عربي في إنجليزي): ${missing.join(', ')}`,
  );
});

// مجموعات بتتحمّل مع الهيكل ومش بيلقطها فحص t('…') في ملفات الهيكل:
// - apiErrors: رسايل السيرفر بتوصل لأي صفحة (مش نص مكتوب في ملف).
const SHELL_EXTRA_OK = ['apiErrors'];

test('مفيش مجموعة في طبقة الهيكل زيادة عن اللزوم', () => {
  const extra = SHELL_GROUPS.filter((g) => !shellNeeded.includes(g) && !SHELL_EXTRA_OK.includes(g));
  assert.deepEqual(extra, [], `مجموعات في SHELL_GROUPS ومش محتاجة: ${extra.join(', ')}`);
});

test('كل صفحة مجموعاتها في layers.js مطابقة للي بتستخدمه فعلًا', () => {
  const pages = sources.filter((f) => path.relative(SRC, f).startsWith('pages' + path.sep));
  const problems = [];
  for (const page of pages) {
    const name = path.basename(page, '.jsx');
    const needed = [...groupsOf(closure([page]))].filter((g) => !SHELL_GROUPS.includes(g)).sort();
    const declared = [...(ROUTE_GROUPS[name] ?? [])].sort();
    if (needed.join(',') !== declared.join(',')) {
      problems.push(`${name}: محتاج [${needed.join(', ')}] — مسجّل [${declared.join(', ')}]`);
    }
  }
  assert.deepEqual(problems, [], `صفحات قاموسها مش مطابق:\n${problems.join('\n')}`);
});

test('كل مجموعة مؤجّلة ليها محمّل، وكل محمّل لمجموعة موجودة', () => {
  const deferred = new Set(Object.values(ROUTE_GROUPS).flat());
  const missingLoader = [...deferred].filter((g) => typeof GROUP_LOADERS[g] !== 'function');
  assert.deepEqual(missingLoader, [], `مجموعات من غير محمّل: ${missingLoader.join(', ')}`);
  const unknown = Object.keys(GROUP_LOADERS).filter((g) => !groupFiles.includes(`${g}.js`));
  assert.deepEqual(unknown, [], `محمّلات لمجموعات مش موجودة: ${unknown.join(', ')}`);
});

test('groupsMissing: مجموعات الصفحات اللي اتفتحت بالعربي بتتحمّل وقت التحويل للإنجليزي', () => {
  // المستخدم لفّ صفحات بالعربي: مفيش حاجة اتحمّلت، والمطلوب كله لسه ناقص.
  assert.deepEqual(groupsMissing({ wanted: ['submissions', 'reviews'], loaded: [] }), ['submissions', 'reviews']);
  // جزء اتحمّل قبل كده (زيارة إنجليزي قديمة): الباقي بس.
  assert.deepEqual(groupsMissing({ wanted: ['submissions', 'reviews'], loaded: ['reviews'] }), ['submissions']);
  // مفيش حاجة ناقصة → مفيش تحميل.
  assert.deepEqual(groupsMissing({ wanted: ['reviews'], loaded: ['reviews'] }), []);
  // مكرر أو مجموعة مش معروفة مابيتكررش ومابيتحاولش.
  assert.deepEqual(groupsMissing({ wanted: ['reviews', 'reviews', 'nope'], loaded: [] }), ['reviews']);
  assert.deepEqual(groupsMissing({}), []);
});

test('تسميات التنقّل كلها موجودة في طبقة الهيكل (السايدبار بيظهر في كل صفحة)', async () => {
  const { NAV_LINKS, ADMIN_LINKS } = await import('./nav.js');
  const shellDict = (await import('../i18n/dict/index.js')).EN_DICT;
  // التسميات دي بتتحوّل وقت الرسم (t(link.label))، فمش بيلقطها فحص t('…')
  // في الملفات — لازم تتأكد من القاموس نفسه.
  const labels = [...NAV_LINKS, ...(ADMIN_LINKS ?? [])].flatMap((l) => [l.label, l.group]).filter(Boolean);
  const missing = [...new Set(labels)].filter((key) => shellDict[key] === undefined);
  assert.deepEqual(missing, [], `تسميات تنقّل من غير ترجمة في طبقة الهيكل: ${missing.join('، ')}`);
});

test('نصوص المقدمة (خطوات 01/02/03) موجودة في طبقة الهيكل', async () => {
  const src = fs.readFileSync(path.join(SRC, 'components/IntroSequence.jsx'), 'utf8');
  const shellDict = (await import('../i18n/dict/index.js')).EN_DICT;
  // الخطوات بيانات في الكود (key: '…') وبتتحوّل وقت الرسم، فمش بيلقطها فحص t('…').
  const keys = [...src.matchAll(/\{\s*index:\s*'[^']*',\s*key:\s*'([^']+)'\s*\}/g)].map((m) => m[1]);
  assert.ok(keys.length >= 3, 'خطوات المقدمة اتقرت');
  const missing = keys.filter((key) => shellDict[key] === undefined);
  assert.deepEqual(missing, [], `خطوات مقدمة من غير ترجمة في طبقة الهيكل: ${missing.join('، ')}`);
});

test('نصوص «آخر تحديث» موجودة في طبقة الهيكل لأن أكتر من صفحة بتستخدمها', () => {
  // مفاتيح بتتولّد وقت التشغيل من دالة (freshnessLabel) مش من t('…') حرفي،
  // فالفحص الاستاتيكي فوق مش شايفها: لازم تتأكد إنها في الطبقة اللي كل صفحة
  // بتحمّلها، وإلا تظهر عربي في واجهة إنجليزي.
  const shellKeys = new Set(SHELL_GROUPS);
  assert.ok(shellKeys.has('shell'), 'طبقة الهيكل لازم تشمل مجموعة shell');
  for (const key of [
    'آخر تحديث دلوقتي',
    'آخر تحديث قبل {n} دقيقة',
    'آخر تحديث قبل {n} ساعة',
    'آخر تحديث قبل {n} يوم',
  ]) {
    assert.equal(keyToGroup.get(key), 'shell', `${key} لازم تكون في مجموعة shell`);
  }
});
