# المعمارية وتدفقات النظام — ICPC Hub V2

يوضح هذا المستند المعمارية الفعلية لمنصة **ICPC Hub V2** بعد الانتقال الكامل إلى **Neon Postgres 18**، وفصل واجهة الضيوف (`PublicShell`) عن مساحة عمل المتسابق والمدرب (`AppShell`)، وتكامل **Codeforces العميق** ومحرك **Knowledge Graph** الجاهز للربط مع **Memgraph**.

---

## 1. النظرة العامة ومعمارية النظام (V2 Architecture)

```mermaid
graph LR
    subgraph Browser["Frontend — Vercel (React 19 · Vite 8 · Router 7 · Motion 12 · CodeMirror 6)"]
        PUB["PublicShell (/ · /problems · /tools · /cf-postmortem · /leaderboard)"]
        APP["AppShell + RequireAuth (/problem/:id · /contest · /duel · /coach · /skills · /admin)"]
        LIB["Client Lib (api · session · i18n · cfTools · cfTrainingPlan)"]
    end

    subgraph API["API Gateway — Vercel Serverless (Node 20+ · Express 4)"]
        MW["Middleware (helmet · strict CORS · zod strict · DbStore Rate Limits · no-store)"]
        ROUTES["21 Route Modules (auth · problems · submissions · contests · teams · codeforces · analysis · graph · duels · admin)"]
        JUDGEW["Judge Orchestrator (worker.js · inline budget · sweep worker)"]
        COACH["AI Coach (Gemini x-goog-api-key / Groq + Prompt-Injection Isolation)"]
        SIM["Similarity Engine (Winnowing k-gram)"]
    end

    subgraph Data["Data & Knowledge Graph Layer"]
        NEON[("Neon Postgres 18 (pg · TLS Verified · Migrations 0001..0015)")]
        AUTHDB["Custom Auth (scrypt · HS256 JWT · atomic refresh_tokens · oauth_identities · user_cf_links)"]
        GRAPH["Knowledge Graph Store (Neon Cache · optional Memgraph Bolt via neo4j-driver)"]
    end

    subgraph External["Execution & External Integrations"]
        JUDGE["Judge Engine (security Docker Sandbox on VPS / Judge0 CE)"]
        CF["Codeforces API (Public Contests + SHA-512 Auth Studio + Bio Challenge)"]
        OAUTH["OAuth 2.0 Providers (Google · GitHub)"]
        LLM["LLM APIs (Gemini / Groq)"]
    end

    PUB --> LIB
    APP --> LIB
    LIB -->|"HTTPS + Bearer JWT"| MW
    MW --> ROUTES
    ROUTES --> AUTHDB
    AUTHDB --> NEON
    ROUTES -->|"Parameterized SQL ($1..$n)"| NEON
    ROUTES --> GRAPH
    GRAPH --> NEON
    ROUTES --> JUDGEW
    JUDGEW --> JUDGE
    ROUTES --> SIM
    SIM --> NEON
    ROUTES --> CF
    ROUTES --> OAUTH
    ROUTES --> COACH
    COACH --> LLM
```

> **مبدأ عزل الثقة:** الواجهة الأمامية لا تملك أي مفتاح قاعدة بيانات ولا أي اتصال مباشر مع Neon Postgres أو مزودي الذكاء الاصطناعي. كل عملية قراءة أو كتابة تمر عبر Express API (`backend/`) مع تحقق الهوية والصلاحية وتمرير كل القيم عبر استعلامات `pg` المُعمّاة (`$1, $2…`).

---

## 2. تدفق التسليم والتصحيح (`POST /api/submissions`)

```mermaid
sequenceDiagram
    autonumber
    participant S as Competitor (Browser IDE)
    participant A as API (Express + zod + submissionLimiter)
    participant D as Neon Postgres 18
    participant W as Judge Worker (Inline / Sweep)
    participant J as Judge Engine (Judge0 CE / Docker Sandbox)
    participant M as Similarity & Scoring

    S->>A: POST /api/submissions {problem_id, language, code}
    A->>A: Validate JWT (requireAuth) + DbStore limit (10/min) + zod strict
    A->>D: Check published & not sealed (loadSealedProblemIds) + load opened hints
    A->>D: INSERT submission (verdict = pending)
    A-->>S: 202 Accepted {id, verdict: pending}
    A->>W: judgeNow(id, JUDGE_INLINE_BUDGET_MS)
    W->>J: Execute code against problem tests (network disabled)
    J-->>W: {verdict, tests_passed, tests_total, runtime_ms, memory_kb}
    W->>M: Server-side penalty score from audit_log hint_level
    M->>D: UPDATE submission + if accepted run Winnowing similarity check
    loop Poll GET /api/submissions/:id
        S->>A: GET /api/submissions/:id (owner / coach / admin)
        A->>D: Read verdict, points, public sample summary
        A-->>S: JSON verdict + score (hidden I/O never exposed)
    end
```

