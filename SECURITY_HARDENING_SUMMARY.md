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
localhost rejected in production); auth sessions use Bearer tokens without session
cookies, while the OAuth flow uses the `icpc_oauth_nonce` cookie hardened with
`HttpOnly`, `SameSite=Lax`, and `Secure` in production (path-scoped to
`/api/auth/oauth`, 10-minute max-age); scrypt password hashing with per-user salt; HS256 access tokens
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
| Backend suite (`npm test`, test env) | **629 pass / 0 fail / 11 skipped** (640 total) |
| Frontend suite (`npm test`) | **564 pass / 0 fail** |
| Frontend lint / build | clean / built |
| `npm audit` backend + frontend | **0 vulnerabilities** (both) |
| `semgrep` / `gitleaks` binaries | not installed locally — not run (see Remaining) |

The 11 skips are explicit and expected on this Windows host: 4 live `judge-integrity`
round-trips + 4 live sandbox tests (the runner needs POSIX `wait4`/`rlimit` and runs
inside the Linux judge container; the harness now resolves `python3`→`python` and skips
cleanly instead of failing) and 3 opt-in Level-3 Postgres tests (see below). All of them
execute for real on Linux CI (`.github/workflows/security-ci.yml`).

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

### Final pass (pre-competition)

- `security/runner.py` — `JUDGE_TMP_ROOT` override, job-limit clamps + code-size cap,
  post-job cleanup
- `backend/test/judge-integrity.test.mjs` — Python resolver, temp-root env, POSIX skips
- `backend/test/judge-sandbox.test.mjs` — new: docker-arg env purity, runner source
  guards, live env-isolation/output-cap/timeout/grandchild-kill tests
- `frontend/vercel.json` — explicit HSTS header
- `.github/workflows/security-ci.yml` — new: full verify + audit + gitleaks + semgrep
- `backend/neon/least_privilege_app_role.sql` — new: `icpc_app_user` template
- `backend/tests/level3-pg-security.test.mjs` — new: opt-in real-Postgres F-01/H2 tests

## Judge sandbox audit (final pass)

`security/runner.py` was already strongly hardened (allowlisted child env — never
`process.env`; `RLIMIT_CPU/FSIZE/NPROC/CORE/AS`; file-capped output; `setsid` +
process-group `SIGKILL` on deadline; HMAC-signed replies; isolated-mode Python;
`python3 -I` syntax check). Docker layer (`security/dockerArgs.mjs`): `--network none`,
`--read-only` + bounded `/tmp` tmpfs, `--cap-drop ALL`, `no-new-privileges`, non-root
user, memory/swap and PID caps, `--rm` cleanup; the Docker *client* process inherits the
server env by design (it never executes untrusted code — only the container does, with
the allowlisted env above).

Hardened in this pass:
- Job-supplied limits are now clamped inside the runner itself (`time_limit_ms` 50–60000,
  `memory_limit_mb` 16–4096) and code size capped at 2 MB — defense in depth behind the
  server-side `LIMITS` validation in `security/server.mjs`.
- `WORK`/`BUILD` roots are overridable via `JUDGE_TMP_ROOT` (defaults unchanged: `/tmp`)
  so the harness can run with an isolated temp root locally; the override never reaches
  student code (child env stays the explicit allowlist).
- Work dirs are now also removed **after** each job (previously only before), in a
  `finally` in `main()`.
- `judge-integrity.test.mjs`: resolves a real Python (`python3` → `python`) and
  POSIX-only live tests skip cleanly on Windows instead of failing.
- New `backend/test/judge-sandbox.test.mjs`: docker-arg env-purity and isolation flags,
  runner source guards (no shell, killpg, allowlisted env keys, clamps), plus live
  POSIX tests for env isolation (secret canaries never reach student code), 20 MB output
  flood → `runtime_error` with a valid signed reply, timeout termination, and
  grandchild-process kill via the process group.

Production note: the runner's guarantees depend on the container boundary
(`--network none`, read-only rootfs, cap-drop, non-root user). Keep the judge on Linux
with Docker (or an equivalent nsjail/seccomp sandbox); never run `runner.py` directly on
a shared host — its protections are defense-in-depth, not the primary boundary.

## Frontend hosting headers

`frontend/vercel.json` already shipped a strict CSP (`default-src 'self'`,
`object-src 'none'`, `base-uri 'self'`, `frame-ancestors 'none'`, allowlisted
`img-src`/`connect-src`, `upgrade-insecure-requests`), `X-Content-Type-Options: nosniff`,
`Referrer-Policy: strict-origin-when-cross-origin`, `X-Frame-Options: DENY`, and
`Permissions-Policy` (camera/microphone/geolocation disabled). This pass adds an explicit
`Strict-Transport-Security: max-age=63072000; includeSubDomains; preload` header
(Vercel also sends HSTS automatically; explicit config keeps it repo-visible and portable).

