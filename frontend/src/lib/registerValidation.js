/**
 * التحقق من نموذج إنشاء الحساب قبل ما نبعته للسيرفر.
 *
 * ليه مش سايبينه لخصائص الـHTML (`pattern`, `minLength`, `required`)؟ لأن
 * رسايلها بتيجي من المتصفح بلغة المتصفح، مش لغة الموقع: طالب عربي بيكتب
 * handle فيه شرطة كان بيشوف "Please match the requested format" إنجليزي
 * وسط صفحة عربية (شوفناه على المنصة). الدالة دي بترجّع نص عربي من قاموس
 * الموقع، والواجهة بتعرضه في نفس مكان باقي الأخطاء.
 *
 * الدالة نقيّة: مدخلات بس ومخرجات بس، عشان تتختبر من غير متصفح.
 */

export const HANDLE_RE = /^[a-z0-9_]{3,32}$/;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export const MIN_PASSWORD = 10;

/**
 * @param {{name?:string, handle?:string, email?:string, password?:string, role?:string}} form
 * @returns {string|null} رسالة الخطأ (مفتاح عربي في القاموس) أو null لو كله تمام
 */
export function validateRegisterForm({ name = '', handle = '', email = '', password = '' } = {}) {
  if (!String(name).trim()) return 'اكتب اسمك بالكامل';
  if (String(name).trim().length < 2) return 'الاسم قصير أوي — اكتب اسمك زي ما تحب يظهر';

  // الـhandle اختياري: لو فاضي السيرفر بيولّد واحد تلقائيًا،
  // بس لو اتكتب لازم يطابق النمط (نفس قاعدة السيرفر بالظبط).
  const h = String(handle).trim();
  if (h && !HANDLE_RE.test(h)) {
    return 'اسم المستخدم لازم حروف إنجليزي صغيرة أو أرقام أو _، من ٣ لـ ٣٢ حرف';
  }

  const mail = String(email).trim();
  if (!mail) return 'اكتب بريدك الإلكتروني';
  if (!EMAIL_RE.test(mail)) return 'صيغة البريد الإلكتروني مش صحيحة';

  const pass = String(password);
  if (!pass) return 'اختار كلمة مرور';
  if (pass.length < MIN_PASSWORD) return 'كلمة مرورك قصيرة — لازم ١٠ حروف على الأقل';

  return null;
}

/**
 * حقول الدخول: مع `noValidate` على الفورم، المتصفح مش هيمنع طلب فاضي،
 * فلازم نمنعه إحنا برسالة مفهومة بدل ما نضرب الـAPI ونرجع «الإيميل أو
 * الباسورد غلط» على حقول فاضية أصلًا.
 */
export function validateLoginForm({ email = '', password = '' } = {}) {
  if (!String(email).trim() || !String(password)) return 'اكتب بريدك وكلمة المرور';
  return null;
}
