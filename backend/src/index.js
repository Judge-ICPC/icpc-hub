/**
 * نقطة التشغيل.
 */
// أول سطر: الرصد لازم يتظبط قبل أي حاجة تانية عشان يمسك أخطاء بداية التشغيل.
import { captureServerError, flushMonitoring } from './instrument.js';
import { createApp } from './app.js';
import { config, isProd } from './config.js';
import { log } from './lib/logger.js';
import { durableLimitsEnabled } from './lib/durableStore.js';

const app = createApp();

/**
 * F-02: TRUST_PROXY بالرقم معناه «أثق في كلام آخر N هوبات عن IP العميل».
 * ده آمن بس لو فعلاً فيه proxy بيمسح X-Forwarded-For ويكتب قيمته. لو الـ
 * listener مكشوف مباشرة، العميل بيكتب الهيدر بنفسه وكل حدود المعدل بتتلغى.
 * مش بنمنع التشغيل (قرار النشر مش هنا)، لكن بنرفع تحذير واضح في اللوج عشان
 * الإعداد الغلط يبان بدل ما يفضل صامت.
 */
function trustProxyWarning() {
  if (config.TRUST_PROXY === false) return null;
  return typeof config.TRUST_PROXY === 'number'
    ? `TRUST_PROXY=${config.TRUST_PROXY} بيثق في X-Forwarded-For — لازم proxy بيمسحه ويكتبه، والـ listener مايكونش مكشوف.`
    : `TRUST_PROXY=${config.TRUST_PROXY.join(',')} — تأكد إن العناوين دي هي proxies فعلية فقط.`;
}

/**
 * عدّادات حدود المعدل وقفل الدخول: لو التخزين الدائم مطفي في الإنتاج، كل
 * نسخة على Vercel بتحسب لوحدها — يعني الحد بيتضاعف بعدد النسخ وقفل الدخول
 * ما بيثبتش. مبنمنعش التشغيل (الموقع لازم يفضل شغال)، لكن بنرفع تحذير واضح
 * عشان الإعداد الغلط مايفضلش صامت.
 */
function limitsStoreWarning() {
  if (!isProd || durableLimitsEnabled()) return null;
  return 'RATE_LIMIT_STORE مش db في الإنتاج — حدود المعدل وقفل الدخول بيتخزنوا في ذاكرة كل نسخة لوحدها.';
}

const listenArgs = [config.PORT];
if (config.HOST) listenArgs.push(config.HOST);

const server = app.listen(...listenArgs, () => {
  log.info('server.started', {
    port: config.PORT,
    env: config.NODE_ENV,
    judge_backend: config.JUDGE_BACKEND,
    judge_service: config.JUDGE_SERVICE_URL,
    piston_fallback: config.JUDGE_FALLBACK_TO_PISTON,
    allowed_origins: config.ALLOWED_ORIGINS,
    rate_limit_submissions: `${config.SUBMISSION_RATE_LIMIT}/${config.SUBMISSION_RATE_WINDOW_MS}ms`,
    login_attempts: config.LOGIN_MAX_ATTEMPTS,
  });
  const proxyWarning = trustProxyWarning();
  if (proxyWarning) log.warn('config.trust_proxy_used', { detail: proxyWarning });
  const limitsWarning = limitsStoreWarning();
  if (limitsWarning) log.warn('config.rate_limit_store_memory', { detail: limitsWarning });
  if (!isProd) {
    const host = config.HOST || 'localhost';
    console.log(`\n  ICPC Hub API → http://${host}:${config.PORT}\n  health → http://${host}:${config.PORT}/healthz\n`);
  }
});

// إقفال نظيف: بنسيب الطلبات الجارية تخلص بدل ما نقطعها
for (const signal of ['SIGTERM', 'SIGINT']) {
  process.on(signal, () => {
    log.info('server.stopping', { signal });
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 8000).unref();
  });
}

process.on('unhandledRejection', (reason) => {
  log.error('process.unhandled_rejection', { error: String(reason) });
  captureServerError(reason instanceof Error ? reason : new Error(String(reason)), {
    code: 'unhandled_rejection',
  });
});
process.on('uncaughtException', async (err) => {
  log.error('process.uncaught_exception', { error: String(err?.message ?? err) });
  captureServerError(err, { code: 'uncaught_exception' });
  // بنستنى آخر حدث يوصل Sentry قبل الخروج، وإلا العملية بتقفل والحدث بيضيع
  await flushMonitoring(2000);
  process.exit(1);
});
