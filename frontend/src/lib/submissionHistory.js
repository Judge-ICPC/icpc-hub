/**
 * حالة سجل التسليمات — دالة نقيّة عشان تتختبر من غير متصفح.
 *
 * المشكلة اللي بتحلها: الصفحة كانت بتجيب آخر ١٠٠ تسليم بس وبتكتب في الهيدر
 * «{n} تسليم — {a} مقبول ({p}%)» وكأنه السجل كله. طالب عنده ٢٣٤ تسليم كان
 * بيشوف «١٠٠ تسليم» ونسبة قبول محسوبة على آخر ١٠٠ بس، من غير أي إشارة إن
 * فيه أقدم منهم. الأرقام كانت غلط، مش ناقصة.
 */

/** عدد التسليمات في الصفحة الواحدة (نفس سقف الـAPI: limit ≤ 100). */
export const HISTORY_PAGE = 100;

/**
 * @param {{shown?:number, accepted?:number, total?:number|null, pageSize?:number}} state
 *   shown: اللي محمّل دلوقتي، accepted: المقبول فيهم، total: الإجمالي من السيرفر
 * @returns {{shown:number,total:number,hasMore:boolean,nextOffset:number,
 *            acceptanceOfShown:number,pageSize:number,truncated:boolean}}
 */
export function historyState({ shown = 0, accepted = 0, total = null, pageSize = HISTORY_PAGE } = {}) {
  const shownCount = Math.max(0, Number(shown) || 0);
  const acceptedCount = Math.max(0, Math.min(Number(accepted) || 0, shownCount));
  const totalCount = Number.isFinite(total) && Number(total) >= shownCount ? Number(total) : shownCount;
  return {
    shown: shownCount,
    total: totalCount,
    // truncated = لسه فيه تسليمات أقدم ما نزلتش
    truncated: totalCount > shownCount,
    hasMore: totalCount > shownCount,
    nextOffset: shownCount,
    acceptanceOfShown: shownCount ? Math.round((acceptedCount / shownCount) * 100) : 0,
    pageSize: Math.max(1, Number(pageSize) || HISTORY_PAGE),
  };
}

/**
 * تصنيف التسليمة عشان فلتر السجل: مقبول / مرفوض / لسه من غير حكم.
 *
 * الفلتر قبل كده كان `!accepted` يعني «مرفوض»، فالتسليمات اللي لسه بتتصحح
 * (pending) والتسليمات اللي التصحيح ماكانش متاح فيها (internal_error) كانت
 * بتظهر تحت «مرفوض» — الطالب يفتكر إن حله غلط ويعيد الإرسال من غير داعي،
 * والعداد اللي جانب الفلتر يقول أرقام مش حقيقية.
 */
export function submissionBucket(verdict) {
  if (verdict === 'accepted') return 'accepted';
  if (verdict === 'pending' || verdict === 'internal_error') return 'unjudged';
  return 'failed';
}