---

## 3. المصادقة، تدوير الجلسة الذري، و OAuth 2.0

```mermaid
sequenceDiagram
    autonumber
    participant U as User (Browser)
    participant A as API (/api/auth)
    participant D as Neon Postgres (users · refresh_tokens · oauth_identities)
    participant O as Google / GitHub OAuth

    alt Email + Password Login
        U->>A: POST /api/auth/login {email, password}
        A->>D: Lookup user + check IP & email throttles
        A->>A: timingSafeEqual(scrypt(password, salt), storedHash)
        A->>D: INSERT sha256(refresh_token)
        A-->>U: 200 {access_token (1h HS256 JWT), refresh_token} (Cache-Control: no-store)
    else OAuth 2.0 Flow
        U->>A: GET /api/auth/oauth/:provider
        A-->>U: 302 Redirect to Google/GitHub consent screen
        O-->>A: Callback with authorization code
        A->>O: Server-side token exchange + verified profile fetch
        A->>D: Upsert public.users + public.oauth_identities + issue temp code
        U->>A: POST /api/auth/oauth/exchange {code}
        A-->>U: 200 {access_token, refresh_token}
    end

    Note over U,D: Atomic Refresh Token Rotation (race-safe)
    U->>A: POST /api/auth/refresh {refresh_token}
    A->>D: UPDATE refresh_tokens SET revoked_at = now() WHERE token_hash = $1 AND revoked_at IS NULL RETURNING id, user_id
    A-->>U: New access_token + rotated refresh_token (second concurrent caller gets 401)
```

---

## 4. تكامل Codeforces العميق وربط الحساب (Zero-Trust)

```mermaid
sequenceDiagram
    autonumber
    participant U as User (/tools or /cf-postmortem)
    participant A as API (/api/cf)
    participant CF as Codeforces Official API
    participant D as Neon Postgres (user_cf_links · problems)

    alt Zero-Trust Handle Verification
        U->>A: POST /api/cf/verify/start {handle}
        A-->>U: HMAC-SHA256 short challenge code + signed token
        Note over U: User puts challenge code in Codeforces First Name / Organization
        U->>A: POST /api/cf/verify/complete {handle, token}
        A->>CF: Fetch user.info (live profile check)
        A->>D: Upsert public.user_cf_links (verified handle + rating + avatar)
        A-->>U: 200 Verified CF Profile Linked
    else Authenticated CF Studio (SHA-512)
        U->>A: POST /api/cf/auth-studio {apiKey, apiSecret, action} (JSON body only)
        A->>A: Sign apiSig with SHA-512 per Codeforces spec + mark Cache-Control no-store
        A->>CF: Signed request (Gym / Mashups / Friends / Private Standings)
        A-->>U: Fresh response (keys never stored in DB or logs)
    else Post-Mortem & Bank DNA Bridge
        U->>A: GET /api/cf/postmortem or GET /api/cf/dna
        A->>CF: Pull contest submissions / user history
        A->>D: Match weak tags to un-solved non-sealed problems in bank
        A-->>U: ICPC +20 penalty timeline, What-If simulator, and 4-6 problem training plan
    end
```

---

## 5. طوبولوجيا النشر (Deployment Topology)

