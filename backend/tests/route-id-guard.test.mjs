/**
 * حارس ثابت على مسارات الباك إند.
 *
 * أي `req.params.id` أو معرّف جاي من الـquery لازم يعدي على `checkId` قبل ما
 * يوصل لعمود uuid في الداتابيز. الاختبار ده بيمنع رجوع النمط في مسار جديد:
 * `GET /api/duels/demo-duel` كان بيرجّع 500 من Postgres بدل 400.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROUTES_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'routes');
const ROUTE_FILES = readdirSync(ROUTES_DIR).filter((f) => f.endsWith('.js'));
const read = (file) => readFileSync(join(ROUTES_DIR, file), 'utf8');

// استثناء مقصود: teamContestFor بتفحص المعرّف بنفسها وترجّع 404.
const GUARDED_ELSEWHERE = /teamContestFor\(\s*req\.user,\s*req\.params\.id/;
// في teams.js الفحص متجمّع في teamIdParam(req).
const HELPER = /teamIdParam\(req\)/;
// فحص UUID مكتوب على السطر نفسه أو قريب منه.
const UUID_TEST = /UUID_RE\.test\(/;
// قدّ إيه سطر ندوّر فيه على الفحص حوالين الاستخدام.
const GUARD_WINDOW = 30;

/** الملف مقسوم سطور، والفهرس بيتشيّك حواليه ±GUARD_WINDOW. */
function guardedNear(lines, index, expression) {
  const from = Math.max(0, index - GUARD_WINDOW);
  const to = Math.min(lines.length, index + GUARD_WINDOW + 1);
  const near = lines.slice(from, to).join('\n');
  if (near.includes(`checkId(${expression}`)) return true;
  if (near.includes(`UUID_RE.test(${expression}`)) return true;
  if (near.includes(`UUID_RE.test(String(${expression}`)) return true;
  return false;
}

function offendersFor(expression) {
  const offenders = [];
  for (const file of ROUTE_FILES) {
    const lines = read(file).split('\n');
    lines.forEach((line, i) => {
      if (!line.includes(expression)) return;
      if (line.includes(`checkId(${expression}`)) return;
      if (GUARDED_ELSEWHERE.test(line)) return;
      if (HELPER.test(line) || line.includes('const teamIdParam')) return;
      if (UUID_TEST.test(line)) return;
      if (guardedNear(lines, i, expression)) return;
      offenders.push(`${file}:${i + 1}  ${line.trim()}`);
    });
  }
  return offenders;
}

test('كل req.params.id بيترفض قبل الداتابيز لو مش UUID', () => {
  const offenders = offendersFor('req.params.id');
  assert.deepEqual(offenders, [], `مسارات بتوصل المعرّف للداتابيز من غير فحص:\n${offenders.join('\n')}`);
});

test('كل req.params.problemId كمان', () => {
  const offenders = offendersFor('req.params.problemId');
  assert.deepEqual(offenders, [], `مسارات بتوصل معرّف المسألة للداتابيز من غير فحص:\n${offenders.join('\n')}`);
});

test('معرّف جاي من الـquery بيتفحص قبل ما يوصل للداتابيز', () => {
  const offenders = [];
  for (const file of ROUTE_FILES) {
    const lines = read(file).split('\n');
    const fromQuery = new Set();
    for (const line of lines) {
      const m = line.match(/const\s+(\w+)\s*=\s*.*req\.query\./);
      if (m) fromQuery.add(m[1]);
    }
    lines.forEach((line, i) => {
      const m = line.match(/\.eq\(\s*'([a-z_]*id)'\s*,\s*(\w+)\s*\)/);
      if (!m) return;
      if (!fromQuery.has(m[2])) return;
      if (guardedNear(lines, i, m[2])) return;
      offenders.push(`${file}:${i + 1}  ${line.trim()}`);
    });
  }
  assert.deepEqual(offenders, [], `query param بيوصل لعمود id من غير فحص:\n${offenders.join('\n')}`);
});

// نسخ قديمة من الـregex اتكتبت قبل src/lib/ids.js. مسجّلة هنا عشان مايتضافش
// نسخة رابعة، ولما تتوحّد على checkId تتشال من القايمة.
const LEGACY_UUID_RE_COPIES = new Set(['community.js', 'contests.js', 'relay.js']);

test('مفيش نسخة رابعة من نفس الـregex في المسارات', () => {
  const copies = ROUTE_FILES.filter(
    (f) => /const UUID_RE =/.test(read(f)) && !LEGACY_UUID_RE_COPIES.has(f),
  );
  assert.deepEqual(copies, [], `الـregex مكرر في: ${copies.join(', ')} — استخدم src/lib/ids.js`);
});

test('الفحص بيشوف ملفات المسارات فعلًا', () => {
  assert.ok(ROUTE_FILES.length >= 15, `عدد ملفات المسارات قليل: ${ROUTE_FILES.length}`);
  const withIds = ROUTE_FILES.filter((f) => read(f).includes('req.params.id'));
  assert.ok(withIds.length >= 3, `مفيش ملفات فيها req.params.id: ${withIds.join(', ')}`);
});
