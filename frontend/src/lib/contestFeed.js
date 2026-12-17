/**
 * حالة بطاقة «آخر التسليمات» في صفحة المسابقة.
 *
 * الباج اللي اتصحح هنا: البادج كان مكتوب عليه «لحظي» مهما حصل. أثناء التجميد
 * السيرفر بيخفي التسليمات اللي بعد بداية التجميد (عشان ما حدش يستنتج نتايج
 * قبل الوقت)، فالبطاقة كانت بتقول «لحظي» وهي بتعرض قايمة واقفة من بداية
 * التجميد — والطالب يفتكر إن المسابقة ماتت أو إن مفيش حد بيسلّم.
 *
 * @param {{frozen?:boolean, ended?:boolean, available?:boolean, count?:number}} state
 *   frozen: نافذة التجميد شغالة دلوقتي، ended: المسابقة خلصت،
 *   available: الـfeed متاح للزائر (مسجّل دخول)، count: عدد السطور المعروضة
 * @returns {{status:'live'|'frozen'|'ended'|'signed_out', badgeKey:string,
 *            live:boolean, noteKey:string|null, emptyKey:string}}
 */
export function feedState(state) {
  const { frozen = false, ended = false, available = true, count = 0 } = state ?? {};
  if (!available) {
    return {
      status: 'signed_out',
      badgeKey: 'لحظي',
      live: false,
      noteKey: null,
      emptyKey: 'سجّل الدخول عشان تشوف التسليمات اللحظية.',
    };
  }
  if (ended) {
    return {
      status: 'ended',
      badgeKey: 'خلصت',
      live: false,
      noteKey: null,
      emptyKey: 'لسه مفيش تسليمات في المحاكاة دي.',
    };
  }
  if (frozen) {
    return {
      status: 'frozen',
      badgeKey: 'مجمّد',
      live: false,
      noteKey: 'التسليمات بعد بداية التجميد مش بتظهر لحد ما المسابقة تخلص.',
      emptyKey: 'مفيش تسليمات ظاهرة دلوقتي — التجميد شغال، والجديد بيظهر بعد المسابقة.',
    };
  }
  return {
    status: 'live',
    badgeKey: 'لحظي',
    live: true,
    noteKey: null,
    emptyKey: count > 0 ? '' : 'لسه مفيش تسليمات في المحاكاة دي.',
  };
}
