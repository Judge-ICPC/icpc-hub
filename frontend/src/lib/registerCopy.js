/**
 * نص رسالة إنشاء الحساب — حسب ما السيرفر بيبعت رسائل تأكيد فعلًا ولا لأ.
 *
 * المشكلة اللي الملف ده بيحلها: الرد على التسجيل (202) هو نفس الرد في كل
 * الحالات، والواجهة كانت بتفترض دايمًا إن فيه إيميل تأكيد رايح للطالب. على
 * سيرفر مفيهوش مزوّد إيميل (EMAIL_PROVIDER=none)، الحساب بيتفتح على طول
 * ومفيش أي رسالة بتتبعت — فالطالب كان بيستنى إيميل عمره ما هييجي، والصفحة
 * كانت بتقول له «فعّل الإيميل الأول وبعدها سجّل الدخول» وهو أصلًا يقدر يدخل.
 *
 * العلم `email_confirmation` جاي من `GET /api/features`، والدالة دي نقيّة عشان
 * تتختبر لوحدها من غير متصفح.
 */

/** الحساب شغال فورًا ومفيش رسالة تأكيد جاية. */
export const REGISTER_WORKING_NOW =
  'الحساب اتعمل وبقى شغال من دلوقتي — سجّل دخول على طول، مفيش رسالة تأكيد محتاجة.';

/** رسالة السيرفر الافتراضية لما التأكيد متظبط فعلًا. */
export const REGISTER_NEEDS_CONFIRM =
  'لو الإيميل ده مش مستخدم قبل كده، اتعمل حسابك وهيوصلك إيميل تأكيد. فعّل الإيميل الأول وبعدها سجّل الدخول.';

/** سطر تحت عنوان «إنشاء حساب». */
export const REGISTER_INTRO_WITH_CONFIRM =
  'الحساب مجاني بالكامل، ومحتاج بس بريدك الجامعي — وهيوصلك إيميل تأكيد قبل ما تقدر تدخل.';

export const REGISTER_INTRO_WORKING_NOW =
  'الحساب مجاني بالكامل — اعمله وابدأ التدريب على طول، من غير أي تفعيل.';

/**
 * الرسالة اللي تتعرض بعد ما التسجيل ينجح.
 *
 * @param {{needsEmailConfirmation?:boolean,emailConfirmation?:boolean|null,message?:string}} opts
 *   needsEmailConfirmation: الواجهة مفيهاش جلسة بعد الرد (يعني محتاج خطوة زيادة)
 *   emailConfirmation: علم /api/features — false معناها السيرفر مش بيبعت رسائل
 *   message: نص السيرفر، لو موجود بنستخدمه لما التأكيد متظبط
 * @returns {string|null} null معناها مفيش رسالة تتقال (الحساب دخل على طول)
 */
export function registerNotice({ needsEmailConfirmation, emailConfirmation, message } = {}) {
  if (!needsEmailConfirmation) return null;
  if (emailConfirmation === false) return REGISTER_WORKING_NOW;
  return message || REGISTER_NEEDS_CONFIRM;
}

/** هل نوري للطالب زرار «ابعتلي رسالة تأكيد تانية»؟ */
export function showResendConfirmation({ emailConfirmation } = {}) {
  return emailConfirmation !== false;
}

/** سطر تحت عنوان «إنشاء حساب» حسب إعداد السيرفر. */
export function registerIntro({ emailConfirmation } = {}) {
  return emailConfirmation === false ? REGISTER_INTRO_WORKING_NOW : REGISTER_INTRO_WITH_CONFIRM;
}
