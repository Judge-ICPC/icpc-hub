<div align="center">

<img src="frontend/public/favicon-512.png" alt="ICPC Hub" width="84" />

# ICPC Hub

**Train like a real ICPC team — from your first problem to Codeforces analytics and the frozen-scoreboard reveal.**

[![CI](https://github.com/Judge-ICPC/icpc-hub/actions/workflows/ci.yml/badge.svg)](https://github.com/Judge-ICPC/icpc-hub/actions/workflows/ci.yml)
[![Security CI](https://github.com/Judge-ICPC/icpc-hub/actions/workflows/security-ci.yml/badge.svg)](https://github.com/Judge-ICPC/icpc-hub/actions/workflows/security-ci.yml)
[![React](https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=white)](#)
[![Vite](https://img.shields.io/badge/Vite-8-646CFF?style=flat-square&logo=vite&logoColor=white)](#)
[![Node](https://img.shields.io/badge/Node-%E2%89%A520-339933?style=flat-square&logo=node.js&logoColor=white)](#)
[![Express](https://img.shields.io/badge/Express-4-000000?style=flat-square&logo=express&logoColor=white)](#)
[![Neon Postgres](https://img.shields.io/badge/Neon-Postgres-00E599?style=flat-square&logo=postgresql&logoColor=white)](#)

**[Live site: icpc-hub.vercel.app](https://icpc-hub.vercel.app)** · **[API health](https://p01--icpc-hub-api--ycqzd97pn9fs.code.run/healthz)**

Built by **Ahmed Eid — Wasla Tech**, for **JudgeCraft 2026**.

[English](#core-features) · [العربية](#العربية)

</div>

---

## Core Features

- **Codeforces Pro Suite (`/cf-lab`)** — official Codeforces API sync, WA-pattern DNA, Submission Graveyard, Contest Autopsy with a what-if penalty simulator, and opt-in Team Chemistry matching.
- **1,048 Curated Problems & Full Editorials** — classified bank across 9 topics, progressive hints with server-computed penalties, and a full editorial (idea, solution, pitfalls) for every problem.
- **Pre-Submit Pitfall Linter** — real-time static warnings for common C++/Python traps before you submit, such as `unordered_map` hash attacks and `endl` flush overhead.
- **Frozen Scoreboard & Animated Resolver (`/contests/:slug`)** — authentic ICPC freeze semantics with a dramatic bottom-up animated reveal.
- **1-PC Team Relay** — three teammates on one PC, with atomic scratchpad conflict protection (`409`), role handoffs, and PC utilization tracking.
- **AI Coach & Duels** — hardened post-submission feedback with prompt-injection isolation, plus real-time 1v1 coding races.
- **Bilingual RTL/LTR + Mobile UX** — full Arabic and English, WCAG-checked contrast, and a mobile-responsive layout.

## Architecture

```mermaid
graph LR
    UI["Vercel Frontend (React 19 · Vite 8 · CodeMirror 6)"] -->|"HTTPS + Bearer JWT"| API["Northflank API (Node · Express 4)"]
    API -->|"Parameterized pg + TLS"| DB[("Neon Postgres (Migrations 0001..0019 + editorials)")]
    API --> CF["Codeforces Official API"]
    API --> OAUTH["OAuth 2.0 (Google · GitHub)"]
    API --> JUDGE["Judge Engine (Judge0 / Docker Sandbox)"]
    API --> COACH["AI Coach (isolated prompt)"]
```

Detailed diagrams live in [`docs/architecture.md`](docs/architecture.md).

| Layer | Stack | Hosting |
| --- | --- | --- |
| Frontend | React 19 · Vite 8 · React Router · CodeMirror 6 | Vercel |
| Backend API | Node 20+ · Express 4 · zod · helmet | Northflank |
| Database | PostgreSQL (`pg`, TLS) · scrypt · HS256 JWT | Neon |
| External data | Codeforces Official API · OAuth 2.0 | — |

## Security & DevSec Highlights

- Server-side ownership and IDOR enforcement on every private and mutation route, covered by a dedicated test matrix.
- Hardened OAuth: signed `state`, nonce cookie, single-use exchange, fixed `redirect_uri`.
- XSS/SQLi defense: zero `innerHTML`, strict CSP, `safeHref` URL sanitization, fully parameterized queries.
- Least privilege: dedicated `icpc_app_user` database role, separated from migrations.
- Zero stored Codeforces API secrets; handle verification without passwords.
- Per-route and per-user rate limits, including the authenticated `auth-studio` endpoint.
- Atomic Relay SQL with optimistic versioning (`409` on conflict) and a 20KB scratchpad cap.
- Separate **Security CI** workflow on every pull request. Full matrix in [`docs/security.md`](docs/security.md).

## Local Setup

```bash
# Database: apply backend/neon/migrations/0001_schema.sql .. 0019_relay_and_chemistry.sql on Neon Postgres

# Backend API
cd backend
cp .env.example .env      # DATABASE_URL, JWT_SECRET, ALLOWED_ORIGINS, GLOBAL_RATE_LIMIT
npm install && npm run dev          # http://localhost:8787

# Frontend
cd ../frontend
cp .env.example .env      # VITE_API_URL=http://localhost:8787
npm install && npm run dev          # http://localhost:5199
```

Never commit real secret values; `backend/.env.example` documents every variable name.

## Tests

```bash
npm --prefix frontend test      # 622 tests
npm --prefix frontend run lint
npm --prefix frontend run build
npm --prefix backend test       # full backend suite
```

CI runs API, Web, Database, and Bank guard jobs plus Security CI on every pull request.

## Repo Structure

```text
icpc-hub/
├── frontend/          # React app: pages, components, i18n (Arabic RTL / English LTR)
├── backend/
│   ├── neon/migrations/   # 0001_schema.sql .. 0019_relay_and_chemistry.sql
│   ├── src/routes/        # auth, problems, contests, codeforces, relay, duels, admin
│   └── test/              # unit, security, and integration tests
├── security/          # isolated Docker judging service
└── docs/              # architecture, security, backend, frontend, demo script
```

## Docs

| File | Contents |
| --- | --- |
| [`docs/architecture.md`](docs/architecture.md) | System and sequence diagrams |
| [`docs/security.md`](docs/security.md) | Security matrix, rate limits, reviews |
| [`docs/backend.md`](docs/backend.md) | API routes and judging engine |
| [`docs/frontend.md`](docs/frontend.md) | Pages and API wiring |
| [`docs/demo-script.md`](docs/demo-script.md) | Demo walkthrough |
| [`docs/submission-checklist.md`](docs/submission-checklist.md) | Submission checklist |
| [`security/README.md`](security/README.md) | Isolated judging containers |

## License & Changelog

MIT — see [LICENSE](LICENSE) and [CHANGELOG.md](CHANGELOG.md).

---

## العربية

**ICPC Hub** منصة تدريب ومسابقات ICPC متكاملة، بناها **أحمد عيد — وصلة تك** لمسابقة **JudgeCraft 2026**، والموقع المباشر على [icpc-hub.vercel.app](https://icpc-hub.vercel.app).

- **بنك مسائل وشروحات**: 1,048 مسألة مصنفة على 9 مواضيع، ولكل مسألة شرح كامل بالفكرة والحل والأخطاء الشائعة.
- **تحليل Codeforces (`/cf-lab`)**: مزامنة رسمية، وتحليل أنماط الأخطاء، ومقبرة التسليمات العالقة، وتشريح الجولات مع محاكي «ماذا لو»، وكيمياء الفريق.
- **لوحة نتائج مجمدة وResolver**: تجميد حقيقي على طريقة ICPC مع كشف متحرك من الأسفل للأعلى.
- **تتابع الفريق على جهاز واحد**: ثلاثة متسابقين على كمبيوتر واحد مع حماية ذرية من التعارض وتتبع لاستغلال الجهاز.
- **مدرب ذكي وتحديات ثنائية**، وواجهة عربية RTL وإنجليزية LTR كاملة ومتجاوبة مع الموبايل.
