/**
 * تأجيل mount المحرر لحد ما البيان يرسم.
 *
 * المحرر حزمة كبيرة (٦٣٥ كيلوبايت في البناء) وبيتحمّل مع صفحة المسألة نفسها،
 * فبيزاحم نص البيان على الشريط. الدالة دي بتقول امتى نطلبها: بعد ما الصفحة
 * ترسم وتبقى فاضية (requestIdleCallback)، أو بعد مهلة قصيرة لو المتصفح مش
 * داعم، أو فورًا لو المستخدم لمس منطقة الكود.
 *
 * المنطق هنا نقي (من غير React) عشان يتختبر لوحده.
 */

/** المتصفح بيرسم وبيقعد؟ (requestIdleCallback مش موجود في Safari) */
export function hasIdleCallback(target) {
  return Boolean(target && typeof target.requestIdleCallback === 'function');
}

/**
 * ينفّذ onReveal أول ما الصفحة تبقى فاضية، أو بعد delay لو مفيش idle callback.
 * بيرجّع دالة إلغاء — بننادي عليها لو الكومبوننت اتشال قبل ما يحصل الـreveal.
 */
export function revealWhenSettled(onReveal, { target, timeout = 2000, delay = 800 } = {}) {
  const win = target ?? (typeof window === 'undefined' ? null : window);
  if (typeof onReveal !== 'function') return () => {};
  if (!win) return () => {};
  if (hasIdleCallback(win)) {
    const handle = win.requestIdleCallback(onReveal, { timeout });
    return () => {
      if (typeof win.cancelIdleCallback === 'function') win.cancelIdleCallback(handle);
    };
  }
  const handle = win.setTimeout(onReveal, delay);
  return () => win.clearTimeout(handle);
}
