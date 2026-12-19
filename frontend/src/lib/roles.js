/**
 * الأدوار في الواجهة: التسمية والمسار اللي كل دور بيروحه بعد الدخول.
 *
 * الملف ده من غير JSX عشان الاختبارات تستورده مباشرة.
 */
import { workspaceHomeFor } from './safeNext.js';
export const ROLES = ['student', 'coach', 'admin'];

export const ROLE_LABELS = {
  admin: 'أدمن',
  coach: 'مدرب',
  student: 'طالب',
};

/** اسم الدور للعرض. أي دور غير معروف بيظهر كطالب (الأكثر أمانًا). */
export function roleLabel(role) {
  return ROLE_LABELS[role] ?? ROLE_LABELS.student;
}

export function isAdmin(role) {
  return role === 'admin';
}

/**
 * فين يروح المستخدم بعد تسجيل الدخول: الصفحة الرئيسية للعمل لكل دور
 * (نفس workspaceHomeFor المستعمل في روابط «لوحة التحكم»): الأدمن /admin،
 * المدرب /coach، والطالب بنك المسائل /problems. الملف الشخصي (/profile)
 * وجهة جانبية من التنقّل مش نقطة الهبوط الافتراضية.
 */
export function landingPathFor(role) {
  return workspaceHomeFor(role);
}

/**
 * فين الطالب الجديد يروح بعد التسجيل.
 *
 * بعد التسجيل كان بيتبعت على ملفه الشخصي: صفحة أرقامها كلها أصفار (صفر
 * مسائل، صفر تسليمات) ومفيش فيها أي خطوة جاية. صفحة «ابدأ من هنا» هي اللي
 * بتختار المستوى وتطلّع أول ٣ مسائل، فدي البداية الصح لحساب لسه اتعمل.
 * الأدوار التانية بتفضل على مسارها المعتاد.
 */
export function afterRegisterPath(role) {
  if (isAdmin(role)) return '/admin';
  if (role === 'coach') return '/coach';
  return '/start';
}