| المكون | الاستضافة الفعلية | الملاحظات |
| --- | --- | --- |
| **الواجهة الأمامية (`frontend/`)** | Vercel (`https://icpc-hub.vercel.app`) | `frontend/vercel.json` يفعّل SPA rewrites ورؤوس CSP صريحة (`connect-src` مقيد على الـ API وCodeforces وSentry) و`X-Frame-Options: DENY` وPWA offline caching |
| **الـ API (`backend/`)** | Northflank Always-On Docker (`https://p01--icpc-hub-api--ycqzd97pn9fs.code.run`, بديل احتياطي `icpc-hub-api-tan.vercel.app`) | حاوية `backend/Dockerfile` (`node:22-alpine`) بنقطة الدخول `backend/src/index.js` وطابور تصحيح حي و`TRUST_PROXY=1` وحدود معدل مخزنة في Postgres (`DbStore`) |
| **قاعدة البيانات (`backend/neon/`)** | Neon Postgres 18 | 11 ملف ميجريشن (`0001_schema.sql` .. `0015_user_cf_links.sql`) واتصال مشفّر عبر `pg` مع تحقق الشهادة (`rejectUnauthorized: true`) |
| **جراف المعرفة (`graphStore.js`)** | Neon In-Memory Cache / Memgraph Bolt | يعمل من Neon Postgres فورًا مع كاش 10 دقائق، ويدعم `MEMGRAPH_URI` ديناميكيًا عبر `neo4j-driver` |
| **محرك التصحيح (`security/`)** | Judge0 CE أو Docker Sandbox على VPS | `JUDGE_BACKEND=judge0` للنشرة العامة (`ce.judge0.com` أو سيرفر Simafri الذاتي)، أو حاويات `--network none --read-only --cap-drop ALL` في `security/` |

---

## 6. متغيرات البيئة (Environment Variables — الأسماء فقط)

> كل الأسرار تعيش في `.env` محليًا (متجاهلة في `.gitignore`) أو في لوحة Vercel — ولا توجد أي قيم سرية أو مفاتيح في الكود.

### الواجهة الأمامية (`frontend/.env`)

| المتغير | الحالة | الغرض |
| --- | --- | --- |
| `VITE_API_URL` | إجباري | عنوان خادم الـ API الخلفي (يُضمّن في حزمة المتصفح — ممنوع وضع أي أسرار فيه) |

### الـ API (`backend/.env` — متحققة بـ `zod` في [`backend/src/config.js`](../backend/src/config.js))

| المتغير | الحالة | الغرض |
| --- | --- | --- |
| `DATABASE_URL` | **إجباري** | رابط اتصال Neon Postgres 18 (`sslmode=require`) |
| `JWT_SECRET` | **إجباري** | مفتاح توقيع HS256 JWT (32 حرفًا على الأقل) |
| `ALLOWED_ORIGINS` | **إجباري في الإنتاج** | أصول CORS المسموح بها مفصولة بفواصل (`*` و`localhost` مرفوضان في الإنتاج) |
| `PUBLIC_SITE_URL` | موصى به | عنوان الواجهة العام لروابط التفعيل والاستعادة وOAuth callbacks |
| `TRUST_PROXY` | **إجباري في الإنتاج** | عدد هوبات البروكسي (`1` على Vercel) لضبط `req.ip` بدقة |
| `NODE_ENV` | اختياري | `development` / `test` / `production` |
| `JUDGE_BACKEND` | اختياري | `auto` · `docker` · `judge0` · `piston` · `none` |
| `JUDGE_SERVICE_URL` · `JUDGE_SERVICE_TOKEN` | اختياري | عنوان وتوكن خدمة التصحيح المعزولة (`security/`) |
| `JUDGE0_URL` · `JUDGE0_API_KEY` · `JUDGE0_ALLOW_HIDDEN_TESTS` · `JUDGE0_MAX_CALLS` · `JUDGE0_TIMEOUT_MS` · `JUDGE0_WINDOW_MS` | اختياري | إعدادات Judge0 وميزانية الاستخدام وحماية التستات المخفية |
| `JUDGE_INLINE_BUDGET_MS` · `JUDGE_SWEEP_TOKEN` · `JUDGE_STATUS_TOKEN` | اختياري | ميزانية التصحيح داخل Serverless وتوكن cron الكنس وتوكن تفاصيل `/healthz` |
| `GOOGLE_CLIENT_ID` · `GOOGLE_CLIENT_SECRET` · `GITHUB_CLIENT_ID` · `GITHUB_CLIENT_SECRET` | اختياري | مفاتيح OAuth 2.0 لتسجيل الدخول بجوجل وجيت هب |
| `COACH_PROVIDER` · `COACH_MODEL` · `GEMINI_API_KEY` · `GROQ_API_KEY` | اختياري | مزوّد المدرب الذكي (`rules` الافتراضي، أو `gemini` عبر هيدر `x-goog-api-key`، أو `groq`) |
| `MEMGRAPH_URI` · `MEMGRAPH_USER` · `MEMGRAPH_PASSWORD` · `MEMGRAPH_ORG_NAME` · `MEMGRAPH_ENTERPRISE_LICENSE` | اختياري | ربط محرك Memgraph Enterprise لجراف المعرفة عبر Bolt وتفعيل رخصة الجهة |
| `EMAIL_PROVIDER` · `RESEND_API_KEY` · `EMAIL_FROM` · `CONTEST_CRON_TOKEN` · `CONTEST_REMINDER_MINUTES` | اختياري | إرسال إيميلات التأكيد والتذكير بالمسابقات via Resend |
| `SERPAPI_KEY` · `BROWSERLESS_TOKEN` · `BROWSERLESS_URL` | اختياري | مصادر المذاكرة في `/api/resources` مع فحص الروابط |
| `RATE_LIMIT_STORE` · `DUEL_STORE` · `ALERT_WEBHOOK_URL` · `DD_API_KEY` · `DD_SITE` · `DD_SAMPLE_RATE` | اختياري | مخزن حدود المعدل (`db`/`memory`)، مخزن التحديات، وتنبيهات الأمان والمراقبة |

