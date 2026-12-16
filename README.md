<div align="center">

<img src="frontend/public/favicon-512.png" alt="ICPC Hub" width="84" />

# ICPC Hub V2

**منصة تدريب ومسابقات ICPC متكاملة — من أول مسألة حتى تحليل جولات Codeforces ولوحة النتائج النهائية.**

[![JudgeCraft 2026](https://img.shields.io/badge/JudgeCraft-2026-22D3AE?style=flat-square)](#)
[![React 19](https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=white)](#)
[![Vite 8](https://img.shields.io/badge/Vite-8-646CFF?style=flat-square&logo=vite&logoColor=white)](#)
[![Node 20+](https://img.shields.io/badge/Node-%E2%89%A520-339933?style=flat-square&logo=node.js&logoColor=white)](#)
[![Express 4](https://img.shields.io/badge/Express-4-000000?style=flat-square&logo=express&logoColor=white)](#)
[![Neon Postgres](https://img.shields.io/badge/Neon-Postgres_18-00E599?style=flat-square&logo=postgresql&logoColor=white)](#)
[![Memgraph Ready](https://img.shields.io/badge/Graph-Memgraph_Ready-06B6D4?style=flat-square)](#)
[![Judge](https://img.shields.io/badge/Judge-Judge0_%7C_Docker-2496ED?style=flat-square&logo=docker&logoColor=white)](#)

**العربية** · [English](#english)

**[الموقع المباشر: icpc-hub.vercel.app](https://icpc-hub.vercel.app)** · **[الـ API (Northflank Always-On): code.run](https://p01--icpc-hub-api--ycqzd97pn9fs.code.run/healthz)**

</div>

---

## المشكلة

تدريب فرق الـ ICPC في الجامعات بيتوزع بين منصات وملفات منفصلة: مسائل متفرقة، تسليمات في رسائل، جداول ترتيب يدوية، وتحليل متأخر لأداء الفريق في جولات Codeforces. النتيجة إن المدرب مش شايف أضعف مواضيع كل طالب من بيانات حقيقية، والمتسابق بيتوه بين المحرر والتلميحات وخطط المذاكرة.

## الحل في ICPC Hub V2

منصة ثنائية اللغة (إنجليزي افتراضي وعربي RTL كامل مع تبديل ثيم داكن/فاتح) توحّد رحلة التدريب والمنافسة على قاعدة بيانات واحدة:

- **بنك مسائل ومحرر ثنائي اللغة**: أكثر من 1,048 مسألة مصنفة على 9 مواضيع، تلميحات تدريجية بخصم 0/10/20% يُحسب على الخادم، ومحرر CodeMirror 6 لـ C++17 / Python 3 / Java 17 مع تصحيح فوري وإخفاء تلقائي لشروحات ومسائل المسابقات الجارية.
- **مركز الأدوات وتكامل Codeforces العميق (`/tools` و `/cf-postmortem`)**:
  - **Team Post-Mortem**: سحب تسليمات الجولة من Codeforces، حساب جزاء ICPC (+20)، كشف الفترات الميتة والمسائل المصيدة، **محاكي What-If**، و**خطة تدريب تلقائية من بنك المنصة** (`cfTrainingPlan`).
  - **CF Account DNA Bridge**: استخراج أضعف المواضيع من سجل المتسابق وربطها مباشرة بمسائل غير محلولة من البنك.
  - **SHA-512 Authenticated API Studio**: توقيع طلبات Codeforces الخاصة مع منع الكاش وعدم حفظ أي مفاتيح (`Cache-Control: no-store`).
  - **Zero-Trust Handle Verification**: ربط وتوثيق حساب Codeforces عبر تحدي `HMAC-SHA256` من غير كلمة مرور.
- **محاكاة ICPC الحية والتحديات الثنائية (`/contest` و `/duel`)**: تايمر فعلي، تجميد لوحة النتائج، نظام بالونات، وتحديات 1v1 مباشرة.
- **لوحة المدرب، خريطة الإتقان، وجراف المعرفة (`/coach`، `/skills`، `/path`)**: تحليل تسليمات الفريق الفعلية، رادار الكيمياء، وجراف مسارات التعلم عبر Neon مع جاهزية ربط **Memgraph**.
- **مدرب ذكي محصّن (`COACH_PROVIDER`)**: تحليل سبب الفشل بعد التسليم عبر Gemini/Groq (أو القواعد الحتمية) مع عزل كامل لحقن الأوامر (`system_instruction` + `<student_submission_json>`).

## المعمارية السريعة (V2 Architecture)

```mermaid
graph LR
    UI["Vercel Frontend (React 19 · Vite 8 · Router 7 · Motion 12 · CodeMirror 6)"] -->|"HTTPS + Bearer JWT"| API["Northflank Always-On API (Node 22 · Docker · Express 4 · DbStore Limits)"]
    API -->|"Parameterized pg + TLS"| DB[("Neon Postgres 18 (Migrations 0001..0015)")]
    API --> GRAPH["Knowledge Graph (Neon Cache / Memgraph Bolt)"]
    API --> JUDGE["Judge Engine (Judge0 CE / Docker Sandbox)"]
    API --> CF["Codeforces API (Post-Mortem · DNA · SHA-512 Studio)"]
    API --> OAUTH["OAuth 2.0 (Google · GitHub)"]
    API --> COACH["AI Coach (Gemini / Groq Isolated Prompt)"]
```

للمخططات التفصيلية (تسلسل التسليم، المصادقة وتدوير الجلسة، وتكامل Codeforces) راجع [`docs/architecture.md`](docs/architecture.md).

## الستاك التقني

| الطبقة | التقنية |
| --- | --- |
| **الواجهة** | React 19 · Vite 8 · React Router 7 · Motion 12 · CodeMirror 6 (`@uiw/react-codemirror`) |
| **الـ API** | Node 20+ · Express 4 · `zod` strict validation · `helmet` · `express-rate-limit` (`DbStore`) |
| **قاعدة البيانات والمصادقة** | Neon Postgres 18 (`pg` مع TLS متحقق) + `scrypt` + HS256 JWT + تدوير ذري لـ `refresh_tokens` + Google/GitHub OAuth |
| **الجراف** | `graphStore.js` فوق Neon Postgres مع دعم Memgraph Bolt اختياري (`neo4j-driver`) |
| **التصحيح** | حاويات Docker معزولة (`security/`) أو Judge0 CE (`JUDGE_BACKEND=judge0`) |
| **النشر والمراقبة** | Vercel (`frontend/vercel.json`) · Northflank Docker (`backend/Dockerfile`) + Sentry |

## التشغيل محليًا

```bash
# 1) قاعدة البيانات (Neon Postgres): طبّق ملفات الميجريشن بالترتيب
# backend/neon/migrations/0001_schema.sql .. 0015_user_cf_links.sql

# 2) الخادم (backend/)
cd backend
cp .env.example .env      # DATABASE_URL · JWT_SECRET · ALLOWED_ORIGINS
npm install
npm run dev               # http://localhost:8787
npm test

# 3) الواجهة (frontend/)
cd ../frontend
cp .env.example .env      # VITE_API_URL=http://localhost:8787
npm install
npm run dev               # http://localhost:5199
npm run lint && npm test && npm run build

# 4) محرك التصحيح Docker (اختياري على VPS — راجع security/README.md)
cd ../security && ./build-images.sh
```

> **لا بيانات مزيفة:** كل الصفحات تقرأ من الـ API الفعلي، وعند فشل الشبكة يظهر تنبيه خطأ واضح مع زر إعادة المحاولة بدون أي درجات أو نتائج وهمية.

## هيكل المشروع

```text
icpc-hub/
├── frontend/
│   ├── src/components/      # PublicShell · AppShell · IntroSequence · MotionKit · RequireAuth · CodeEditor
│   ├── src/pages/           # Landing · Tools · CfPostMortem · ProblemBank · ProblemSolve · LiveContest · CoachDashboard · SkillMap · AdminDashboard
│   ├── src/lib/             # api · endpoints · adapters · cfTools · cfTrainingPlan · previewTour · session
│   ├── src/i18n/            # قواميس العربي والإنجليزي + تغطية تلقائية في الاختبارات
│   └── vercel.json          # SPA rewrites + CSP + Security headers
├── backend/
│   ├── api/                 # نقطة دخول Vercel Serverless
│   ├── neon/migrations/     # 0001_schema.sql .. 0015_user_cf_links.sql
│   ├── src/routes/          # 21 ملف route (auth · problems · submissions · contests · codeforces · analysis · graph · duels · admin)
│   ├── src/judge/           # docker · judge0 · piston · worker · sweep
│   ├── src/similarity/      # Winnowing k-gram plagiarism detection
│   ├── src/lib/             # db · auth · authService · rateLimit · coach · cfAuth · codeforcesProxy · graphStore · avatar
│   └── test/                # اختبارات الوحدات والأمان والتكامل
├── security/                # خدمة التصحيح المعزولة بـ Docker على VPS
└── docs/                    # architecture · backend · frontend · security · demo-script · submission-checklist
```

## المستندات

| الملف | المحتوى |
| --- | --- |
| [`docs/architecture.md`](docs/architecture.md) | مخططات V2 المعمارية وتدفقات التسليم والمصادقة وCodeforces |
| [`docs/security.md`](docs/security.md) | مصفوفة الأمان، عزل الحقن، حدود المعدل، ومراجعات الاختراق |
| [`docs/backend.md`](docs/backend.md) | مسارات الـ API، محرك التصحيح، وكشف التشابه |
| [`docs/frontend.md`](docs/frontend.md) | صفحات الواجهة وربطها بالـ API |
| [`backend/NEON-MIGRATION.md`](backend/NEON-MIGRATION.md) | تفاصيل البنية على Neon Postgres 18 |
| [`security/README.md`](security/README.md) | تشغيل حاويات التصحيح المعزولة على VPS |
| [`docs/demo-script.md`](docs/demo-script.md) · [`docs/submission-checklist.md`](docs/submission-checklist.md) | سيناريو الديمو وقائمة التسليم |

---

<div align="center">

## English

</div>

**ICPC Hub V2** is a bilingual (English default / Arabic RTL) competitive programming training and contest platform built for **JudgeCraft 2026** (BATU ICPC community, December 16–20, 2026), live at **[icpc-hub.vercel.app](https://icpc-hub.vercel.app)** (API hosted always-on at **[p01--icpc-hub-api--ycqzd97pn9fs.code.run](https://p01--icpc-hub-api--ycqzd97pn9fs.code.run/healthz)**).

### Core V2 Capabilities

- **Classified Problem Bank & Bilingual IDE**: 1,048+ problems across 9 ICPC topics, 3-level progressive hints with server-computed point penalties (0% / 10% / 20%), C++17 / Python 3 / Java 17 CodeMirror 6 editor, and automatic sealing of active contest editorials.
- **Tools Hub (`/tools`) & Deep Codeforces Integration (`/cf-postmortem`)**:
  - **Team Post-Mortem**: Official Codeforces API submission pull, exact ICPC `+20` penalty math, idle-gap and trap-problem detection, interactive **What-If Simulator**, Team Chemistry Radar, and automated **Platform Bank Training Plan** (`cfTrainingPlan.js`).
  - **Account DNA Bank Bridge**: Maps Codeforces weak tags to unsolved, non-sealed problems in the ICPC Hub bank.
  - **SHA-512 Authenticated API Studio**: Signed private Codeforces requests (`Cache-Control: no-store`, zero key storage).
  - **Zero-Trust Handle Verification**: `HMAC-SHA256` profile challenge verification linking Codeforces handles without passwords.
- **Live Contest Simulation & 1v1 Duels**: Real start/end schedules, scoreboard freeze, balloon queue, and real-time 1v1 coding races.
- **Coach Analytics, Skill Map & Knowledge Graph**: Team acceptance breakdown, topic mastery heatmap, and Neon-backed learning graph with optional **Memgraph Bolt** support (`neo4j-driver`).
- **Hardened AI Coach**: Server-side feedback (`rules`, `gemini` via `x-goog-api-key`, or `groq`) with strict prompt-injection isolation (`system_instruction` + JSON-wrapped `<student_submission_json>`).

### Architecture Overview

Full Mermaid system and sequence diagrams live in [`docs/architecture.md`](docs/architecture.md).

### Run Locally

```bash
# Database: apply backend/neon/migrations/0001_schema.sql .. 0015_user_cf_links.sql on Neon Postgres

# Backend API (Node 20+)
cd backend
cp .env.example .env      # DATABASE_URL, JWT_SECRET, ALLOWED_ORIGINS
npm install && npm run dev          # http://localhost:8787
npm test

# Frontend (React 19 + Vite 8)
cd ../frontend
cp .env.example .env      # VITE_API_URL=http://localhost:8787
npm install && npm run dev          # http://localhost:5199
npm run lint && npm test && npm run build
```

### License & Changelog

MIT — see [LICENSE](LICENSE) and [CHANGELOG.md](CHANGELOG.md).
