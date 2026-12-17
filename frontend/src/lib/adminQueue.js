/**
 * نتيجة طلب إعادة التصحيح من لوحة الإدارة.
 *
 * الـendpoint بيرجّع { claimed, verdict, judged_inline }، وكل حالة معناها
 * مختلف للأدمن: «اتاخد واتصحح»، «اتاخد ولسه شغال»، «حد تاني واخده دلوقتي».
 * المنطق هنا نقي عشان يتختبر بدل ما يتكتب جوه onClick.
 */
export function recheckNotice(result) {
  if (!result || typeof result !== 'object') return { kind: 'unknown' };
  if (result.claimed === false) return { kind: 'claimed-elsewhere' };
  if (result.verdict && result.verdict !== 'pending') {
    return { kind: 'judged', verdict: result.verdict };
  }
  return { kind: 'queued' };
}
