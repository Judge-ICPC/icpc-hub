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

/** خلية CSV: أي فاصلة أو اقتباس أو سطر جديد بتلفّها علامات اقتباس مزدوجة. */
export function csvCell(value) {
  const text = value === null || value === undefined ? '' : String(value);
  if (/[",\n\r]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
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