---

## 7. قرارات معمارية متعمدة في V2

1. **قاعدة بيانات Neon Postgres + مصادقة خادومية كاملة (`authService.js`)**: بدلاً من تعريض طبقة قاعدة بيانات عامة للمتصفح، كل عمليات التسجيل والتسليم وإدارة الفرق تمر عبر Express مع hashing بـ `scrypt` وتدوير ذري لـ `refresh_tokens` عبر `UPDATE ... RETURNING`.
2. **حدود استخدام موزّعة (`DbStore` في جدول `rate_limit_hits`)**: لأن دوال Vercel Serverless تتعدد وتنطفئ، تخزين العدّادات في Neon يضمن توحيد الحدود (الدخول، التسليم، المدرب الذكي، المصادر، Codeforces) عبر كل النسخ، مع fail-open آمن للذاكرة عند تعذر القاعدة.
3. **فصل مساحتي العرض (`PublicShell` مقابل `AppShell`)**: صفحات الاستكشاف (`/`, `/problems`, `/tools`, `/cf-postmortem`, `/leaderboard`) متاحة للزوار بشريط عام نظيف، بينما صفحات المسابقات الخاصة والتسليم ولوحة المدرب والإدارة محمية عبر `RequireAuth` و`AdminRoute`.
4. **تكامل Codeforces بدون أسرار مخزنة (`Zero-Trust & no-store`)**: التحقق من الحساب يتم بتحدي `HMAC-SHA256` مؤقت عبر الملف الشخصي بدل طلب كلمة مرور، وطلبات Studio الموقّعة (`SHA-512`) تُمرَّر في JSON body مع `Cache-Control: no-store` ولا تُحفظ في Postgres أو اللوجز.
5. **عزل حقن الأوامر في AI Coach (`coach.js`)**: تعليمات النظام مفصولة في `system_instruction` / `system` وبيانات الطالب والكود (بحد أقصى 12,000 حرف) تُغلّف بصيغة JSON داخل `<student_submission_json>` مع توجيه صريح بتجاهل أي أوامر داخل مدخلات المستخدم.
6. **عزل محرك التصحيح وإقفال مسائل المسابقات الجارية**: المسائل التابعة لمسابقات لم تبدأ تُحجب وتُقفل تسليماتها (`contestSeal.js`)، والتستات المخفية والحلول المرجعية تبقى في الخادم فقط ولا تخرج مع بيانات المسألة.

---

## مستندات مرتبطة

- [`backend.md`](backend.md) — تفاصيل مسارات الـ API الـ 21 ومحرك التصحيح وكشف التشابه.
- [`frontend.md`](frontend.md) — خريطة صفحات الواجهة والاتصال بالـ API.
- [`security.md`](security.md) — مصفوفة التهديدات والحماية ومراجعات الاختراق.
- [`../backend/NEON-MIGRATION.md`](../backend/NEON-MIGRATION.md) — توثيق الانتقال إلى Neon Postgres والمصادقة.
- [`../security/README.md`](../security/README.md) — دليل تشغيل خدمة التصحيح المعزولة بـ Docker على VPS.
- [`demo-script.md`](demo-script.md) · [`submission-checklist.md`](submission-checklist.md)
