/**
 * ملف كود التسليمة: الامتداد واسم الملف.
 *
 * الطالب بيحتفظ بحله أو يبعته للمدرب، ولحد دلوقتي الكود معروض على الصفحة
 * كنص بس — نسخه يدوي من <pre> بيروح معاه الأرقام والمسافات أحيانًا، ومفيش
 * طريقة تنزيل ملف يفتح في محرر.
 *
 * الدوال نقيّة عشان الاختبار يغطي اللغات والامتدادات من غير متصفح.
 */

const EXTENSIONS = {
  cpp: 'cpp',
  'c++': 'cpp',
  python: 'py',
  py: 'py',
  java: 'java',
  javascript: 'js',
  js: 'js',
  typescript: 'ts',
  go: 'go',
  rust: 'rs',
  c: 'c',
};

export function fileExtension(language) {
  const key = String(language ?? '').trim().toLowerCase();
  return EXTENSIONS[key] ?? 'txt';
}

/** اسم الملف: مسألة + تسليمة، بحروف إنجليزي وأرقام بس (آمن في كل أنظمة الملفات). */
export function submissionFileName({ language, problemSlug, submissionId } = {}) {
  const slug = String(problemSlug ?? 'submission')
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'submission';
  const id = String(submissionId ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '')
    .slice(0, 8);
  return id ? `icpc-${slug}-${id}.${fileExtension(language)}` : `icpc-${slug}.${fileExtension(language)}`;
}
