/**
 * شاشة الخطأ: المرجع القصير اللي بيتعرض للمستخدم والنص اللي بيتسجل في السجل.
 *
 * لو حصل خطأ أثناء الرندر، رياكت بتشيل الشجرة كلها من الشاشة — يعني صفحة بيضا
 * من غير أي تفسير ولا طريقة للرجوع. الـErrorBoundary بيعرض شاشة بديلة، والمرجع
 * اللي فيها هو اللي بيربط كلام المستخدم بالسجل في الرصد، بدل ما ندور بالوقت
 * والوصف.
 */

// من غير I و L و O و U: بيتلخبطوا مع 1 و 0 و V لما حد بينقل المرجع بالتليفون.
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

/** مرجع زي CR-1K9F2A-7QD3: وقت الحادثة بالثواني + أربع خانات عشوائية. */
export function crashRef(now = Date.now(), random = Math.random()) {
  const stamp = Math.floor(Number(now) / 1000)
    .toString(36)
    .toUpperCase()
    .slice(-6)
    .padStart(6, '0');
  const span = ALPHABET.length ** 4;
  let n = Math.floor(Math.max(0, Math.min(0.999999, Number(random) || 0)) * span);
  let tail = '';
  for (let i = 0; i < 4; i += 1) {
    tail = ALPHABET[n % ALPHABET.length] + tail;
    n = Math.floor(n / ALPHABET.length);
  }
  return `CR-${stamp}-${tail}`;
}

export const CRASH_SUMMARY_MAX = 160;

/**
 * سطر واحد يوصف الخطأ للسجل: نوعه ورسالته، من غير أسطر جديدة أو مسافات مكرّرة
 * (السطر المقطوع صعب يتقرأ في اللوج)، ومحدود الطول عشان رسالة ضخمة من مكتبة
 * خارجية ما تفوّضش السجل.
 */
export function crashSummary(error, max = CRASH_SUMMARY_MAX) {
  let text;
  if (error instanceof Error) {
    const name = typeof error.name === 'string' && error.name ? error.name : 'Error';
    const message = typeof error.message === 'string' ? error.message.trim() : '';
    text = message ? `${name}: ${message}` : name;
  } else if (error === undefined || error === null) {
    text = 'Unknown error';
  } else if (typeof error === 'string') {
    text = error.trim() || 'Unknown error';
  } else {
    try {
      text = JSON.stringify(error) ?? String(error);
    } catch {
      text = String(error);
    }
  }
  const oneLine = text.replace(/\s+/g, ' ').trim();
  const limit = Number.isFinite(max) && max > 0 ? Math.floor(max) : CRASH_SUMMARY_MAX;
  return oneLine.length > limit ? `${oneLine.slice(0, Math.max(1, limit - 1))}…` : oneLine;
}
