/**
 * لينك البروفايل العام للطالب — /u/<handle>.
 *
 * صفحة البروفايل العام موجودة وبقت مفتوحة لأي حد بالرابط، بس مكانش فيه أي
 * مكان في «ملفي الشخصي» بيطلع اللينك ده أو ينسخه — يعني الميزة موجودة ومفيش
 * ليها مدخل. الدالة نقيّة عشان تتختبر من غير متصفح.
 */
export function publicProfileUrl(handle, origin = '') {
  const value = String(handle ?? '').trim().replace(/^@+/, '');
  if (!value) return null;
  const base = String(origin ?? '').trim().replace(/\/+$/, '');
  return `${base}/u/${encodeURIComponent(value)}`;
}
