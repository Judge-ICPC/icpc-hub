import test from 'node:test';
import assert from 'node:assert/strict';
import {
  toIcsDate,
  escapeIcsText,
  foldIcsLine,
  buildContestIcs,
  icsFilename,
  downloadIcs,
} from './ics.js';

const bytes = (text) => new TextEncoder().encode(text).length;

test('التاريخ بيتحوّل لشكل UTC اللي التقويم بيفهمه', () => {
  assert.equal(toIcsDate('2026-12-17T18:30:00+02:00'), '20261217T163000Z');
  assert.equal(toIcsDate(new Date(Date.UTC(2027, 0, 2, 3, 4, 5))), '20270102T030405Z');
});

test('تاريخ غلط بيرجّع فاضي بدل ما يكتب تاريخ مخترع', () => {
  assert.equal(toIcsDate('مش تاريخ'), '');
  assert.equal(toIcsDate(undefined), '');
});

test('الفاصلة والمنقوطة والشرطة والسطر الجديد بيتعملهم escape', () => {
  assert.equal(escapeIcsText('a,b;c\\d'), 'a\\,b\\;c\\\\d');
  assert.equal(escapeIcsText('سطر\nتاني'), 'سطر\\nتاني');
  assert.equal(escapeIcsText(null), '');
});

test('السطر القصير بيفضل زي ما هو', () => {
  assert.equal(foldIcsLine('SUMMARY:مسابقة'), 'SUMMARY:مسابقة');
});

test('السطر الطويل بيتقصّر على 75 بايت بسطر متابعة بمسافة', () => {
  const line = `SUMMARY:${'x'.repeat(200)}`;
  const folded = foldIcsLine(line);
  const parts = folded.split('\r\n');
  assert.ok(parts.length > 2);
  assert.equal(bytes(parts[0]) <= 75, true);
  for (const part of parts.slice(1)) {
    assert.equal(part.startsWith(' '), true);
    assert.equal(bytes(part) <= 75, true);
  }
  assert.equal(parts[0] + parts.slice(1).map((p) => p.slice(1)).join(''), line);
});

test('القص على العربي ما بيكسرش حرف في النص', () => {
  const line = `SUMMARY:${'مسابقة تدريب '.repeat(30)}`;
  const folded = foldIcsLine(line);
  const parts = folded.split('\r\n');
  for (const part of parts) assert.equal(bytes(part) <= 75, true);
  const restored = parts[0] + parts.slice(1).map((p) => p.slice(1)).join('');
  assert.equal(restored, line);
  assert.equal(restored.includes('\uFFFD'), false);
});

test('ملف المسابقة فيه الحدث والتنبيه وسطر CRLF', () => {
  const ics = buildContestIcs({
    slug: 'judgecraft-2026',
    name: 'مسابقة JudgeCraft, الجولة الأولى',
    startAt: '2026-12-20T18:00:00+02:00',
    endAt: '2026-12-20T21:00:00+02:00',
    url: 'https://icpc-hub.vercel.app/contest',
    description: 'مسابقة تجريبية',
    now: new Date(Date.UTC(2026, 11, 17, 0, 0, 0)),
  });
  assert.equal(ics.startsWith('BEGIN:VCALENDAR\r\n'), true);
  assert.equal(ics.endsWith('END:VCALENDAR\r\n'), true);
  assert.equal(/(^|[^\r])\n/.test(ics), false);
  assert.equal(ics.includes('DTSTART:20261220T160000Z'), true);
  assert.equal(ics.includes('DTEND:20261220T190000Z'), true);
  assert.equal(ics.includes('UID:judgecraft-2026-contest@icpc-hub'), true);
  assert.equal(ics.includes('TRIGGER:-PT15M'), true);
  assert.equal(ics.includes('SUMMARY:مسابقة JudgeCraft\\, الجولة الأولى'), true);
});

test('UID ثابت لنفس المسابقة عشان إعادة التنزيل تحدّث نفس الحدث', () => {
  const base = { name: 'x', startAt: '2026-12-20T18:00:00Z', endAt: '2026-12-20T21:00:00Z', slug: 'round-1' };
  const first = buildContestIcs({ ...base, now: new Date(Date.UTC(2026, 0, 1)) });
  const second = buildContestIcs({ ...base, now: new Date(Date.UTC(2026, 5, 1)) });
  const uid = (ics) => ics.split('\r\n').find((l) => l.startsWith('UID:'));
  assert.equal(uid(first), uid(second));
});

test('بدون تنبيه لما reminderMinutes = 0', () => {
  const ics = buildContestIcs({
    slug: 'r', name: 'x', startAt: '2026-12-20T18:00:00Z', endAt: '2026-12-20T21:00:00Z', reminderMinutes: 0,
  });
  assert.equal(ics.includes('VALARM'), false);
});

test('مواعيد ناقصة = ملف فاضي (الصفحة ما بتنزّلش ملف تقويم غلط)', () => {
  assert.equal(buildContestIcs({ name: 'x' }), '');
  assert.equal(buildContestIcs({ name: 'x', startAt: '2026-12-20T18:00:00Z' }), '');
});

test('اسم الملف من الـslug وآمن على أي نظام', () => {
  assert.equal(icsFilename('judgecraft-2026'), 'judgecraft-2026.ics');
  assert.equal(icsFilename('جولة/1'), 'icpc-hub-contest.ics');
  assert.equal(icsFilename(''), 'icpc-hub-contest.ics');
});

test('التنزيل من غير DOM بيرجّع false بدل ما يقع', () => {
  assert.equal(downloadIcs('BEGIN:VCALENDAR', 'x.ics'), false);
  assert.equal(downloadIcs('', 'x.ics'), false);
});
