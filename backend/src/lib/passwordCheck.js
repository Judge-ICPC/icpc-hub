/**
 * نقاط الحقن اللي /api/auth/login بيعتمد عليها — عشان الـ route يتاختبر
 * بالكامل (HTTP حقيقي) من غير قاعدة بيانات ولا توقيع توكنات.
 *
 * مفيش أي حالة عالمية بتتغير: الافتراضي هو التنفيذ الحقيقي، والاختبارات
 * بتحقن نسخة وهمية عن طريق createApp({ verifyCredentials, issueSession }).
 */

/** التحقق من (إيميل + باسورد) — بيرجع {ok, user}. */
export function credentialsCheckFor(req, fallback) {
  const injected = req?.app?.locals?.verifyCredentials;
  return typeof injected === 'function' ? injected : fallback;
}

/** إصدار الجلسة (توكنات + صف refresh_tokens). */
export function sessionIssuerFor(req, fallback) {
  const injected = req?.app?.locals?.issueSession;
  return typeof injected === 'function' ? injected : fallback;
}
