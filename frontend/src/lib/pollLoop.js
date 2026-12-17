/**
 * سياسة البولينج: إمتى نكرر، إمتى نستسلم، وإمتى نرجّع آخر حاجة معانا.
 *
 * ليه؟ الطالب بيسلّم حل، والصفحة بتسأل السيرفر كل شوية لحد ما الحكم يطلع.
 * لو طلب واحد فشل (نت قطع لحظة، السيرفر رد 502)، البولينج كله كان بيقف
 * والتسليم يتعرض كأنه فشل — رغم إن التسليم اتسجل وبالتحكم. الطالب بيعيد
 * التسليم فيبقى عنده تسليمين.
 *
 * القاعدة: خطأ متقطع بيتحمل (maxErrors)، والاستسلام بعدها بس، والمهلة
 * بترجّع آخر نتيجة وصلت مش بتضيعها. الدالة نقيّة عشان تتختبر لوحدها.
 */

/**
 * @param {{errors?:number, maxErrors?:number, elapsedMs?:number, timeoutMs?:number, stopped?:boolean}} state
 *   errors: أخطاء متتالية، stopped: النتيجة اللي معانا خلاص نهائية
 * @returns {'done'|'fail'|'timeout'|'again'}
 */
export function pollStep({ errors = 0, maxErrors = 0, elapsedMs = 0, timeoutMs = 0, stopped = false } = {}) {
  if (stopped) return 'done';
  if (errors > maxErrors) return 'fail';
  if (elapsedMs > timeoutMs) return 'timeout';
  return 'again';
}
