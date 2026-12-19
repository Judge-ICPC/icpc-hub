/**
 * تركيب الـ Express app — ترتيب الميدلوير هو الأمان نفسه، فمكتوب بالتعليقات.
 */
import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import { config, isProd } from './config.js';
import { log, newRequestId } from './lib/logger.js';
import { globalLimiter } from './lib/rateLimit.js';
import { errorHandler, notFoundHandler } from './lib/errors.js';
import { optionalAuth } from './lib/auth.js';
import { clientIp } from './lib/sanitize.js';
import { requestPath } from './lib/requestPath.js';
import { markNoStore, noStoreForUsers } from './lib/cache.js';
import { authRouter } from './routes/auth.js';
import { problemsRouter } from './routes/problems.js';
import { submissionsRouter } from './routes/submissions.js';
import { contestsRouter } from './routes/contests.js';
import { contestFeedRouter } from './routes/contestFeed.js';
import { teamsRouter } from './routes/teams.js';
import { duelsRouter } from './routes/duels.js';
import { teamContestsRouter } from './routes/teamContests.js';
import { reviewsRouter } from './routes/reviews.js';
import { communityRouter } from './routes/community.js';
import { featuresRouter } from './routes/features.js';
import { statsRouter } from './routes/stats.js';
import { leaderboardRouter } from './routes/leaderboard.js';
import { usersRouter } from './routes/users.js';
import { healthRouter } from './routes/health.js';
import { resourcesRouter } from './routes/resources.js';
import { graphRouter } from './routes/graph.js';
import { metricsMiddleware } from './lib/metricsMiddleware.js';
import { adminRouter } from './routes/admin.js';
import { internalRouter } from './routes/internal.js';
import { analysisRouter } from './routes/analysis.js';
import { codeforcesRouter, codeforcesOfficialRouter } from './routes/codeforces.js';
import { relayRouter } from './routes/relay.js';

/**
 * الميثودز المسموحة في CORS. لازم تشمل كل ميثود بيستخدمها العميل فعلاً،
 * وإلا المتصفح بيمنع الـ preflight وبيبان للمستخدم كأن الـ API مش موجود.
 * PUT كان ناقص، وده اللي كان بيكسر «تعديل» المسابقة في لوحة الإدارة
 * (PUT /api/admin/contests/:id/problems).
 */
export const CORS_METHODS = ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'];

/**
 * أقصى حجم لجسم الطلب. 100kb: أكبر من حد الكود (64KB) بهوامش آمنة، وأصغر
 * من أي جسم مشروع تاني — أي جسم أكبر من كده هجوم تخزين/إنهاك مش طلب حقيقي.
 */
export const JSON_BODY_LIMIT = '100kb';

/**
 * هيدرز التمرير اللي لازم تتشال لما مفيش proxy موثوق (TRUST_PROXY=false).
 * القايمة مقصودة: كل ميدان بيعتمد على `X-Forwarded-For`/`X-Forwarded-Proto`
 * أو `Forwarded` بيتلوّث لو العميل كتبهم بنفسه.
 */
export const FORWARDED_HEADERS = [
  'x-forwarded-for',
  'x-forwarded-proto',
  'x-forwarded-host',
  'x-forwarded-port',
  'x-forwarded-prefix',
  'forwarded',
];