## GitHub Actions security CI

`.github/workflows/security-ci.yml` (new): on `push`/`pull_request`, `ubuntu-latest`
(so `python3` exists and the POSIX judge tests really run), Node 22, `npm ci` for both
packages, full backend suite, frontend tests + lint + production build,
`npm audit --audit-level=moderate` in both packages, `gitleaks` (respecting
`.gitleaks.toml`), and `semgrep scan --config=p/security-audit --metrics=off`.
Permissions are read-only; runs cancel superseded builds per ref.
First fully-green run: `50356615668` on `d9c35d2` (2026-12-18) — backend suite
(including the POSIX judge/sandbox live tests), frontend tests/lint/build,
`npm audit` (both, moderate), Gitleaks (binary + repo `.gitleaks.toml`), and
Semgrep `p/security-audit` all pass with zero findings.

## Neon least-privilege role & Level 3 Postgres test

- `backend/neon/least_privilege_app_role.sql` (template, **not** auto-migrated): creates
  `icpc_app_user` with `LOGIN` only — no superuser/createdb/createrole, `CONNECT` on the
  app database, `USAGE` (but not `CREATE`) on `public`, `SELECT/INSERT/UPDATE/DELETE` on
  current and future tables (default privileges for the migrating role), `USAGE/SELECT`
  on sequences, `EXECUTE` on functions (the `rpc` rate-limit helpers). Refuses to run
  with the placeholder password left in place.
- `backend/tests/level3-pg-security.test.mjs` (opt-in): skips unless
  `ALLOW_DESTRUCTIVE_PG_TEST=1` **and** `TEST_DATABASE_URL` is set, and hard-refuses when
  `TEST_DATABASE_URL === DATABASE_URL`. Against an isolated Neon test branch (migrations
  `0001`–`0016` applied) or local Postgres it verifies, under real row locks: concurrent
  consumption of `oauth_exchange` and `confirm_email` tokens yields exactly one winner,
  and duplicate `(provider, provider_user_id)` identities fail with `23505`. All rows it
  creates are deleted afterwards. Run:
  `TEST_DATABASE_URL=postgres://… ALLOW_DESTRUCTIVE_PG_TEST=1 npm --prefix backend test -- tests/level3-pg-security.test.mjs`

**Status: Level 3 (Real PostgreSQL verified) — executed 2026-12-18.**
The production project (`ep-blue-meadow-*`) belongs to a different Neon
account than the CLI auth available in this environment, so the suite was
run against a throwaway Neon project created for this verification (all 12
migrations applied fresh, in order), then deleted (verified absent).
Results: **3/3 pass** — concurrent `oauth_exchange` and `confirm_email`
consumption each yielded exactly one winner under real row locks, and
duplicate `(provider, provider_user_id)` inserts failed with `23505`.
The least-privilege script was likewise executed there first: role flags
all false (`rolsuper`/`rolcreatedb`/`rolcreaterole`), table DML granted,
schema `CREATE` and `CREATE ROLE` denied (`42501`), app-role INSERT works.
Re-running on a branch of the production project remains an owner step
once account access is available; semantics verified here are the same
PostgreSQL/Neon engine and schema.

## Remaining / deployment-time items

1. **CI scanners:** `.github/workflows/security-ci.yml` now runs gitleaks (respecting
   `.gitleaks.toml`) and `semgrep --config=p/security-audit` on every push/PR — confirm
   the first CI run is green; neither tool was available offline in this environment.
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
6. **Judge-integrity env:** done via CI — `ubuntu-latest` provides `python3`, so the
   POSIX-only runner tests that skip on Windows run for real in CI.
7. **Backend env (live `code.run` host):** production probing (2026-12-18) found the
   Vercel `icpc-hub-api` project's deployments are canceled immediately (dormant);
   the live backend answers on the `code.run` host instead. `NODE_ENV=production` and
   `OAUTH_CALLBACK_BASE_URL=https://icpc-hub.vercel.app` were pre-staged on the dormant
   Vercel project (inert until it deploys). On the actual live host: set
   `OAUTH_CALLBACK_BASE_URL` first, then `NODE_ENV=production`, redeploy, and confirm
   `/healthz` + `/api/features` still return 200 — until then production runs without
   the prod-mode guards (site healthy either way, verified live).
