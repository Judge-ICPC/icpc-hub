/**
 * عرض «نسبة الحل» لما المسألة لسه محدش جرّبها.
 *
 * الباج اللي بانت على المنصة: `/api/problems` بيرجّع `acceptance_rate: null`
 * لأي مسألة مفيش عليها محاولات، والـadapter كان بيحوّلها لـ0 — فكل كارت في
 * البنك كان بيوري شريط أحمر «٠٪» وكأن الناس كلها بتفشل فيها، والواقع إن
 * محدش جرّبها. (قياس على المنصة: ٩٩ من أول ١٠٠ مسألة عندها null.)
 *
 * الفرق مهم للمستخدم: «صعبة جدًا» و«جديدة» مش نفس الحاجة، والمتسابق بيختار
 * على أساس الرقم ده.
 */

/**
 * @param {number|null|undefined} rate — النسبة المئوية أو null/undefined لو مش معروفة
 * @returns {{known:boolean, percent:number|null, tone:'new'|'hard'|'medium'|'easy',
 *            labelKey:string|null, barWidth:number}}
 */
export function solveRateView(rate) {
  const value = typeof rate === 'number' && Number.isFinite(rate) ? Math.max(0, Math.min(100, rate)) : null;
  if (value === null) {
    return {
      known: false,
      percent: null,
      tone: 'new',
      labelKey: 'لسه محدش جرّبها',
      barWidth: 0,
    };
  }
  const tone = value < 40 ? 'hard' : value < 70 ? 'medium' : 'easy';
  return { known: true, percent: Math.round(value), tone, labelKey: null, barWidth: value };
}

/** كلاس تعبئة الشريط: الجديدة رمادي محايد، مش أحمر «صعب». */
export function solveRateBarClass(rate) {
  const { known, tone } = solveRateView(rate);
  if (!known) return 'bar__fill bar__fill--new';
  if (tone === 'hard') return 'bar__fill bar__fill--hard';
  if (tone === 'medium') return 'bar__fill bar__fill--medium';
  return 'bar__fill';
}
