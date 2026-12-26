/**
 * لوحة النتائج فاضية: نقول إيه، وفيه زرار ولا لأ؟
 *
 * الحالة دي بقت شائعة على النشرة العامة: مسابقة شغالة فعلًا ومفيهاش تسليمات
 * لسه، فاللوحة بترجع `rows: []`. قبل كده كانت الصفحة بتسيب الطالب في نص فاضي
 * (الجملة بس)، ومش بتقول له إن أول تسليم هو اللي بيظهره على اللوحة ولا بتوديه
 * على المسألة. القرار هنا في دالة نقيّة عشان يتختبر من غير JSX.
 */
import { problemLinkInContest } from './contestContext.js';

export const BOARD_EMPTY = {
  failed: 'مش قادر أجيب لوحة النتائج دلوقتي — جرّب تحديث الصفحة بعد شوية.',
  guest: 'سجّل الدخول عشان تشوف لوحة النتائج والترتيب.',
  notStarted: 'الترتيب بيظهر أول ما المسابقة تبدأ.',
  noTeams: 'مفيش فرق مسجّلة في المحاكاة دي لسه — أول تسليم هيظهر هنا.',
};

/**
 * @param {{boardState?: string, notStarted?: boolean, firstSlug?: string|null, contestSlug?: string|null}} input
 * @returns {{message: string, cta: {to: string, label: string}|null}}
 */
export function boardEmptyView({ boardState, notStarted = false, firstSlug = null, contestSlug = null } = {}) {
  if (boardState === 'failed') return { message: BOARD_EMPTY.failed, cta: null };
  // «سجّل الدخول» كانت جملة من غير لينك، فالمستخدم لازم يدوّر على اللوجين بنفسه.
  if (boardState === 'guest') {
    return { message: BOARD_EMPTY.guest, cta: { to: '/login', label: 'سجّل الدخول' } };
  }
  if (notStarted) return { message: BOARD_EMPTY.notStarted, cta: null };
  const to = problemLinkInContest(firstSlug, contestSlug);
  return {
    message: BOARD_EMPTY.noTeams,
    // الزرار بس لو فيه مسألة بجد تفتح؛ من غير slug مفيش لينك نضعه.
    cta: to ? { to, label: 'ابدأ بأول مسألة في المسابقة' } : null,
  };
}
