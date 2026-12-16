# الأمان — من التهديد إلى الكود والاختبار (ICPC Hub V2)

كل بند في مراجعة الأمان مربوط مباشرة بالملف والاختبار الفعلي في **ICPC Hub V2**:
**تهديد ← حماية ← المكان في الكود والاختبار**.

---

## 1) عزل تنفيذ الكود (أخطر نقطة)

| التهديد | الحماية | المكان |
| --- | --- | --- |
| كود الطالب يوصل للسيرفر | حاوية Docker جديدة لكل تسليم وتُزال فورًا (أو عزل Judge0 CE) | `security/server.mjs` → `dockerArgs()` |
| الكود يتصل بالإنترنت | `--network none` | `security/server.mjs` |
| الكود يقرأ ملفات المضيف | `--read-only` + `--tmpfs /tmp` فقط | `security/server.mjs` |
| تصعيد صلاحيات لـ root | `--cap-drop ALL` + `no-new-privileges` + تشغيل `--user 65534:65534` | `security/dockerArgs.mjs` · `security/runner.py` |
| تزوير نتيجة التصحيح على stdout | توقيع HMAC-SHA256 لكل job مع `PR_SET_DUMPABLE=0` وقبول مع exit code = 0 فقط | `security/verify.mjs` · `security/server.mjs` |
| تسليم بلا نهاية أو استهلاك الموارد | `JUDGE_MAX_TOTAL_MS` + `--memory` + `--cpus 0.5` + `--pids-limit 64` + `RLIMIT_FSIZE` 8MB | `security/runner.py` · `security/server.mjs` |
| إرسال تستات مخفية لخدمة عامة بالخطأ | Fallback لـ Piston/Judge0 مقفول افتراضيًا ويتطلب تفعيلًا صريحًا + ميزانية طلبات (`JUDGE0_MAX_CALLS`, `PISTON_MAX_CALLS`) | `backend/src/judge/policy.js` · `backend/src/config.js` |

---

## 2) المصادقة والصلاحيات (Neon Postgres + JWT + OAuth 2.0)

| التهديد | الحماية | المكان |
| --- | --- | --- |
| تخزين كلمات المرور أو تسرّبها | تشفير بـ `scrypt` + ملح عشوائي 16 بايت + مقارنة `timingSafeEqual` | `backend/src/lib/authService.js` |
| تزوير التوكن أو استخدام توكن منتهي | JWT HS256 قصير العمر (ساعة) مُتحقَّق في `requireAuth` مع جلب الدور الفعلي من `public.users` | `backend/src/lib/auth.js` · `authService.js` |
| سباق إعادة استخدام Refresh Token | تدوير ذري بـ `UPDATE public.refresh_tokens SET revoked_at = now() ... RETURNING id, user_id` (طلب واحد فقط ينجح) | `backend/src/lib/authService.js` → `refreshSession()` · `backend/test/auth-service.test.mjs` |
| تسجيل الدخول الاجتماعي (Google / GitHub) | تبادل OAuth على الخادم، كود مؤقت قصير العمر، وجدول `public.oauth_identities` (`0014_oauth_identities.sql`) | `backend/src/routes/auth.js` · `backend/test/oauth.test.mjs` |
| IDOR (`/api/submissions/:id` أو مسابقة خاصة) | فحص الملكية/المدرب/الأدمن وإرجاع `404` بدل `403` لعدم كشف وجود الصف | `backend/src/routes/submissions.js` · `lib/contestAccess.js` |
| تصعيد الدور أثناء التسجيل أو التعديل | التسجيل يكتب `student` دائمًا، والمدرب/الأدمن لا يتجاوز صلاحياته عبر مدخلات العميل | `backend/src/lib/validate.js` · `routes/auth.js` |
| قراءة الحل المرجعي أو تسريب شروحات مسابقة جارية | الحل المرجعي يتطلب `accepted`، والشروحات والتسليم للمسابقات الجارية أو المغلقة تُحجب (`loadSealedProblemIds`) | `backend/src/lib/contestSeal.js` · `routes/problems.js` |
| ربط حساب Codeforces لشخص آخر | تحدّي `HMAC-SHA256` قصير عبر الملف الشخصي الحي على Codeforces بدون كلمة مرور | `backend/src/lib/cfAuth.js` · `routes/codeforces.js` |

---

## 3) حماية المدخلات والحقن (SQLi · XSS · Prompt Injection · Uploads)