export function createApp({ verifyCredentials, issueSession } = {}) {
  const app = express();
  app.disable('x-powered-by');
  // حقن حدود الإدخال/الخروج للاختبارات بس (شوف lib/passwordCheck.js).
  if (typeof verifyCredentials === 'function') app.locals.verifyCredentials = verifyCredentials;
  if (typeof issueSession === 'function') app.locals.issueSession = issueSession;

  // خلف proxy (Vercel/nginx) — عشان req.ip يبقى IP العميل الحقيقي.
  // القيمة في config.TRUST_PROXY: عدد الهوبات (رقم) أو قايمة CIDR موثوقة.
  // لو false، Express بيرمي x-forwarded-for و req.ip = عنوان الـ peer،
  // وده الافتراضي الآمن (مفيش هيدر من العميل بيغيّر هويته).
  if (config.TRUST_PROXY !== false) app.set('trust proxy', config.TRUST_PROXY);

  // ---------------------------------------------------------------------------
  // 0) request id من أول لحظة: أخطاء جسم الطلب (JSON مكسور، طلب كبير) بتحصل
  //    قبل أي route، ولازم الرد بتاعها يبقى فيه request_id زي أي رد تاني.
  // ---------------------------------------------------------------------------
  app.use((req, res, next) => {
    req.id = newRequestId();
    res.setHeader('x-request-id', req.id);
    next();
  });

  // ---------------------------------------------------------------------------
  // 1) رؤوس الحماية. الـ API بيرجّع JSON بس، فـ CSP بيقفل كل حاجة:
  //    لو حصل XSS في أي مكان، مفيش سكربت هيتنفذ ولا iframe هيفتح.
  // ---------------------------------------------------------------------------
  app.use(
    helmet({
      contentSecurityPolicy: {
        useDefaults: false,
        directives: {
          'default-src': ["'none'"],
          'frame-ancestors': ["'none'"],
          'base-uri': ["'none'"],
          'form-action': ["'none'"],
          'sandbox': [],
        },
      },
      hsts: { maxAge: 31536000, includeSubDomains: true, preload: true },
      frameguard: { action: 'deny' },
      noSniff: true,
      referrerPolicy: { policy: 'no-referrer' },
      crossOriginResourcePolicy: { policy: 'same-site' },
      crossOriginOpenerPolicy: { policy: 'same-origin' },
    }),
  );

  // ---------------------------------------------------------------------------
  // 2) هيدرز التمرير (X-Forwarded-*) — قاعدة الثقة الوحيدة.
  //
  // لو TRUST_PROXY=false، مفيش proxy موثوق: أي قيمة في الهيدرز دي كتبها
  // العميل، فبتتشال من الطلب قبل أي كود بيقراها. من غير كده:
  //   • بوّابة HTTPS تحت كانت بتقبل X-Forwarded-Proto: https من عميل مباشر
  //     على HTTP، يعني شرط «HTTPS إجباري» بيتخطّى بهيدر.
  //   • اللوج وسجل التحقيق كانوا بيتلوّثوا بعناوين من عند العميل.
  // لما TRUST_PROXY متظبط، Express نفسه بيتولى الهيدرز دي (req.ip / req.secure)
  // وبيتأكد إن الـ peer ضمن الـ proxy الموثوق قبل ما يقراها.
  // ---------------------------------------------------------------------------
  if (config.TRUST_PROXY === false) {
    app.use((req, _res, next) => {
      for (const header of FORWARDED_HEADERS) delete req.headers[header];
      next();
    });
  }

  // ---------------------------------------------------------------------------
  // 3) HTTPS إجباري في الإنتاج (المنصة بتنهي TLS، إحنا بنرفض أي طلب غير مشفّر)
  // req.secure بيعتمد على trust proxy: لو مفيش proxy موثوق، الهيدر اتشال
  // فوق فالقيمة دي بتبقى مبنية على اتصال فعلي مش على هيدر.
  // ---------------------------------------------------------------------------
  if (isProd) {
    app.use((req, res, next) => {
      if (req.secure) return next();
      res.status(400).json({ error: { code: 'https_required', message: 'الطلبات لازم تكون على HTTPS' } });
    });
  }

  // ---------------------------------------------------------------------------
  // 4) CORS: الدومين بتاع الواجهة بس. مفيش * ولا credentials.
  // ---------------------------------------------------------------------------
  app.use(
    cors({
      origin(origin, callback) {
        if (!origin) return callback(null, true); // curl / server-to-server
        if (config.ALLOWED_ORIGINS.includes(origin)) return callback(null, true);
        log.warn('cors.blocked', { origin });
        return callback(null, false);
      },
      methods: CORS_METHODS,
      allowedHeaders: ['authorization', 'content-type'],
      credentials: false,
      maxAge: 600,
    }),
  );

  // ---------------------------------------------------------------------------
  // 5) جسم الطلب: حد صريح (100KB) — أكبر من حد الكود (64KB) بهوامش، وأصغر
  //    من أي جسم مشروع تاني.
  //
  //    مفيش express.urlencoded ومفيش multipart: الـ API بياخد JSON بس،
  //    فتحليل فورم/مولتي بارت كان هيدخّل مساحات إدخال مش مستخدمة (باراميتر
  //    pollution، أجسام أكبر، وبارسرات زيادة) من غير أي فايدة.
  //    أي content-type غير JSON بيترفض قبل ما يوصل لأي route.
  // ---------------------------------------------------------------------------
  app.use((req, res, next) => {
    if (['POST', 'PATCH', 'PUT'].includes(req.method)) {
      const type = req.get('content-type') || '';
      if (!type.includes('application/json')) {
        return res.status(415).json({
          error: { code: 'unsupported_media_type', message: 'لازم application/json' },
        });
      }
    }
    next();
  });
  app.use(express.json({ limit: JSON_BODY_LIMIT, strict: true }));

  // ---------------------------------------------------------------------------
  // 6) access log (من غير أي كود أو توكن) — الـ request id اتحدد في 0)
  // ---------------------------------------------------------------------------
  app.use((req, res, next) => {
    const started = Date.now();
    res.on('finish', () => {
      log.info('http.request', {
        request_id: req.id,
        method: req.method,
        // req.path بيتقصّ جوّه الـ router؛ originalUrl هو المسار الكامل.
        path: requestPath(req),
        status: res.statusCode,
        duration_ms: Date.now() - started,
        ip: clientIp(req),
        user_id: req.user?.id,
      });
    });
    next();
  });

  // ---------------------------------------------------------------------------
  // 7) حد عام لكل IP على /api بس
  // (بيتركّب قبل optionalAuth، فالمفتاح هنا IP بس، مش المستخدم)
  //
  // ليه /api بس مش كل الطلبات؟ قبل كده كان على الـ app كله، فـ /healthz
  // كان بيتحسب من نفس خانة الـ IP — فحص صحة بيتكرر كل ثانية من المراقبة
  // كان بيستهلك حصة المستخدم الحقيقي اللي على نفس الـ NAT، وأي رد 429 على
  // /healthz بيتقرأ كأن السيرفر واقع. الفحص الصحي مش مسار عام، ومالوش لازمة
  // يشارك حصة المستخدمين.
  // ---------------------------------------------------------------------------
  app.use('/api', globalLimiter);

  // هوية اختيارية: لو فيه توكن بنعرفه (عشان الـ log والـ solved flags)،
  // ولو مفيش بنكمل كزائر. المسارات اللي بتحتاج دخول بتستخدم requireAuth.
  app.use(optionalAuth);

  // ردود المستخدمين المسجّلين مايتخزنوش في أي كاش (شوف lib/cache.js).
  app.use(noStoreForUsers);

  // كل مسارات المصادقة (فيها توكنات وجلسات) no-store دايمًا، حتى للزائر.
  app.use('/api/auth', (_req, res, next) => {
    markNoStore(res);
    next();
  });

  // ---------------------------------------------------------------------------
  // 8) المسارات
  // ---------------------------------------------------------------------------
  app.use(metricsMiddleware);
  app.use('/healthz', healthRouter);
  app.use('/api/features', featuresRouter);
  app.use('/api/stats', statsRouter);
  app.use('/api/resources', resourcesRouter);
  app.use('/api/cf', codeforcesRouter);
app.use('/api/codeforces', codeforcesOfficialRouter);
  app.use('/api/graph', graphRouter);
  app.use('/api/auth', authRouter);
  app.use('/api/problems', problemsRouter);
  app.use('/api/submissions', submissionsRouter);
  app.use('/api/contests', contestFeedRouter);
  app.use('/api/contests', contestsRouter);
  // تحليل المهارات: /api/contests/:slug/analysis و /api/me/skill-map
  app.use('/api', analysisRouter);
  // وضع الفريق قبل teamsRouter: مساراته /contests مش هيتفسّر كـ /:id.
  app.use('/api/teams', teamContestsRouter);
  app.use('/api/teams', teamsRouter);
  app.use('/api/duels', duelsRouter);
  // وضع 1-PC Relay: جلسات تداول الكيبورد لفريق في مسابقة.
  app.use('/api/relay', relayRouter);
  app.use('/api/reviews', reviewsRouter);
  app.use('/api/community', communityRouter);
  app.use('/api/leaderboard', leaderboardRouter);
  app.use('/api/users', usersRouter);
  // لوحة الإدارة: كل مساراتها أدمن بس (الحماية جوه الراوتر نفسه).
  app.use('/api/admin', adminRouter);
  // مسارات داخلية (كنس التصحيح على serverless) — بتتحمي بتوكن، مش بجلسة.
  app.use('/api/internal', internalRouter);

  app.get('/', (_req, res) => {
    res.json({
      name: 'ICPC Hub API',
      version: '0.1.0',
      endpoints: [
        '/healthz',
        '/api/features',
        '/api/auth',
        '/api/problems',
        '/api/submissions',
        '/api/contests',
        '/api/teams',
        '/api/reviews',
        '/api/leaderboard',
        '/api/leaderboard/public',
        '/api/users/:handle',
      ],
    });
  });

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
