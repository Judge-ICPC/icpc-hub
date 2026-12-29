/**
 * رسالة خطأ للعرض: رسايل السيرفر اللي إحنا كاتبينها تفضل، وأي حاجة تانية
 * بتتحول لجملة عربية ثابتة.
 *
 * قبل كده الصفحات كانت بتعرض `err.message` زي ما هو، فطالب بيشوف
 * «Failed to fetch» أو «internal_error» أو نص من طبقة الشبكة وسط واجهة عربية.
 * الرسايل المكتوبة عندنا (اللي في `i18n/dict/apiErrors.js`) هي الوحيدة اللي
 * بتقول للمستخدم حاجة يعملها، فبنسمح بيها بس.
 */
import apiErrors from '../i18n/dict/apiErrors.js';

/** رسالة سيرفر مكتوبة عندنا (ولهاتر ترجمة إنجليزي) ولا لأ. */
export function authoredMessage(message) {
  if (typeof message !== 'string') return null;
  const text = message.trim();
  if (!text) return null;
  return Object.prototype.hasOwnProperty.call(apiErrors, text) ? text : null;
}

/**
 * @param {{message?: string}|null|undefined} err
 * @param {string} fallback مفتاح عربي ثابت للصفحة (بيتمرّر على t بعد كده)
 * @returns {string} مفتاح يتحوّل بـt()
 */
export function friendlyError(err, fallback) {
  return authoredMessage(err?.message) ?? fallback;
}
