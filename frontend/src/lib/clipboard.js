/**
 * نسخ نص للـclipboard بنتيجة مفهومة.
 *
 * `navigator.clipboard` بيرفض في حالات حقيقية: صفحة مش HTTPS، أو المتصفح مش
 * مسموح له، أو المستخدم رفض الصلاحية. قبل كده كل زرار نسخ كان بيعمل try/catch
 * صامت، فالنص بيفضل زي ما هو ومفيش أي إشارة إن النسخ فشل — المستخدم يفتكر إنه
 * اتنقل وهو مش منسوخ.
 */
export async function copyText(text, clipboard = globalThis?.navigator?.clipboard) {
  const value = String(text ?? '');
  if (!value) return 'empty';
  if (!clipboard || typeof clipboard.writeText !== 'function') return 'failed';
  try {
    await clipboard.writeText(value);
    return 'copied';
  } catch {
    return 'failed';
  }
}
