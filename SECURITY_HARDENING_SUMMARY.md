# Security Hardening Summary — icpc-hub

Date: 2026-12-18 · Scope: local checkout only (`127.0.0.1` / `test/env.test`).
No external services, real OAuth providers, or production databases were contacted.
Untouched per guardrails: `frontend/src/pages/Landing.jsx`,
`frontend/src/styles/landing.css`, and the existing audit reports
(`SECURITY_PENTEST_REPORT.md`, `INDEPENDENT_EXPLOIT_VALIDATION.md`,
`RED_TEAM_TOOL_ASSESSMENT.md`, `H1_ACTIVE_VALIDATION.md`, `H2_ACTIVE_VALIDATION.md`).

## Phase 1 — Open findings (verified already implemented, regression-tested)

- **F-01 atomic one-time tokens** — `consumeAuthToken` in `backend/src/lib/authService.js`
  is a single conditional `UPDATE ... WHERE used_at IS NULL AND expires_at > NOW() RETURNING`,
  rejecting unless exactly one row wins. Used by `oauth_exchange`, `confirm_email`, and
  `reset_password` (`backend/src/routes/auth.js`). The `node:test` mock DB enforces the same
  single-winner semantics synchronously (find + set `used_at` in one turn), and a barrier
  reproduces the original read-then-write race window.
- **F-02 rate limiting / TRUST_PROXY** — `TRUST_PROXY` defaults off; production boot fails fast
  when it is `false` (HTTPS gate needs `req.secure`). Per-email limiters sit next to the IP
  limiters on `/login` (account failure counter, durable-capable) and `/forgot-password`;
  forged `X-Forwarded-For` headers are stripped when `TRUST_PROXY=0`. Header-sanitization
  requirements for a real reverse proxy are documented in `backend/.env.example`.
- **F-03 OAuth callback base** — `backend/src/config.js` rejects production configs with any
  OAuth provider enabled but no explicit `https://` origin-only `OAUTH_CALLBACK_BASE_URL`;
  `callbackUrlFor` in `backend/src/lib/oauth.js` throws in production instead of ever
  falling back to the request `Host` header (fallback exists only outside production).

## Phase 2 — Defense-in-depth audit

Verified already in place: `x-powered-by` disabled; Helmet (strict CSP with
`frame-ancestors 'none'`, HSTS preload, `X-Frame-Options: DENY`, `nosniff`,
`no-referrer`); JSON-only body parsing at `100kb` with `strict: true`; global `/api/`
rate limiter plus per-route limiters; strict CORS allowlist (wildcard origins rejected,
localhost rejected in production); no cookies are issued at all (Bearer-in-header design),
so cookie flags are N/A; scrypt password hashing with per-user salt; HS256 access tokens
(1 h) with timing-safe verification; refresh tokens stored hashed with atomic rotation;
uniform login/forgot responses (no user enumeration, always-verify timing); admin router
guarded wholesale by `requireAuth + requireRole('admin')`; ownership enforced in queries
with consistent `404` for other users' resources (see IDOR matrix tests); raw SQL is
parameterized (`$1..$n`) and the query builder allowlists identifiers (regex-validated,
quoted) and operators (`ORDER BY`/filters included); the global error handler never leaks
stacks or PostgreSQL details (`5xx` → generic message + `request_id`).

**Hardened in this pass — mass assignment:**
`register`, `login`, `forgotPassword`, `resetPassword`, `refresh`, `submission`, `review`,
`joinTeam`, and `adminUserRole` schemas converted from strip-mode `z.object` to
`z.strictObject`, so unknown fields (e.g. `email_confirmed_at`, `is_admin`, `verdict`,
`points`) reject the request with `400` instead of being silently dropped. Frontend payloads
were audited first and match exactly, so no client contract changes. Query-string schemas
(pagination/filters) intentionally stay strip-mode. Already-strict schemas verified:
`profileUpdate`, `runCode`, `sharing`, `post`, `announcement`, `postPatch`, `createTeam`,
`adminProblemPatch`, `adminContest(+Patch/Problems)`, `createDuel`, `teamContest`.

## Phase 3 — Frontend

