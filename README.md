<div align="center">

<!-- اللوجو الكامل (public/brand/icpc-hub-logo.png) بييجي مع PR الهوية #5.
     لحد ما يتمرّج، بنستخدم علامة المشروع الموجودة في public/favicon-512.png.
     بعد الدمج: استبدل السطر اللي تحت بـ public/brand/icpc-hub-logo.png -->
<img src="public/favicon-512.png" alt="ICPC Hub" width="84" />

# ICPC Hub

**منصة واحدة بتمشي مع المتسابق من أول تدريب لحد المسابقة.**

[![JudgeCraft 2026](https://img.shields.io/badge/JudgeCraft-2026-6E56CF?style=flat-square)](#)
[![React 18](https://img.shields.io/badge/React-18-61DAFB?style=flat-square&logo=react&logoColor=white)](#)
[![Vite 5](https://img.shields.io/badge/Vite-5-646CFF?style=flat-square&logo=vite&logoColor=white)](#)
[![Node 20+](https://img.shields.io/badge/Node-%E2%89%A520-339933?style=flat-square&logo=node.js&logoColor=white)](#)
[![Express 4](https://img.shields.io/badge/Express-4-000000?style=flat-square&logo=express&logoColor=white)](#)
[![Supabase](https://img.shields.io/badge/Supabase-Postgres_%2B_Auth-3ECF8E?style=flat-square&logo=supabase&logoColor=white)](#)
[![Judge](https://img.shields.io/badge/Judge-Docker_sandbox-2496ED?style=flat-square&logo=docker&logoColor=white)](#)
[![عربي RTL](https://img.shields.io/badge/%D8%B9%D8%B1%D8%A8%D9%8A-RTL-22D3AE?style=flat-square)](#)

**العربية** · [English](#english)

**[الموقع المباشر: icpc-hub.vercel.app](https://icpc-hub.vercel.app)**

</div>

---

## المشكلة

مسابقات ICPC في الكليات بتتوزع على أدوات مش متكلمة: بنك مسائل في ملفات، تسليمات على واتساب أو فورم، ترتيب على شيت، وتلميحات بتتبعت على الخاص. النتيجة إن المدرب مش شايف تقدم فريقه غير لما يسأل، والمتسابق بيبدأ كل مرة من غير بياناته القديمة، والمسابقة نفسها بتتقاس بجدول يدوي.

## الحل

ICPC Hub منصة واحدة، عربي RTL، فيها الرحلة كاملة على نفس البيانات: مسائل مصنّفة، تلميحات متدرجة بخصم واضح، تصحيح حقيقي على sandbox معزول، لوحة مدرب مبنية على نفس التسليمات، ومحاكاة مسابقة بتايمر ولوحة نتائج بنمط ICPC. التسليمة الواحدة بتغذي التدريب والترتيب وتقرير المدرب، بدل ما كل مرحلة تبدأ من الصفر.

<div align="center">
<img src="docs/screenshots/03-solve.png" alt="حل مسألة في ICPC Hub" width="72%" />
</div>

صور لكل الصفحات في [`docs/screenshots/`](docs/screenshots).

## الوحدات الأربعة

| الوحدة | إيه اللي فيها | المكان في الكود |
| --- | --- | --- |
| **تدريب** | بنك 500 مسألة على 9 مواضيع (سهل 192 · متوسط 234 · صعب 74) بفلترة بالموضوع والمستوى وبحث ونسبة حل، وصفحة حل فيها البيان والعينات والقيود، محرر كود، وتلميحات 3 مستويات بخصم 0/10/20%، وتصحيح على 3,635 تست كيس. وبنك المسائل بقى ثنائي اللغة: 48 مسألة ليها بيان إنجليزي كامل (بيان ومدخلات ومخرجات وقيود وشرح لكل مثال) مع زرار تبديل عربي/إنجليزي في صفحة الحل، والباقي بيترجم دفعة ورا دفعة | `frontend/src/pages/ProblemBank.jsx` · `frontend/src/pages/ProblemSolve.jsx` · `backend/src/routes/problems.js` · `backend/src/routes/submissions.js` |
| **تحليل (فرق)** | لوحة المدرب: أعضاء نشطين، متوسط نسبة القبول، خريطة إتقان المواضيع لكل عضو، تنبيهات مولّدة من بيانات التدريب، نشاط الأسبوع، وترتيب الفريق | `frontend/src/pages/CoachDashboard.jsx` · `backend/src/routes/teams.js` · `backend/src/lib/` |
| **محاكاة** | مسابقة بتايمر من وقت البداية والنهاية الحقيقيين، لوحة نتائج ICPC (+20 دقيقة لكل محاولة غلط، وتجميد آخر `freeze_minutes`)، تغذية آخر التسليمات كل 10 ثواني، وحالة كل مسألة | `frontend/src/pages/LiveContest.jsx` · `backend/src/routes/contests.js` · `contestFeed.js` · `leaderboard.js` |
| **مجتمع** | مراجعات بين الزملاء على الحلول. الـ API موجود، والشاشة لسه معلّمة «قريبًا» على اللاندنج | `backend/src/routes/reviews.js` |

## الستاك

| الطبقة | التقنية |
| --- | --- |
| الواجهة | React 18 · Vite 5 · React Router 6 · CodeMirror 6 (`@uiw/react-codemirror`) |
| الـ API | Node 20+ · Express 4 · zod للفاليديشن · helmet · express-rate-limit |
| البيانات والمصادقة | Supabase: Postgres + Auth (إيميل وباسورد) + RLS على كل جدول |
| التصحيح | خدمة judge مستقلة على Docker sandbox (C++17 · Python · Java). Piston مقفول افتراضيًا (`JUDGE_FALLBACK_TO_PISTON=0`) ومش بديل شغال |
| النشر | Vercel للواجهة (`vercel.json`: SPA rewrites + security headers) |

## طريقة التشغيل محليًا

### 1) الواجهة

```bash
cp .env.example .env      # VITE_API_URL=http://localhost:8787
npm install
npm run dev               # http://localhost:5199
npm test                  # اختبارات المحوّلات (API → شكل الصفحة)
npm run build
```

### 2) قاعدة البيانات

```bash
cd supabase/tests && npm install && npm test   # اختبارات RLS على Postgres مؤقت
```

على مشروع Supabase حقيقي (بالترتيب، مرة واحدة):

```bash
supabase link --project-ref <PROJECT_REF>
supabase db push          # 0001_schema ثم 0002_rls ثم 0003_submission_hints
```

### 3) الـ API

```bash
cd backend
cp .env.example .env      # SUPABASE_URL · SUPABASE_ANON_KEY · SUPABASE_SERVICE_ROLE_KEY · JUDGE_SERVICE_TOKEN
npm install
npm run dev               # http://localhost:8787
curl localhost:8787/healthz
npm test
```

### 4) محرك التصحيح (اختياري)

```bash
cd security                  # الخطوات الكاملة في security/README.md
./build-images.sh         # 3 صور: icpc-judge-cpp · icpc-judge-python · icpc-judge-java
```

خدمة الـ judge على VPS هي الخيار الكامل (كود الطالب والتستات المخفية ما بتخرجش من عندك). النشرة العامة دلوقتي بتصحح فعليًا على **Judge0 CE العام** (`JUDGE_BACKEND=judge0` · `JUDGE0_URL=https://ce.judge0.com` · `JUDGE0_ALLOW_HIDDEN_TESTS=1` · ميزانية `JUDGE0_MAX_CALLS=600` في الساعة): كل تسليمة بتتبعت كدفعة واحدة، والكود بيتبعت للخدمة العامة، والـ`expected_output` ما بيتبعتش أبدًا. يعني **مدخلات التستات المخفية بتعدي على خدمة عامة** — مقبول للتقديم، ومش مناسب لو المسائل بقت ملك حد. Piston مقفول افتراضيًا (`JUDGE_FALLBACK_TO_PISTON=0`) وواجهته العامة بقت whitelist من 15 فبراير 2026.

### لما الـ API يقع

كل صفحة بتقرا من الـ API بس، ومفيش بيانات احتياطية جوّه الواجهة. لو الطلب فشل (شبكة، مهلة، 401، 404، 5xx) الصفحة بتعرض كارت خطأ ظاهر بزرار **«حاول تاني»**، وبنك المسائل بيفضل يعيد المحاولة بدل ما يعرض صفر مسائل. ومفيش «Accepted» وهمي: التسليم بيتوقف لو الـ API مش شغال.

## هيكل المجلدات

```
icpc-hub/
├── frontend/                # الواجهة (React + Vite)
│   ├── src/                 # components · pages · lib · styles · i18n
│   ├── public/              # أيقونات وخطوط وبراند
│   ├── scripts/shoot.mjs    # صور لكل الصفحات (puppeteer-core)
│   ├── frontend.md          # كل صفحة بتقرا من أنهي endpoint
│   └── vercel.json          # rewrites + security headers
├── backend/                 # الـ API (Express) وقاعدة البيانات وبنك المسائل
│   ├── src/routes/          # auth · problems · submissions · contests · teams · reviews · leaderboard · health
│   ├── src/judge/           # محرك التصحيح من ناحية الـ API: docker · worker · policy
│   ├── src/similarity/      # كشف التشابه بين التسليمات
│   ├── src/lib/             # النقاط · الترتيب · لوحة الفريق · المراجعة الساكنة
│   ├── supabase/            # migrations · seed · اختبارات RLS
│   ├── data/problems/       # بنك المسائل المحلي
│   ├── tools/bank/          # أدوات بنك المسائل وحراسه
│   ├── scripts/             # استيراد ودمج بنك المسائل وأدوات الديمو
│   ├── test/                # اختبارات الـ API
│   └── backend.md           # الـ API مسار بمسار
├── security/                # خدمة التصحيح المعزولة على الـ VPS ووثائق الأمان
│   ├── Dockerfile.cpp/python/java · runner.py · server.mjs · systemd
│   ├── README.md            # تنصيب خدمة التصحيح خطوة بخطوة
│   └── security.md          # كل بند في دليل الأمان ومكانه في الكود
└── docs/                    # architecture · demo-script · submission-checklist · judge-choice
```

## المستندات

| الملف | إيه اللي فيه |
| --- | --- |
| [`docs/architecture.md`](docs/architecture.md) | مخطط المعمارية، تدفق التسليم من الواجهة للسيرفر للـ judge، وجدول متغيرات البيئة |
| [`docs/demo-script.md`](docs/demo-script.md) | سيناريو ديمو 3 إلى 5 دقايق خطوة بخطوة، مبني على الصفحات الموجودة فعلًا |
| [`docs/submission-checklist.md`](docs/submission-checklist.md) | اللي ناقص قبل التسليم في الهاكاثون |
| [`backend/backend.md`](backend/backend.md) | الـ API مسار بمسار، محرك التصحيح، كشف التشابه، استيراد بنك المسائل |
| [`frontend/frontend.md`](frontend/frontend.md) | كل صفحة بتقرا من أنهي endpoint، واللي بيحصل لما الـ API يقع |
| [`security/security.md`](security/security.md) | كل بند في دليل الأمان ومكانه في الكود |
| [`backend/supabase/README.md`](backend/supabase/README.md) | الجداول، سياسات RLS، وطريقة التشغيل |
| [`security/README.md`](security/README.md) | تنصيب خدمة التصحيح على VPS خطوة بخطوة |
| [`docs/judge-choice.md`](docs/judge-choice.md) | قرار محرك التصحيح: VPS ولا Judge0 ولا من غير تصحيح على اللايف — بتكلفة ومخاطر كل خيار |

## حالة المشروع بصراحة

- **جاهز ومنشور:** الواجهة (7 صفحات عربي RTL) والـ API على Vercel، ومشروع Supabase متصل فيه **500 مسألة منشورة** (3,635 تست · 1,634 تلميح)، منهم 48 مسألة ثنائية اللغة على 9 مواضيع، مع الـ RLS وكشف التشابه والمحاكاة الحية.
- **التصحيح شغّال على النشرة العامة:** `JUDGE_BACKEND=judge0` على `ce.judge0.com`، والتسليم بيرجع حكم حقيقي (اتأكد 14 ديسمبر 2026: تسليمة C++17 على «فاتورة الكهرباء» رجعت `Accepted — 12/12` في 6ms).
- **مش جاهز:** فيديو الديمو، شاشة المجتمع لسه «قريبًا»، وخدمة تصحيح خاصة على VPS بدل الخدمة العامة. القائمة الكاملة في [`docs/submission-checklist.md`](docs/submission-checklist.md).
- **حدود معروفة:** طابور التصحيح وقفل الدخول في الذاكرة (مناسب لنسخة واحدة)، الـ scoreboard بيتحسب من التسليمات في كل طلب، ومراجعة الكود تحليل ساكن مش موديل لغوي.

---

<div align="center">

## English

</div>

**ICPC Hub** is a single Arabic-first (RTL) platform that walks a competitor from the first practice problem to a live contest. It was built as the submission for **JudgeCraft 2026** (BATU ICPC community, 16 to 20 December 2026, online).

### The problem

ICPC training in most colleges is spread across disconnected tools: a problem bank in files, submissions over chat or a form, standings in a spreadsheet, and hints sent privately. Coaches cannot see their team's progress without asking, students lose their own history between rounds, and a contest has to be scored by hand.

### The solution

One platform where a single submission feeds everything: practice stats, standings, the coach's report and the live simulation. Practice problems carry authored hints with an explicit point penalty, grading runs on an isolated sandbox, and the coach dashboard is computed from the same submissions the students make.

### The four modules

| Module | What it does | Where |
| --- | --- | --- |
| **Practice** | 20 problems (8 easy, 8 medium, 4 hard) with topic and difficulty filters, solve rate, a code editor, 3-level hints (0/10/20% penalty) and grading against 256 test cases | `frontend/src/pages/ProblemBank.jsx` · `ProblemSolve.jsx` · `backend/src/routes/problems.js` · `submissions.js` |
| **Team analytics** | Coach dashboard: active members, average solve rate, per-topic mastery map, alerts generated from training data, weekly activity, team rank | `frontend/src/pages/CoachDashboard.jsx` · `backend/src/routes/teams.js` |
| **Simulation** | Live contest with a real start/end timer, ICPC standings (+20 minutes per wrong attempt, last `freeze_minutes` frozen), a submission feed polling every 10 seconds, and per-problem status | `frontend/src/pages/LiveContest.jsx` · `backend/src/routes/contests.js` · `contestFeed.js` · `leaderboard.js` |
| **Community** | Peer reviews on solutions. The API exists; the screen is still marked "coming soon" on the landing page | `backend/src/routes/reviews.js` |

### Stack

React 18, Vite 5, React Router 6 and CodeMirror 6 on the front end. Node 20 with Express 4, zod, helmet and express-rate-limit behind it. Supabase provides Postgres, email/password auth and row level security on every table. Grading runs in a separate Docker-sandboxed judge service (C++17, Python, Java) on a VPS; the public deployment currently grades through the free public Judge0 CE instance (`JUDGE_BACKEND=judge0`), so student code and hidden test inputs leave the deployment, while Piston stays off by default. The front end deploys to Vercel (`vercel.json` adds SPA rewrites and security headers).

### Run it locally

```bash
# front end
cp .env.example .env      # VITE_API_URL=http://localhost:8787
npm install && npm run dev          # http://localhost:5199
npm test && npm run build

# database (RLS tests on a temporary Postgres)
cd supabase/tests && npm install && npm test
# on a real project: supabase link --project-ref <REF> && supabase db push

# API
cd backend && cp .env.example .env   # Supabase URL + keys + JUDGE_SERVICE_TOKEN
npm install && npm run dev          # http://localhost:8787
npm test

# judge service (optional, see security/README.md)
cd security && ./build-images.sh
```

**No silent fallback.** Every page reads from the API only; there is no bundled sample data in the UI. When a request fails the page shows a visible error card with a retry button instead of zeros, and submission never shows a fake "Accepted".

### Documentation

`docs/architecture.md` (diagrams, submission flow, environment variables), `docs/demo-script.md` (3 to 5 minute demo walkthrough), `docs/submission-checklist.md` (what is still missing before the hackathon deadline), plus `backend/backend.md`, `frontend/frontend.md`, `security/security.md`, `backend/supabase/README.md` and `security/README.md`.

### Status

The front end and API are deployed on Vercel against a connected Supabase project holding 500 published problems (3,635 tests, 1,634 hints), 48 of them with a full English statement, input/output format, constraints and per-sample explanations that the solve page switches to with an ar/en toggle. Grading is live on the public deployment through the free Judge0 CE instance (`JUDGE_BACKEND=judge0`); the demo video is not recorded yet and the community screen is still a placeholder. See `docs/submission-checklist.md` for the full list.

### License

MIT — see [LICENSE](LICENSE).

### Changelog

Every tagged release is recorded in [CHANGELOG.md](CHANGELOG.md). The current version is v0.1.0.
