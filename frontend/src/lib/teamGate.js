/**
 * حالة صفحة الفريق (لوحة المدرب) قبل ما نعرض أي حاجة.
 *
 * المشكلة اللي الملف ده بيقفلها: الصفحة كانت بتعامل «لسه بتحمّل» و«الطلب فشل»
 * و«مفيش فريق» على إنهم حالة واحدة، فكانت بتطلع عنوان «لسه مفيش فريق» ومعاه
 * فورم «ابدأ فريقك» حتى لو البيانات لسه بتيجي أو الطلب وقع — وده بيدي إحساس
 * إن الفريق مش موجود، ويقدر المستخدم يعمل فريق تاني بالغلط.
 */
export const TEAM_GATE = {
  loading: 'loading',
  error: 'error',
  empty: 'empty',
  ready: 'ready',
};

/**
 * @param {{data?: any, loading?: boolean, error?: any}} input
 * @returns {'loading'|'error'|'empty'|'ready'}
 */
export function teamGate({ data = null, loading = false, error = null } = {}) {
  // الفريق اللي وصل من السيرفر بيكسب دايمًا: حتى لو فيه reload شغال، الصفحة
  // بتفضل على بياناتها بدل ما ترجع لشاشة تحميل.
  if (data && !data.empty) return TEAM_GATE.ready;
  if (data?.empty) return TEAM_GATE.empty;
  if (error) return TEAM_GATE.error;
  // مفيش بيانات ومفيش خطأ صريح: بنعتبرها لسه بتحمّل بدل ما نقول «مفيش فريق».
  return TEAM_GATE.loading;
}
