/**
 * مهل زمنية على النداءات الخارجة (قاعدة البيانات).
 *
 * ليه؟ في عطل ١٧ ديسمبر الـAPI وقف يرد ٥:٤٤ — و`/api/health` نفسه كان
 * بيتعلّق. السبب إن كل نداء للداتابيز كان من غير أي مهلة: لو الداتابيز بطيت
 * أو اتخنقت، الطلب بيفضل مستني لحد ما المنصة تقتله، والمستخدم بيشوف «الموقع
 * واقع» بدل خطأ سريع يقول له يجرّب تاني.
 *
 * القاعدة: أي نداء خارجي بيرجع أو بيفشل في وقت معروف، والفشل بيروح 503
 * `upstream_timeout` مش 500 ومش تعليق.
 *
 * ملاحظة على الشكل: الكود هنا كان مكتوب لعميل Supabase (fetch + signal).
 * الـAPI بقى بيكلم Neon مباشرة بـ`pg`، فالمهل بقت على مستوى الاستعلام
 * (`statement_timeout` و`query_timeout` في lib/db.js)، والدالة اللي لسه
 * محتاجينها هي تصنيف أخطاء المهلة + حد زمني على فحص الصحة.
 */

/**
 * الخطأ جاي من مهلة؟ بيغطي:
 *   • Postgres `statement_timeout` → code 57014 (query_canceled).
 *   • `query_timeout` بتاع `pg` → رسالة "Query read timeout".
 *   • مهلة الاتصال بالداتابيز → "timeout exceeded when trying to connect".
 *   • AbortSignal/undici/fetch لو استخدمناها في أي نداء تاني.
 */
export function isTimeoutError(err) {
  const name = String(err?.name ?? '');
  const code = String(err?.code ?? '');
  if (name === 'TimeoutError' || name === 'AbortError') return true;
  if (['ABORT_ERR', 'UND_ERR_ABORTED', 'ETIMEDOUT', '57014'].includes(code)) return true;
  const message = String(err?.message ?? '');
  if (/query read timeout/i.test(message)) return true;
  return /timed?\s*out/i.test(message);
}

/**
 * بينفّذ وعد بمهلة. لو خلصت المهلة بيرجّع `onTimeout()` بدل ما يعلّق.
 * الوعد الأصلي بيفضل ماشي — اللي بيلغيه هو مهلة الاستعلام نفسها في lib/db.js.
 *
 * @param {Promise<any>} promise
 * @param {number} ms
 * @param {() => any} onTimeout
 */
export async function withTimeout(promise, ms, onTimeout = () => null) {
  let timer = null;
  const limit = new Promise((resolve) => {
    timer = setTimeout(() => resolve(onTimeout()), ms);
  });
  try {
    return await Promise.race([promise, limit]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}
