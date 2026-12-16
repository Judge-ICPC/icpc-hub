<div align="center">

<img src="frontend/public/favicon-512.png" alt="ICPC Hub" width="84" />

# ICPC Hub

**منصة واحدة بتمشي مع المتسابق من أول تدريب لحد المسابقة.**

[![Judge Hackathon 2026](https://img.shields.io/badge/Judge_Hackathon-2026-6E56CF?style=flat-square)](#)
[![React 18](https://img.shields.io/badge/React-18-61DAFB?style=flat-square&logo=react&logoColor=white)](#)
[![Vite](https://img.shields.io/badge/Vite-Build-646CFF?style=flat-square&logo=vite&logoColor=white)](#)
[![Node 20+](https://img.shields.io/badge/Node-%E2%89%A520-339933?style=flat-square&logo=node.js&logoColor=white)](#)
[![Express 4](https://img.shields.io/badge/Express-4-000000?style=flat-square&logo=express&logoColor=white)](#)
[![Neon Postgres](https://img.shields.io/badge/Neon-Postgres_18-00E599?style=flat-square&logo=postgresql&logoColor=white)](#)
[![Judge](https://img.shields.io/badge/Judge-Docker_sandbox-2496ED?style=flat-square&logo=docker&logoColor=white)](#)
[![عربي RTL](https://img.shields.io/badge/%D8%B9%D8%B1%D8%A8%D9%8A-RTL-22D3AE?style=flat-square)](#)

**العربية** · [English](#english)

**[الموقع المباشر: icpc-hub-umber.vercel.app](https://icpc-hub-umber.vercel.app)** · **[الـ API: icpc-hub-api-tan.vercel.app](https://icpc-hub-api-tan.vercel.app/healthz)**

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
| **تدريب** | بنك مسائل على 9 مواضيع بفلترة بالموضوع والمستوى وبحث ونسبة حل، وصفحة حل فيها البيان والعينات والقيود، محرر كود، وتلميحات 3 مستويات بخصم 0/10/20%، وتصحيح على تستات المسألة المنشورة، مع دعم ثنائي اللغة (عربي/إنجليزي). الأعداد الحقيقية من `GET /api/stats` | `frontend/src/pages/ProblemBank.jsx` · `ProblemSolve.jsx` · `backend/src/routes/problems.js` · `submissions.js` |
| **تحليل (فرق)** | لوحة المدرب، وضع الفريق ومسابقات الفريق الداخلية، أعضاء نشطين، متوسط نسبة القبول، خريطة إتقان المواضيع لكل عضو، نشاط الأسبوع، وترتيب الفريق | `frontend/src/pages/CoachDashboard.jsx` · `TeamMode.jsx` · `backend/src/routes/teams.js` · `teamContests.js` |
| **محاكاة** | مسابقة بتايمر من وقت البداية والنهاية الحقيقيين، لوحة نتائج ICPC (+20 دقيقة لكل محاولة غلط، وتجميد آخر `freeze_minutes`)، تغذية آخر التسليمات، وتحديات 1v1 مباشرة | `frontend/src/pages/LiveContest.jsx` · `Duel.jsx` · `backend/src/routes/contests.js` · `duels.js` |
| **مجتمع** | إعلانات الفريق ونقاشات المسائل ومراجعات الحلول بين الزملاء | `frontend/src/pages/Community.jsx` · `SubmissionReview.jsx` · `backend/src/routes/community.js` · `reviews.js` |

## الستاك

| الطبقة | التقنية |
| --- | --- |
| الواجهة | React 18 · Vite · React Router 6 · CodeMirror 6 (`@uiw/react-codemirror`) |
| الـ API | Node 20+ · Express 4 · zod للفاليديشن · helmet · express-rate-limit |
| قاعدة البيانات والمصادقة | Neon Postgres (`pg`) + مصادقة JWT (HS256) و `scrypt` و `refresh_tokens` على السيرفر |
| التصحيح | خدمة judge مستقلة على Docker sandbox (C++17 · Python · Java)، أو Judge0 CE على النشرة العامة (`JUDGE_BACKEND=judge0`) |
| النشر | Vercel للواجهة (`frontend/vercel.json`) والـ API (`backend/vercel.json`) |

## طريقة التشغيل محليًا

### 1) الواجهة (`frontend/`)

```bash
cd frontend
cp .env.example .env      # VITE_API_URL=http://localhost:8787
npm install
npm run dev               # http://localhost:5199
npm test                  # اختبارات المحوّلات والتغطية
npm run build
```

### 2) قاعدة البيانات (`backend/neon/migrations/`)

تعمل المنصة على **Neon Postgres**. نفّذ ملفات الميجريشن بالترتيب من `0001_schema.sql` حتى `0013_v070_additions.sql` الموجودة في `backend/neon/migrations/` على قاعدة البيانات عبر `DATABASE_URL`.

### 3) الـ API (`backend/`)

```bash
cd backend
cp .env.example .env      # DATABASE_URL · JWT_SECRET · ALLOWED_ORIGINS
npm install
npm run dev               # http://localhost:8787
curl localhost:8787/healthz
npm test
```

### 4) محرك التصحيح (اختياري — `security/`)

```bash
cd security               # الخطوات الكاملة في security/README.md
./build-images.sh         # 3 صور: icpc-judge-cpp · icpc-judge-python · icpc-judge-java
```

خدمة الـ judge على VPS هي الخيار الكامل (كود الطالب والتستات المخفية ما بتخرجش من عندك). النشرة العامة دلوقتي بتصحح فعليًا على **Judge0 CE العام** (`JUDGE_BACKEND=judge0` · `JUDGE0_URL=https://ce.judge0.com` · `JUDGE0_ALLOW_HIDDEN_TESTS=1` · ميزانية `JUDGE0_MAX_CALLS=600` في الساعة). Piston مقفول افتراضيًا (`JUDGE_FALLBACK_TO_PISTON=0`).

### لما الـ API يقع

كل صفحة بتقرا من الـ API بس، ومفيش بيانات احتياطية جوّه الواجهة. لو الطلب فشل (شبكة، مهلة، 401، 404، 5xx) الصفحة بتعرض كارت خطأ ظاهر بزرار **«حاول تاني»**، ومفيش «Accepted» وهمي: التسليم بيتوقف لو الـ API مش شغال.

## هيكل المجلدات

```
icpc-hub/
├── frontend/                # الواجهة (React + Vite)
│   ├── src/components/      # AppShell · Sidebar · Topbar · CodeEditor · ProblemCard
│   ├── src/pages/           # Landing · Login · ConfirmEmail · ProblemBank · ProblemSolve · CoachDashboard · LiveContest · Profile
│   ├── src/lib/             # api · endpoints · adapters · hooks · session · nav
│   └── src/styles/
├── backend/                 # الـ API (Express + Neon Postgres)
│   ├── api/                 # نقطة دخول Vercel Serverless
│   ├── neon/migrations/     # 0001..0013 لقاعدة بيانات Neon Postgres
│   ├── src/routes/          # auth · problems · submissions · contests · teams · teamContests · duels · community · reviews · admin
│   ├── src/judge/           # المحرك: docker · judge0 · worker
│   ├── src/similarity/      # كشف التشابه بين التسليمات
│   ├── src/lib/             # db · authService · auth · scoring · scoreboard · rateLimit
│   ├── data/problems/       # بنك المسائل الأساسي (20 مسألة)
│   ├── tools/bank/          # دفعات بنك المسائل الكاملة وأدوات التحقق
│   └── test/                # اختبارات الوحدات والمسارات
├── security/                # خدمة التصحيح المعزولة على Docker: Dockerfile.* · runner.py · server.mjs
└── docs/                    # التوثيق والصور
```

## المستندات

| الملف | إيه اللي فيه |
| --- | --- |
| [`docs/architecture.md`](docs/architecture.md) | مخطط المعمارية وتدفق التسليم |
| [`docs/demo-script.md`](docs/demo-script.md) | سيناريو ديمو 3 إلى 5 دقايق خطوة بخطوة |
| [`docs/submission-checklist.md`](docs/submission-checklist.md) | قائمة المراجعة والتسليم |
| [`backend/backend.md`](backend/backend.md) | الـ API مسار بمسار، محرك التصحيح، كشف التشابه، استيراد بنك المسائل |
| [`backend/NEON-MIGRATION.md`](backend/NEON-MIGRATION.md) | تفاصيل النقل إلى Neon Postgres والمصادقة |
| [`frontend/frontend.md`](frontend/frontend.md) | كل صفحة بتقرا من أنهي endpoint |
| [`docs/security.md`](docs/security.md) | كل بند في دليل الأمان ومكانه في الكود |
| [`security/README.md`](security/README.md) | تنصيب خدمة التصحيح على VPS خطوة بخطوة |

---

<div align="center">

## English

</div>

**ICPC Hub** is a single Arabic-first (RTL) platform that walks a competitor from the first practice problem to a live contest. It was built for **Judge Hackathon 2026** (BATU ICPC community, 16 to 20 December 2026, online).

### The problem

ICPC training in most colleges is spread across disconnected tools: a problem bank in files, submissions over chat or a form, standings in a spreadsheet, and hints sent privately. Coaches cannot see their team's progress without asking, students lose their own history between rounds, and a contest has to be scored by hand.

### The solution

One platform where a single submission feeds everything: practice stats, standings, the coach's report, and the live simulation. Practice problems carry authored hints with an explicit point penalty, grading runs on an isolated sandbox, and the coach dashboard is computed from the same submissions the students make.

### Stack

React 18, Vite, React Router 6, and CodeMirror 6 on the front end (`frontend/`). Node 20+ with Express 4, zod, helmet, and express-rate-limit behind it (`backend/`). **Neon Postgres** (`pg`) stores all data, with server-side `scrypt` password hashing, HS256 JWTs, and rotating `refresh_tokens`. Grading runs in a separate Docker-sandboxed judge service (`security/`) on a VPS or via Judge0 CE (`JUDGE_BACKEND=judge0`) on the public deployment. Both the front end and API deploy to Vercel.

### Run it locally

```bash
# front end
cd frontend
cp .env.example .env      # VITE_API_URL=http://localhost:8787
npm install && npm run dev          # http://localhost:5199
npm test && npm run build

# database: apply backend/neon/migrations/0001_schema.sql .. 0013_v070_additions.sql to Neon Postgres

# API
cd backend
cp .env.example .env      # DATABASE_URL + JWT_SECRET + ALLOWED_ORIGINS
npm install && npm run dev          # http://localhost:8787
npm test

# judge service (optional, see security/README.md)
cd security && ./build-images.sh
```

**No silent fallback.** Every page reads from the API only; there is no bundled sample data in the UI. When a request fails, the page shows a visible error card with a retry button instead of zeros, and submission never shows a fake "Accepted".

### License

MIT — see [LICENSE](LICENSE).

### Changelog

Every tagged release is recorded in [CHANGELOG.md](CHANGELOG.md).
