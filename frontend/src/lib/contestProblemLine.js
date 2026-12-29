/**
 * سطر «مين حل المسألة» في كارت حالة المسائل.
 *
 * على النشرة العامة المسابقة شغالة ومفيش أي فريق مسجّل لسه، فالسطر كان بيطلع
 * «حلّها 0 من 0 فرق · أول حل لسه مفيش» — رقمين صفر و«أول حل» لمسألة محدش
 * فتحها. السطر دلوقتي بيقول الحالة الحقيقية بدل ما يعدّ صفر على صفر.
 */
export const SOLVED_LINE = {
  noTeams: 'لسه مفيش فرق سجّلت في المسابقة دي',
  none: 'لسه محدش حلّها من {b} فرق',
  some: 'حلّها {a} من {b} فرق · أول حل {who}',
};

/**
 * @param {{solvedBy?: number, teams?: number}} input
 * @returns {{key: string, vars: object, needsFirst?: boolean}}
 */
export function problemSolvedLine({ solvedBy = 0, teams = 0 } = {}) {
  if (teams <= 0) return { key: SOLVED_LINE.noTeams, vars: {} };
  if (solvedBy <= 0) return { key: SOLVED_LINE.none, vars: { b: teams } };
  return { key: SOLVED_LINE.some, vars: { a: solvedBy, b: teams }, needsFirst: true };
}
