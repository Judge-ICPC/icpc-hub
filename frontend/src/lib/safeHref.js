/**
 * مدقّق روابط خارجي: بيسمح بـ http/https/mailto والمسارات النسبية بس،
 * وأي حاجة تانية (javascript:, data:, vbscript:, بروتوكولات غريبة، أو
 * قيم فيها مسافات/كنترول في الأول) بترجع للـ fallback.
 *
 * السبب: روابط جاية من السيرفر أو API خارجي (نتائج بحث، روابط مسائل
 * Codeforces) بتتحط في href مباشرة — لو القيمة `javascript:...` هتتنفذ
 * عند الضغط. السيرفر بيفلتر أصلًا، وده دفاع بعمق تاني على العميل.
 * ملحوظة: الـbookmarklet في Tools مقصود يكون `javascript:` فمش بيعدي هنا.
 */
export function safeHref(url, fallback = '#') {
  if (typeof url !== 'string') return fallback;
  const trimmed = url.trim();
  if (!trimmed) return fallback;
  // المتصفحات بتشيل مسافات وحروف كنترول من أول الرابط قبل التنفيذ —
  // فبنفس المنطق: أي حروف كنترول/مسافة في أول 32 حرف = مرفوض.
  if (/[\u0000-\u0020]/.test(trimmed.slice(0, 32))) return fallback;
  if (/^(https?:\/\/|mailto:)/i.test(trimmed)) return trimmed;
  // `//host` بروتوكول-نسبي بيروح لهوست خارجي — مرفوض هنا
  if (trimmed.startsWith('//')) return fallback;
  if (trimmed.startsWith('/') || trimmed.startsWith('#')) return trimmed;
  return fallback;
}
