/**
 * سياسة قفل الدخول — منطق صافي بره الـ route عشان يتختبر لوحده.
 *
 * المشكلة اللي الملف ده بيحلها: القفل كان بيترفض قبل ما يبص على الباسورد
 * أصلًا، فصاحب الحساب على شبكة مشتركة (قاعة/كامبس/NAT) يقدر يتقفل بره حسابه
 * بـ 5 محاولات غلط من حد تاني على نفس الـIP — تعطيل مباشر لمتسابق وسط مسابقة.
 *
 * القاعدة الجديدة:
 *   • القفل شغال = بنتحقق من الباسورد برضه، بس بعد تأخير قصير محدود.
 *   • الباسورد الصح بيعدي (صاحب الحساب بيدخل عادي).
 *   • الباسورد الغلط بيفضل 429 (المهاجم مش بيكسب حاجة من الانتظار).
 */
import { config } from '../config.js';

export const LOCKED_MESSAGE = 'الحساب مقفول مؤقتًا بعد محاولات فاشلة كتير';

/**
 * التأخير قبل التحقق من الباسورد: الأكبر بين تأخير الإيميل التدريجي وتأخير
 * القفل (محدود بـ maxLockedDelayMs عشان القفل ما يبقاش تعطيل بحاله).
 *
 * @param {{lock?:{locked:boolean,retryAfterMs:number}, emailDelayMs?:number, maxLockedDelayMs?:number}} opts
 * @returns {number} مللي ثانية
 */
export function preCheckDelayMs({
  lock,
  emailDelayMs = 0,
  maxLockedDelayMs = config.LOGIN_LOCKED_VERIFY_DELAY_MS,
} = {}) {
  const lockedDelay = lock?.locked ? Math.min(Number(lock.retryAfterMs) || 0, maxLockedDelayMs) : 0;
  const email = Number(emailDelayMs) || 0;
  return Math.max(email, lockedDelay);
}

/**
 * حالة الرد بعد محاولة فاشلة: 429 لو القفل كان شغال قبل المحاولة أو بقى شغال
 * بعدها، وإلا 401 عادي.
 */
export function failureStatus({ wasLocked = false, nowLocked = false } = {}) {
  return wasLocked || nowLocked ? 429 : 401;
}
