# ICPC Hub — Security Brief (1 page)

Independent local pentest (mocked DB/providers) found and we fixed real flaws:

## Fixed flaws

- **H2 — OAuth pre-account takeover.** An attacker could pre-register an
  unconfirmed password account using a victim's email; when the victim later
  signed in with Google/GitHub, the app silently linked the OAuth identity to
  that account while leaving the attacker's password and prior sessions active.
  Fix: unconfirmed accounts have their password wiped and sessions revoked upon
  verified OAuth takeover; confirmed password accounts refuse silent linking;
  identity races re-bind safely on `23505`; state+nonce are DB-backed,
  hash-only, and single-use (migration `0016_oauth_states`).
- **F-01 — one-time token race.** OAuth exchange / email confirmation /
  password reset tokens were read-then-updated, so two concurrent requests
  could both spend the same token and mint two sessions. Fix: single atomic
  `UPDATE … WHERE used_at IS NULL … RETURNING`, exactly one winner — proven
  under real PostgreSQL row locks (Level 3, below) and in mocked bursts.
- **F-02 — proxy/header trust & brute force.** `TRUST_PROXY` was trusted
  blindly, letting clients forge `X-Forwarded-For` to reset IP rate limits.
  Fix: default off with header stripping, production boot fails fast when
  misconfigured, and a second limiter keyed by normalized email caps
  account-level brute force across rotating IPs (durable store included).
- **F-03 — OAuth host-header redirect.** `redirect_uri` was built from the
  request `Host` header. Fix: production requires an explicit fixed
  `https://` `OAUTH_CALLBACK_BASE_URL`; no Host fallback in production, ever.
- **Mass assignment.** Request schemas now reject unknown fields
  (`strictObject`) — `role`, `verdict`, `points`, `email_confirmed_at`,
  `is_admin` and friends can never be smuggled through create/update payloads.
- **Judge isolation.** Student code never runs on the API host: a signed-reply
  runner inside a `--network none`, read-only, cap-dropped, tmpfs-bounded
  container with rlimits, process-group timeout kills, file-capped output,
  and an allowlisted child environment (no secrets, ever). Judge0 fallback
  is polling-only with server-side keys; hidden tests never leave to public
  judges without an explicit opt-in flag.
- **Frontend.** Strict CSP/HSTS/`nosniff`/frame denial on both tiers,
  `safeHref` guard for server-provided external links (no `javascript:`),
  zero `dangerouslySetInnerHTML`, zero audit vulnerabilities.

## Proof levels

- **Level 3 (real PostgreSQL):** concurrent token consumption on real row
  locks → exactly one winner (`oauth_exchange`, `confirm_email`); duplicate
  `(provider, provider_user_id)` identities → `23505`. Least-privilege role
  script executed and verified (`42501` on DDL/`CREATE ROLE`, DML works).
- **Level 2 (mocked integration):** full route-level matrices — IDOR 3×3
  (anon/owner/other × own/other/missing), OAuth takeover scenarios, forged
  verdict rejection (no client verdict path exists).
- **CI (Linux):** backend + frontend suites, lint, build, `npm audit`,
  Gitleaks, Semgrep — all green; POSIX judge sandbox tests execute live
  (env isolation, output flood, timeout tree-kill).

## Known trade-off (documented, planned)

Sessions use Bearer tokens in `localStorage`. They are protected by a strict
CSP, `safeHref`, and a zero-`innerHTML`-sink frontend, but an httpOnly,
`Secure`, `SameSite=Lax` cookie migration is the planned post-release step
(the OAuth nonce cookie already follows exactly those flags).

*Verification is reproducible locally: `npm --prefix backend test`,
`npm --prefix frontend test`, and `.github/workflows/security-ci.yml`.*