- `dangerouslySetInnerHTML`: **0 occurrences** in `frontend/src`.
- Dynamic `href`s audited: OAuth start URLs (internal), Codeforces profile/contest links
  (constructed from numeric IDs / `encodeURIComponent`), sponsor links (static). External
  URLs rendered from server/search data are now passed through a new `safeHref` guard
  (`frontend/src/lib/safeHref.js`): only `http(s):`, `mailto:`, and local paths survive;
  `javascript:`/`data:`/protocol-relative/control-prefixed values degrade to `#`.
  Applied in `StudyResources` and `Tools` (mistake links, CF instructions link).
  The one intentional exception is the Codeforces **bookmarklet** in `Tools` — a static,
  `JSON.stringify`-escaped script built only from `window.location.origin`, click-prevented
  on-page, designed to be dragged to the bookmarks bar.
- No hardcoded secrets in `frontend/src`; tokens live in storage by design (see Remaining).

## Phase 4 — Repo hygiene & automated verification

- **Gitleaks fixtures:** `gitleaks`/`semgrep` are not installed in this environment and were
  not downloaded (local-only constraint). Manual scan of `backend/test`, `backend/tests`,
  and `security/` found only obviously synthetic values (`test-*`, `attacker-*`,
  `oauth-h2-*` fixtures — 15 candidates inspected by key/length). Added `.gitleaks.toml`
  allowlisting exactly those two test directories with justification, so CI scans report
  zero while `src/` remains fully covered.
- **Regression tests** (existing + added):
  - F-01: concurrent `oauth_exchange` burst → one session; sequential reuse rejected;
    `consumeAuthToken` atomic across all three purposes; concurrent email confirmation
    single-use; **new:** 4-way concurrent `confirm-email` route burst → exactly one `200`.
  - F-02: forged `X-Forwarded-For` stripped under default config; per-email limit triggers
    across rotating IPs; durable-store path covered with an injected fake (counts, reset,
    DB-down fallback).
  - F-03: production rejects missing/non-https callback base; `Host`-derived redirect in
    production throws; local-dev fallback preserved.
  - H2 OAuth takeover defenses (unconfirmed-account wipe, linking refusal, identity race,
    state/nonce replay) — full suite passing.
  - **New:** strict-schema rejection tests (register/login/submission unknown-field injection).

### Results (local)

| Check | Result |
|---|---|
| Backend suite (`npm test`, test env) | **628 pass / 2 fail** (630 total) |
| Frontend suite (`npm test`) | **564 pass / 0 fail** |
| Frontend lint / build | clean / built |
| `npm audit` backend + frontend | **0 vulnerabilities** (both) |
| `semgrep` / `gitleaks` binaries | not installed locally — not run (see Remaining) |

The 2 backend failures are both `judge-integrity.test.mjs` cases that spawn `python3`;
on this Windows host `python3` resolves to the Microsoft Store stub (exit 9009), so the
signed-reply round-trip never starts. Pre-existing, environment-only (passes where
`python3` exists), unrelated to these changes.

## Modified files

- `backend/src/lib/validate.js` — strict schemas (above)
- `backend/test/validate.test.mjs` — strict rejection + injection tests
- `backend/test/registration.test.mjs` — expectation updated to strict rejection
- `backend/tests/oauth-h2.test.mjs` — confirm-email burst regression test
- `frontend/src/lib/safeHref.js` (+ test) — external-href guard
- `frontend/src/components/StudyResources.jsx`, `frontend/src/pages/Tools.jsx` — apply `safeHref`
- `.gitleaks.toml` — documented fixture allowlist
- `SECURITY_HARDENING_SUMMARY.md` — this file

(Plus, from the immediately preceding pass: `verifyAccessToken` now requires a numeric
`exp`, commit `c798844`.)

## Remaining / deployment-time items

1. **CI scanners:** install/run `gitleaks` and `semgrep --config=p/security-audit` in CI
   (not available offline here); expect zero from the allowlisted fixtures.
2. **Neon least privilege:** the runtime role should not be the DB owner — provision a
   low-privilege user for the app (migrations via a separate owner credential), and confirm
   migration `0016_oauth_states.sql` is applied in every environment that serves OAuth.
3. **Production proxy:** keep `TRUST_PROXY=1` on Vercel (boot now fails otherwise) and, for
   any self-hosted Node, put a TLS terminator in front that overwrites (not appends)
   `X-Forwarded-For/-Proto/-Host` — exact snippet in `backend/.env.example`.
4. **Token storage:** sessions currently live in `localStorage` (by design). An httpOnly
   cookie migration is the remaining architectural hardening step; needs a product decision.
5. **Secret rotation cadence:** `JWT_SECRET`, sweep/cron tokens, SerpApi/Resend keys —
   rotate on a schedule and immediately if ever shared outside env files.
6. **Judge-integrity env:** ensure CI images provide `python3` so those two tests run.
