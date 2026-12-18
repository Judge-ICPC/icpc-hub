/**
 * تصدير سجل التسليمات كـCSV.
 *
 * الطالب (أو المدرب) عايز يحتفظ بسجل المحاولات أو يحلّله في Excel/Sheets —
 * «كام مرة سلّمت على المسألة دي وإمتى». الشاشة بتعرضهم، بس مفيش طريقة تخرج
 * بيهم. التصدير من اللي محمّل على الشاشة (نفس الفلترة والبحث) عشان اللي
 * بينزّل هو اللي شايفه بالظبط.
 *
 * الدالة نقيّة عشان الاختبار يغطي الهروب من الفواصل والاقتباسات والأسطر.
 */

export const CSV_HEADER = ['created_at', 'problem', 'verdict', 'language', 'runtime_ms', 'points', 'submission_id'];

// إكسل وSheets بيعتبروا أي خلية تبدأ بواحد من دول «صيغة» وينفّذوها. العنوان
// هنا جاي من محتوى البنك، فخلية زي =HYPERLINK(...) كانت هتتنفّذ على جهاز
// الطالب اللي فتح الملف. الفتحة ' بتخليها نص عادي.
const FORMULA_START = /^[=+\-@\t\r]/;

/** خلية CSV: تأمين ضد الصيغ + لفّ أي فاصلة أو اقتباس أو سطر جديد. */
export function csvCell(value) {
  const raw = value === null || value === undefined ? '' : String(value);
  const text = FORMULA_START.test(raw) ? `'${raw}` : raw;
  if (/[",\n\r]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

/**
 * اسم الملف بيقول العدد الحقيقي: لو اللي معانا أقل من إجمالي السجل، الاسم
 * بيوضّح ده (icpc-submissions-100-of-234.csv) بدل ما الطالب يفتكره سجله كله.
 */
export function csvFileName({ count = 0, total = null } = {}) {
  const shown = Math.max(0, Math.floor(Number(count) || 0));
  const all = Number(total);
  if (Number.isFinite(all) && all > shown) return `icpc-submissions-${shown}-of-${Math.floor(all)}.csv`;
  return `icpc-submissions-${shown}.csv`;
}

export function submissionsToCsv(rows = []) {
  const lines = [CSV_HEADER.join(',')];
  for (const row of rows ?? []) {
    if (!row) continue;
    lines.push(
      [
        csvCell(row.iso ?? row.created_at ?? ''),
        csvCell(row.title ?? ''),
        // الحكم الخام (accepted/wrong_answer) للتحليل، واللي بيتعرض كاحتياطي.
        csvCell(row.rawVerdict ?? row.verdict ?? ''),
        csvCell(row.lang ?? ''),
        csvCell(row.runtime && row.runtime !== '—' ? String(row.runtime).replace(/s$/, '') : ''),
        csvCell(row.points ?? ''),
        csvCell(row.id ?? ''),
      ].join(','),
    );
  }
  return lines.join('\n');
}
