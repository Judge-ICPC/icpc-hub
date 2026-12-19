# ICPC Hub

Train like a real ICPC team: a classified problem bank with editorials, Codeforces analytics, frozen scoreboards with an animated resolver, and 1-PC team relay training.

**Live:** https://icpc-hub.vercel.app
Built by **Ahmed Eid (Wasla Tech)** for **JudgeCraft 2026**.

![CI](https://github.com/Judge-ICPC/icpc-hub/actions/workflows/ci.yml/badge.svg)
![Security CI](https://github.com/Judge-ICPC/icpc-hub/actions/workflows/security-ci.yml/badge.svg)

## Core Features

- **Codeforces Pro Suite (`/cf-lab`)** — official Codeforces API sync, WA-pattern DNA, Submission Graveyard, Contest Autopsy with a what-if penalty simulator, and opt-in Team Chemistry matching.
- **Problem Bank & Editorials** — 1,048 curated problems, each with a full editorial: idea, solution, and pitfalls.
- **Pre-Submit Pitfall Linter** — real-time static warnings for common C++/Python traps before you submit, such as `unordered_map` hash attacks and `endl` flush overhead.
- **Frozen Scoreboard & Resolver (`/contests/:slug`)** — authentic ICPC freeze semantics with a dramatic bottom-up animated reveal.
- **1-PC Team Relay** — three teammates on one PC, with atomic scratchpad conflict protection (`409`), role handoffs, and PC utilization tracking.
- **Community & Bilingual UX** — full Arabic (RTL) and English (LTR), WCAG-checked contrast, mobile-responsive layout, and role-moderated discussions and announcements.

## Architecture

| Layer | Stack | Hosting |
| --- | --- | --- |
| Frontend | React + Vite | Vercel |
| Backend API | Node.js + Express | Northflank |
| Database | PostgreSQL | Neon |
| External data | Codeforces Official API | — |

## Security Highlights

- Server-side ownership and IDOR enforcement on every private and mutation route, covered by a dedicated test matrix.
- Hardened OAuth: signed `state`, nonce cookie, single-use exchange, fixed `redirect_uri`.
- XSS/SQLi defense: zero `innerHTML`, strict CSP, `safeHref` URL sanitization, fully parameterized queries.
- Least privilege: a dedicated `icpc_app_user` database role, separated from migrations; no stored Codeforces API secrets; granular per-route rate limits.

## Local Development

```bash
# Frontend
npm --prefix frontend ci
npm --prefix frontend run dev

# Backend (copy backend/.env.example to backend/.env and fill it in)
npm --prefix backend ci
npm --prefix backend run dev
```

Key environment variables are documented in `backend/.env.example` (`DATABASE_URL`, `JWT_SECRET`, `ALLOWED_ORIGINS`, `GLOBAL_RATE_LIMIT`, judge settings). Never commit real values.

## Tests

```bash
npm --prefix frontend test      # 622 tests
npm --prefix frontend run lint
npm --prefix frontend run build
npm --prefix backend test
```

CI runs API, Web, Database, and Bank guard jobs plus a separate Security CI workflow on every pull request.
