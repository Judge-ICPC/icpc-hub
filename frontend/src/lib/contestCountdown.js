/**
 * عدّاد المسابقة جوه صفحة حل المسألة.
 *
 * المسألة بتتفتح من لوحة المسابقة بـ`?contest=<slug>`، والصفحة كانت بتعرض اسم
 * المسابقة بس — يعني الطالب اللي جوه مسابقة شغالة بيحل من غير ما يشوف الوقت
 * المتبقي، والتايمر بيرجع له بس لما يرجع للوحة. الدالة دي بتحوّل نافذة
 * المسابقة لحالة + نص جاهز للعرض، عشان تتحسب في تست من غير JSX ولا مؤقتات.
 */

/** ثواني → «HH:MM:SS» (الساعات مش بتتقصّ لو المسابقة طويلة). */
export function countdownLabel(ms) {
  if (!Number.isFinite(ms) || ms <= 0) return null;
  const total = Math.floor(ms / 1000);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  const pad = (n) => String(n).padStart(2, '0');
  return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
}

export const CONTEST_CLOCK = {
  before: 'المسابقة لسه مابدأتش',
  live: 'متبقي {time}',
  ended: 'وقت المسابقة خلص',
};

/**
 * @param {{startAt?: string|number|Date|null, endAt?: string|number|Date|null, now?: number}} input
 * @returns {{state: 'before'|'live'|'ended', key: string, vars: object, time: string|null}}
 */
export function contestClockState({ startAt = null, endAt = null, now = Date.now() } = {}) {
  const end = endAt == null ? NaN : new Date(endAt).getTime();
  const start = startAt == null ? NaN : new Date(startAt).getTime();
  // نافذة مش معروفة (المسابقة لسه بتتحمّل أو فشلت) = **مفيش عدّاد خالص**.
  // ماينفعش نرجع 'ended': الشارة كانت هتقول للطالب «وقت المسابقة خلص» وهو
  // وسط مسابقة شغالة، فيسيب الحل. الحالة 'unknown' معناها «اسكت».
  if (!Number.isFinite(end)) return { state: 'unknown', key: null, vars: {}, time: null };
  if (Number.isFinite(start) && now < start) {
    return { state: 'before', key: CONTEST_CLOCK.before, vars: {}, time: null };
  }
  const time = countdownLabel(end - now);
  if (!time) return { state: 'ended', key: CONTEST_CLOCK.ended, vars: {}, time: null };
  return { state: 'live', key: CONTEST_CLOCK.live, vars: { time }, time };
}