| التهديد | الحماية | المكان |
| --- | --- | --- |
| SQL Injection | استعلامات `pg` المُعمّاة (`$1, $2…`) + regex `IDENT` لأسماء الجداول والأعمدة + القائمة البيضاء لعامل `is` في `.or()` (`null`, `true`, `false` فقط) | `backend/src/lib/db.js` · `backend/test/db.test.mjs` |
| XSS وتعديل الصيغ | React escaping + CSP صارم في `frontend/vercel.json` و`default-src 'none'` في الـ API + `zod` strict validation | `backend/src/app.js` · `frontend/vercel.json` · `lib/validate.js` |
| Stored XSS عبر الصور الشخصية (Avatar) | قبول PNG / JPEG / WebP فقط (`50KB`) مع فحص `magic bytes` الحقيقية ورفض `SVG`/`HTML`/`GIF`؛ الروابط محصورة في HTTPS لمضيفَي Google وGitHub | `backend/src/lib/avatar.js` · `backend/test/avatar.test.mjs` |
| Prompt Injection في AI Coach | فصل التعليمات في `system_instruction` (Gemini) / `system` (Groq)، تغليف بيانات وكود الطالب داخل `<student_submission_json>` كـ JSON مع تعليمات صريحة بتجاهل أي أوامر داخله، قص الكود عند 12,000 حرف، وإرسال مفتاح Gemini في هيدر `x-goog-api-key` لا في الرابط | `backend/src/lib/coach.js` · `backend/test/coach.test.mjs` |
| تسرّب مفاتيح Codeforces Studio | المفاتيح تُرسل في JSON body فقط (مرفوضة في query string)، مع `Cache-Control: no-store`، ولا تُحفظ في DB أو Logs | `backend/src/routes/codeforces.js` |
| مدخلات ضخمة أو محارف تحكم | `express.json({ limit: '96kb', strict: true })` + `MAX_CODE_BYTES=65536` + رفض `\u0000` | `backend/src/app.js` · `lib/sanitize.js` |

---

## 4) حدود الاستخدام الدائمة (Durable DB Rate Limiting — `0011_durable_rate_limits.sql`)

كل الحدود تُخزّن في جدول `rate_limit_hits` في Neon Postgres عبر `DbStore` في `backend/src/lib/rateLimit.js` لضمان الاتساق بين دوال Vercel Serverless (مع العودة للذاكرة لو تعذّر الاتصال):

| Limiter | الحد والمفتاح | الهدف |
| --- | --- | --- |
| `globalLimiter` | 120 طلب / دقيقة لكل IP | حماية عامة ضد الإغراق |
| `loginIpLimiter` + Email Throttle | قفل بعد 5 محاولات فاشلة + تأخير تدريجي على الإيميل | منع تخمين كلمات المرور الموزع |
| `registerLimiter` · `refreshLimiter` | 5 حسابات / ساعة لكل IP · 120 تجديد / 15 دقيقة لكل IP | منع التسجيل الوهمي وضرب التجديد |
| `submissionLimiter` · `recheckLimiter` | 10 تسليمات / دقيقة · 20 فحص / دقيقة لكل مستخدم | حماية طابور الـ Judge |
| `coachLimiter` | 15 طلب / 15 دقيقة لكل مستخدم | حماية حصص ومفاتيح Gemini / Groq |
| `resourcesLimiter` | 20 طلب / 15 دقيقة لكل IP | حماية حصص SerpApi / Browserless |
| `cfLimiter` | 30 طلب / 15 دقيقة لكل IP | حماية بروكسي Codeforces API |
| `reviewLimiter` · `teamActionLimiter` | 20 مراجعة / ساعة · 15 عملية فريق أو ملف شخصي / ساعة | منع إغراق المراجعات والفرق وتعديلات الحساب |

---

## 5) رؤوس الحماية، TLS، CORS، وسياسة الكاش

- **اتصال Neon Postgres مشفّر (`backend/src/lib/db.js`)**: تفعيل التحقق الكامل من شهادة TLS (`ssl: { rejectUnauthorized: true }`) لكل روابط `sslmode=require` أو `neon.tech`.
- **رؤوس الـ API (`backend/src/app.js`)**:
  - `Content-Security-Policy`: `default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'; sandbox`.
  - `Strict-Transport-Security`: سنة كاملة مع `includeSubDomains` و`preload`.
  - `X-Frame-Options: DENY` · `X-Content-Type-Options: nosniff` · `Referrer-Policy: no-referrer` · رفض HTTP غير المشفر في الإنتاج.
  - **CORS صارم**: النطاقات المسموحة بالاسم في `ALLOWED_ORIGINS` فقط (ممنوع `*` أو `localhost` في الإنتاج)، والميثودز `GET, POST, PATCH, PUT, DELETE, OPTIONS`.
- **رؤوس الواجهة (`frontend/vercel.json`)**:
  - CSP مضيّق: `connect-src 'self' https://icpc-hub-api-tan.vercel.app https://codeforces.com https://*.ingest.us.sentry.io` و`img-src` مقيد بنطاقات الصور الموثوقة، مع `frame-ancestors 'none'` و`X-Frame-Options: DENY`.
- **سياسة الكاش (`backend/src/lib/cache.js`)**:
  - أي رد لمستخدم مسجّل أو تحت `/api/auth/*` أو `/api/cf/auth-studio` يخرج بـ `Cache-Control: no-store, no-cache, must-revalidate, private` مع `Vary: Authorization, Origin`.
  - ردود `429` تتضمن هيدر `Retry-After` قياسي.

---

## 6) الأسرار وسلسلة التوريد

