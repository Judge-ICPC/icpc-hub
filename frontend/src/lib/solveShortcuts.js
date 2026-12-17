/**
 * اختصارات لوحة الحل.
 *
 * الأزرار في الصفحة كانت بتعرض `Ctrl↵` و`Ctrl⇧↵` كتلميح، ومفيش أي كود
 * بيسمع للاختصارين دول — يعني الواجهة بتوعد بحاجة مش موجودة، والطالب اللي
 * متعوّد على اختصار التسليم بيلاقي نفسه بيكتب سطر جديد بدل ما يسلّم في نص
 * مسابقة.
 *
 * الدالة نقيّة عشان الاختبار يغطي الحالات من غير متصفح: الكيبورد العربي
 * (e.key بيبقى '↵' مش 'Enter'، فبنعتمد على e.code)، الـIME أثناء الكتابة
 * بالعربي، والضغطة المتكررة لو الطالب مسك المفتاح.
 */

/** 'submit' | 'run' | null */
export function solveShortcut(e) {
  if (!e) return null;
  if (e.isComposing || e.repeat) return null;
  if (!e.ctrlKey && !e.metaKey) return null;
  if (e.altKey) return null;
  const isEnter = e.code === 'Enter' || e.code === 'NumpadEnter' || e.key === 'Enter';
  if (!isEnter) return null;
  return e.shiftKey ? 'submit' : 'run';
}
