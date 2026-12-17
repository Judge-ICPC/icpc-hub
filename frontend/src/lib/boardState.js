/**
 * حالة لوحة نتائج المسابقة: موجودة، محتاجة تسجيل دخول، ولا الطلب فشل؟
 *
 * قبل كده كان فيه فرقين بس: «فيه لوحة» و«مفيش لوحة» — وفشل الطلب كان بيقع
 * في خانة «مفيش لوحة»، فالصفحة تقول لطالب مسجّل «سجّل الدخول عشان تشوف
 * اللوحة» أو «مفيش فرق مسجّلة» وهو مش صحيح: البيانات موجودة والطلب هو اللي فشل.
 */
export function boardState({ hasBoard = false, errorStatus = null, signedIn = false } = {}) {
  if (hasBoard) return 'ready';
  if (errorStatus === 401) return 'guest';
  if (errorStatus) return 'failed';
  // مفيش لوحة ومفيش خطأ: الزائر فعلًا مش مسجّل، أو السيرفر رجّع فراغ.
  return signedIn ? 'failed' : 'guest';
}