- جميع الأسرار (`DATABASE_URL`, `JWT_SECRET`, OAuth secrets, API keys) في متغيرات بيئة فقط؛ `.env` متجاهل في `.gitignore` و`.env.example` يحتوي الأسماء فقط بدون قيم.
- الخادم ينفّذ `zod.safeParse(process.env)` عند الإقلاع (`backend/src/config.js`) ويرفض التشغيل فورًا لو أي إعداد ناقص أو مخالف لقواعد الإنتاج (`fail fast`).
- اللوجز تمر على `redact()` لإخفاء `password`, `token`, `authorization`, `code` قبل الكتابة، وأحداث الأمان الحرجة تدعم التنبيه الفوري عبر `ALERT_WEBHOOK_URL`.
- فحص التبعيات (`npm audit` في `backend/` و`frontend/`): **0 ثغرات معروفة**، والاعتماديات الأساسية تشمل `express`, `helmet`, `cors`, `express-rate-limit`, `pg`, `zod` (`4.6.7`), و`neo4j-driver`.

---

## 7) سجل التحصين والمراجعات الأمنية

### أ) تحصين ICPC Hub V2 (16 ديسمبر 2026 — JudgeCraft Security Prep)
| # | البند | الإصلاح الفعلي | التحقق والاختبار |
| --- | --- | --- | --- |
| 1 | شهادة TLS لـ Neon | تفعيل `rejectUnauthorized: true` بدل تجاوز التحقق | `backend/src/lib/db.js` |
| 2 | حقن `.or()` في `db.js` | قائمة بيضاء صريحة لعامل `is` (`null`, `true`, `false`) | `backend/test/db.test.mjs` |
| 3 | سباق Refresh Token Rotation | استعلام ذري `UPDATE ... RETURNING` لمنع تكرار التجديد | `backend/test/auth-service.test.mjs` |
| 4 | حدود AI Coach وResources والمراجعات | ربط `coachLimiter` (15/15m) و`resourcesLimiter` (20/15m) و`reviewLimiter` | `backend/test/coach.test.mjs` · `cache-headers.test.mjs` |
| 5 | عزل Prompt Injection ومفتاح Gemini | نقل المفتاح لهيدر `x-goog-api-key` + `system_instruction` + `<student_submission_json>` + حد 12k | `backend/test/coach.test.mjs` |
| 6 | تضييق CSP واستعلامات المسابقات | حصر `connect-src` في `frontend/vercel.json` + إضافة `team_id` و`title_en` وإخفاء شروحات المسابقات الجارية | `frontend/vercel.json` · `backend/src/lib/contestSeal.js` |
| 7 | فحص الصور وCF Zero-Trust | فحص `magic bytes` (PNG/JPEG/WebP، رفض SVG) + توثيق CF بـ `HMAC-SHA256` + `no-store` | `backend/test/avatar.test.mjs` · `cf-auth.test.mjs` |

### ب) مراجعات المرحلة الأولى والثانية (7–9 ديسمبر 2026 — أرشيف موثق)
- فصل مستخدم الطفل داخل حاوية الـ Judge (`65534:65534`) و`PR_SET_DUMPABLE=0` + توقيع HMAC (`backend/test/judge-integrity.test.mjs`).
- إغلاق تصعيد الأدوار والـ IDOR في المسابقات والفرق والمراجعات (`backend/test/contest-access.test.mjs`, `registration.test.mjs`).
- توحيد استخراج IP عبر `req.ip` مع `TRUST_PROXY` (`backend/test/client-ip.test.mjs`).
- تغطية أخطاء JSON الضخم أو المكسور بـ 400/413 بدون تسريب stack traces (`backend/test/errors.test.mjs`, `http-errors.test.mjs`).
- كشف التشابه قبل نشر النتائج (`backend/src/similarity/`) عبر خوارزمية Winnowing k-gram.

---

## 8) حدود معروفة ومصرّح بها

1. لو `NODE_ENV=production` ويعمل التصحيح عبر `JUDGE_BACKEND=judge0` (`ce.judge0.com`) مع `JUDGE0_ALLOW_HIDDEN_TESTS=1` قبل تفعيل الـ VPS، فإن مدخلات الاختبارات تخرج لخادم Judge0 العام؛ البديل الكامل هو تشغيل `security/` أو نسخة Judge0 ذاتية على VPS الفريق.
2. حدود المعدل تعتمد على Neon DB (`RATE_LIMIT_STORE=db`)؛ في حالة انقطاع القاعدة تعود للذاكرة المحلية (`fail open`) حتى لا تتوقف المنصة.
3. داخل حاوية Docker الاختيارية، تقييد ذاكرة قوالب C++ الثقيلة أثناء الترجمة يعتمد على سقف الحاوية، بينما `RLIMIT_AS` و`RLIMIT_FSIZE` يحكمان زمن التنفيذ.
4. للتأكد السريع من حالة الإنتاج والمحلي:
```bash
cd backend && npm test
cd frontend && npm run lint && npm test && npm run build
```
