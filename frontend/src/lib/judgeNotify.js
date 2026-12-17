/**
 * تنبيه لما التصحيح يخلص.
 *
 * التصحيح بياخد وقت، والطالب بيسيب التاب أو يفتح مسألة تانية وهو مستني —
 * ولما يرجع بيلاقي الحكم وصل من غير ما يعرف. الإشعار بيوصله برة التاب،
 * وبس لو فعّله بنفسه: طلب صلاحية الإشعارات من غير سبب واضح بيرفضه معظم
 * الناس، والتنبيه اللي بيظهر من غير طلب بيلخبط.
 *
 * المنطق نقي عشان الاختبار يغطي «هل نبعت؟» من غير متصفح.
 */

export const JUDGE_NOTIFY_KEY = 'icpc.judgeNotify.v1';

export function readNotifyPref(storage) {
  try {
    return storage?.getItem(JUDGE_NOTIFY_KEY) === 'on';
  } catch {
    return false;
  }
}

export function writeNotifyPref(storage, on) {
  try {
    storage?.setItem(JUDGE_NOTIFY_KEY, on ? 'on' : 'off');
    return true;
  } catch {
    return false;
  }
}

/**
 * بنبعت إشعار بس لما: الطالب فعّله، والتاب مش ظاهر (لو ظاهر هو شايف الحكم
 * في الصفحة أصلًا)، والمتصفح بيدعم الإشعارات ومسموح بيها.
 */
export function shouldNotify({ pref = false, hidden = false, supported = true, permission = 'granted' } = {}) {
  return Boolean(pref) && Boolean(hidden) && Boolean(supported) && permission === 'granted';
}
