/**
 * المسار الكامل للطلب زي ما العميل بعته — من غير query string.
 *
 * ليه مش `req.path`: Express بيعدّل `req.url` جوّه كل router مركّب (بيشيل
 * البادئة زي `/api/auth`)، والـ access log بيتملى في `res.on('finish')` —
 * فالطلب اللي بيرد من جوّه الراوتر (يعني كل الطلبات الناجحة تقريبًا) كان
 * بيتسجل بمسار مقطوع: `/login` بدل `/api/auth/login`، و`/:id` بدل
 * `/api/teams/:id`. الطلبات اللي بتفشل بتتسجل صح لأن الرد بيطلع من
 * error handler برّه الراوتر (وساعتها `req.url` رجع لأصله) — فاللوج كان
 * بيوصف نفس المسار بشكلين مختلفين حسب النتيجة.
 *
 * `req.originalUrl` مابيتغيّرش أبدًا، فهو المصدر الصح.
 */
export function requestPath(req) {
  const raw = String(req?.originalUrl ?? req?.url ?? '');
  const query = raw.indexOf('?');
  return query === -1 ? raw : raw.slice(0, query);
}
