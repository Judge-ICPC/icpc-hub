/**
 * تصدير موعد المسابقة كملف تقويم (.ics) — RFC 5545.
 *
 * المسابقة بتبدأ في وقت محدد، وأي طالب بيقفل التاب بينساها. الملف ده بيتفتح في
 * تقويم الموبايل/اللابتوب بضغطة، والتقويم نفسه بيفكّره قبل البداية بربع ساعة،
 * من غير أي إشعار من عندنا ومن غير ما نسأله على إيميله.
 *
 * القواعد اللي الكود ده ملتزم بيها:
 *   • أسطر الملف CRLF، وأي سطر أطول من 75 بايت بيتقصّر بسطر متابعة يبدأ بمسافة
 *     (والقص بيحصل على حدود الحروف مش على حدود البايت — العربي حرفين للبايت).
 *   • الفاصلة والمنقوطة والشرطة المائلة العكسية والسطر الجديد بيتعملهم escape.
 *   • UID ثابت للمسابقة عشان لو نزّل الملف تاني التقويم يحدّث نفس الحدث.
 */

const CRLF = '\r\n';
const MAX_OCTETS = 75;

/** UTC بالشكل اللي التقويمات بتفهمه: 20261217T183000Z. */
export function toIcsDate(value) {
  const date = value instanceof Date ? value : new Date(value);
  if (!Number.isFinite(date.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return (
    `${date.getUTCFullYear()}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}` +
    `T${pad(date.getUTCHours())}${pad(date.getUTCMinutes())}${pad(date.getUTCSeconds())}Z`
  );
}

/** نصوص الحدث: الفاصلة والمنقوطة والشرطة المائلة والسطر الجديد ليهم معنى في الصيغة. */
export function escapeIcsText(value) {
  return String(value ?? '')
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r\n|\r|\n/g, '\\n');
}

const octets = (text) => new TextEncoder().encode(text).length;

/**
 * قصّر سطر طويل على 75 بايت بسطر متابعة بيبدأ بمسافة. الحروف متعددة البايت
 * (العربي) ما بتتقصّش في النص: بنقيس كل حرف لوحده.
 */
export function foldIcsLine(line, limit = MAX_OCTETS) {
  const text = String(line ?? '');
  if (octets(text) <= limit) return text;

  const chunks = [];
  let current = '';
  let used = 0;
  for (const char of text) {
    // سطر المتابعة بيبدأ بمسافة، فالمتاح فيه بايت أقل.
    const budget = chunks.length === 0 ? limit : limit - 1;
    const size = octets(char);
    if (used + size > budget) {
      chunks.push(current);
      current = '';
      used = 0;
    }
    current += char;
    used += size;
  }
  if (current) chunks.push(current);
  return chunks.join(`${CRLF} `);
}

/**
 * ملف تقويم كامل لمسابقة. بيرجّع '' لو المواعيد مش صالحة — الصفحة ساعتها
 * ما بتعرضش الزرار أصلًا بدل ما تنزّل ملف تقويم فاضي.
 */
export function buildContestIcs({
  slug,
  name,
  startAt,
  endAt,
  url,
  description,
  now = new Date(),
  reminderMinutes = 15,
}) {
  const start = toIcsDate(startAt);
  const end = toIcsDate(endAt);
  if (!start || !end) return '';

  const stamp = toIcsDate(now) || toIcsDate(new Date());
  const summary = escapeIcsText(name || 'ICPC Hub contest');
  const uid = `${slug ? `${slug}-` : ''}contest@icpc-hub`;

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//ICPC Hub//Contest//AR',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${uid}`,
    `DTSTAMP:${stamp}`,
    `DTSTART:${start}`,
    `DTEND:${end}`,
    `SUMMARY:${summary}`,
  ];
  if (description) lines.push(`DESCRIPTION:${escapeIcsText(description)}`);
  if (url) lines.push(`URL:${url}`);
  const reminder = Math.round(Number(reminderMinutes));
  if (Number.isFinite(reminder) && reminder > 0) {
    lines.push(
      'BEGIN:VALARM',
      `TRIGGER:-PT${reminder}M`,
      'ACTION:DISPLAY',
      `DESCRIPTION:${summary}`,
      'END:VALARM',
    );
  }
  lines.push('END:VEVENT', 'END:VCALENDAR');

  return `${lines.map((line) => foldIcsLine(line)).join(CRLF)}${CRLF}`;
}

/** اسم الملف: من الـslug عشان يبقى إنجليزي وآمن على أي نظام. */
export function icsFilename(slug) {
  const clean = String(slug ?? '').replace(/[^A-Za-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '');
  // اسم من أرقام وشرطات بس مش بيقول للمستخدم إيه الملف ده لما ينزّله.
  return `${/[A-Za-z]/.test(clean) ? clean : 'icpc-hub-contest'}.ics`;
}

/**
 * تنزيل الملف في المتصفح. في الاختبارات (من غير DOM) بيرجّع false بدل ما يقع،
 * والزرار بيبقى معطّل لو مش قادر ينزّل.
 */
export function downloadIcs(text, filename) {
  if (!text || typeof document === 'undefined') return false;
  if (typeof Blob !== 'function' || typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') {
    return false;
  }
  const blob = new Blob([text], { type: 'text/calendar;charset=utf-8' });
  const href = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = href;
  link.download = filename;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(href), 0);
  return true;
}
