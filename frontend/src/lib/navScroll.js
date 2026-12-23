/**
 * منطق انكماش شريط التنقّل العلوي أثناء السكرول (مع hysteresis لمنع الرعشة).
 *
 * الملف من غير JSX عن قصد عشان اختبارات node:test تستورد منه مباشرة.
 */
export const NAV_SHRINK_AT = 64;
export const NAV_EXPAND_AT = 24;
export const ISLAND_MIN_WIDTH = 1180;
export const ISLAND_TICKER_WINDOW_MS = 60 * 60 * 1000;

/**
 * بيحسب الحالة الجديدة للناف بار بناءً على موضع السكرول والحالة السابقة:
 * - من ممدود → منكمش لما scrollY يوصل 64px أو أكتر.
 * - من منكمش → ممدود لما scrollY ينزل لـ 24px أو أقل.
 * - في المنطقة الوسطى (25..63) بيثبت على الحالة السابقة لمنع الارتعاش.
 */
export function nextNavScrolled(
  prevScrolled,
  scrollY,
  { shrinkAt = NAV_SHRINK_AT, expandAt = NAV_EXPAND_AT } = {},
) {
  if (!Number.isFinite(scrollY)) return Boolean(prevScrolled);
  const y = Math.max(0, scrollY);
  if (prevScrolled) return y > expandAt;
  return y >= shrinkAt;
}

/**
 * الانكماش بيتوقف تلقائيًا طول ما درج قائمة الموبايل مفتوح عشان ما يكسرش
 * شكل القائمة ولا يغيّر موضعها أثناء التصفح.
 */
export function shouldCompactNav({ scrolled, menuOpen } = {}) {
  return Boolean(scrolled && !menuOpen);
}

/**
 * تفعيل طبقة الجزيرة المزدوجة (Option A):
 * - ديسكتوب >= 1180px فقط (تحتها مفيش تبديل بين الطبقتين).
 * - بعد عتبة السكرول (hysteresis 64/24).
 * - ممنوع أثناء فتح درج الموبايل أو طول ما الفوكس جوه الشريط العريض
 *   (WCAG 2.4.11: تأجيل التبديل لحد ما الفوكس يخرج).
 */
export function shouldUseIslandNav({
  scrolled = false,
  menuOpen = false,
  isDesktopWide = false,
  focusInExpanded = false,
} = {}) {
  return Boolean(scrolled && !menuOpen && isDesktopWide && !focusInExpanded);
}

/** يختار العنصر المقابل لنقل الفوكس عند تبديل الطبقة، وإلا يرجع للشعار. */
export function focusTargetKeyForSwitch(lastKey, availableKeys = []) {
  if (lastKey && availableKeys.includes(lastKey)) return lastKey;
  return 'brand';
}
