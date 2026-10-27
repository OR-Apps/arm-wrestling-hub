# Hosted Supabase and Render connection checkpoint

## Confirmed target and authorization

The owner asked to connect the existing Supabase project and Render service for online testing. Continue using reviewed branches/PRs and a versioned published release. No new paid resources or plan changes are authorized or required.

- Supabase project: `damxnimmxoamakghmazm`, Arm Wrestling Hub, `us-east-1`, healthy.
- Supabase API origin: `https://damxnimmxoamakghmazm.supabase.co`.
- Render workspace: **My Workspace**, `tea-dbg11jqfngtc738bspgg`, explicitly confirmed by the owner after an initial selection correction.
- Render service: `srv-dbg1o3d9fdbs73cgs310`, `arm-wrestling-hub`, free Node web service in Ohio, linked to `OR-Apps/arm-wrestling-hub` / `main`.
- Public URL: `https://arm-wrestling-hub.onrender.com`.
- Auto-Deploy is verified Off. The existing service now uses root `saas`, build `npm ci --no-audit --no-fund && npm run build`, start `npm start`, and health `/api/health`.

## Hosted database work completed

The project had no application schemas, no application role, no migrations and zero Auth users before setup. Applied the reviewed `0001_foundation.sql` through the Supabase migration tool as `identity_organization_foundation`. Recorded its SHA-256 (`5954dbfd22fd15a4f067ca41b6a9090fcdb4837b8d549c88f069f7ec540f996a`) in the private operator migration ledger. All seven `app` tables have RLS enabled and remain outside the exposed public schema. The runtime role was initially created without login; its private credential is now applied and verified.

Private runtime password/verifier and operational SQL remain under ignored `.local/hosted-runtime.json` and `.local/hosted-runtime-role.sql`. Do not display, commit or return their contents in tool output. The SQL was applied through the authenticated CLI from its file, capturing output internally and printing status only. A previous helper that would have returned credential material in command output was rejected and never executed; do not repeat that approach.

## Authentication history and migration security

Supabase and Render connectors work. Their available tools do not expose all required settings. A checksum-verified Render CLI 2.31.0 is installed in ignored `.tools/render-cli/`; use `RENDER_CLI_CONFIG_DIR` pointing to ignored `.local/render-cli-auth`. Initial device-login attempts expired or returned `slow_down`; both replacement CLI sign-ins succeeded. Do not restart login simply because historical attempts failed.

The earlier `.local/hosted-operator.env` remained empty; successful CLI access made manual key copying unnecessary. Do not overwrite or expose that private file. CLI commands use the pinned Node 24 runtime. The CLI supports `db query --linked --project-ref ... --file ...` through Management API and `projects api-keys --reveal`; capture any key-bearing response inside a local process and never print it.

The owner completed phone-compatible sign-in approvals while away from the computer. One-time codes are not saved in project records. Do not make desktop-only manual steps a prerequisite when an authorized CLI operation is available.

Supabase's security advisor initially flagged mutable lookup paths in `private.actor_id` and `private.elevated`. Added and applied the CLI-generated additive migration `20261027051726_pin_private_function_search_paths.sql` locally and remotely; subsequent hosted security advisories are empty. Anonymous and browser roles are confirmed unable to access the private app schema or signup-bootstrap function. The app runtime's intended function grant is present. This is an advisor result, not a full hosted penetration test.

The owner supplied Ben's real email on 27 October 2026. Both hosted administrators are provisioned; do not infer identities from social profiles. Keep the existing local `.env.local` and test services separate.

Use immutable `v0.1.1` for the current Promoter wording and hosted setup; never move existing version tags. Verify Render reaches `live`, exact commit/version readiness succeeds and hosted sign-in works before claiming online testing is available.

## Candidate verification

Package version 0.1.1 drives the visible version badge/readiness test. Deployment URL validation prevents malformed secret URLs appearing in native URL errors. The credential scan checks hosted operator/runtime material by exact value and recognizes Supabase management/Render API key patterns. Formatting/lint, eight unit checks, nineteen real local PostgreSQL security cases, production build/type checking and five browser flows passed. Local development remains healthy and separate from hosted data. PR #10 merged as `6290cb69872db152c40c551317840eeabc400d2a` after Linux and Windows CI passed; main checks also passed.

## Confirmed hosted setup, 27 October 2026

Both CLI logins succeeded. Supabase CLI uses its saved OS credential; Render CLI uses ignored `.local/render-cli-auth`. Never return either saved credential or API-key responses in command output. Supabase hosted operations use isolated `--workdir .local/hosted-supabase`, explicit project ref and `db query --linked`; the normal local development project remains separate.

Applied the prepared runtime-role credential file through authenticated CLI, with output captured privately. Verified a session-pooler connection on port 5432 as `app_runtime`, without superuser or BYPASSRLS. Resolve the actual pooler host from the authenticated link cache rather than guessing an AWS hostname. Supabase's public root certificate is committed under `saas/certs/`; its provenance/fingerprint/expiry are recorded there. Hosted connections verify the chain and hostname. Strip URI SSL parameters before passing explicit TLS options so pg cannot discard the trusted CA. No TLS verification bypass is used.

Saved only required web runtime settings on Render; `AUTH_PROVIDERS` is absent and defaults to empty, keeping social providers disabled. Supabase secret/migration credentials are excluded. Auth Site URL and its only callback allowlist entry now use the Render HTTPS origin; email confirmation remains enabled.

Created the authorized Orrin hosted administrator, then Ben after the owner supplied his real email. Both have generated passwords and active full platform administrator grants; a database query confirms exactly two active confirmed platform administrators. Created Ozark Mountain Arm Wrestling and its owner membership. Passwords/journals are only in ignored `.local/admin-logins-hosted.md`, `.local/hosted-admin-bootstrap.json` and `.local/hosted-admin-ben.json`. Bootstrap persists its private journal before account creation and refuses elevation of an unrelated existing email identity. No local fixture identities were copied to the hosted project.

GitHub production variable `RENDER_SERVICE_URL` is set. The owner saved `RENDER_DEPLOY_HOOK` as a **repository secret**, verified by name only. The existing production job can read repository secrets; no duplicate environment secret is required. Render CLI/public API/MCP do not expose hook retrieval. The hook value stays outside source/chat. Do not replace this narrow secret with a broad account API token.

The latest hosted security advisor has no database/RLS/function findings; Auth reports leaked-password protection disabled. That check requires Supabase Pro or above, so no plan upgrade was made. See [password-security remediation](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection). Hosted sender and social-provider configuration remain unverified; do not claim arbitrary external email delivery works.

TLS regression tests cover driver URI parsing, verified remote trust, local development and redacted invalid configuration errors. Production build/type checking passed after replacing a stale generated `.next` cache that prevented a compiler child process from starting. A private local browser smoke against hosted data passed readiness, real admin sign-in, HttpOnly cookies, promoter visibility and logout. All 196 original source hashes remain unchanged.

## Published release

Published [v0.1.1](https://github.com/OR-Apps/arm-wrestling-hub/releases/tag/v0.1.1) on 27 October 2026. [Release workflow 40514556043](https://github.com/OR-Apps/arm-wrestling-hub/actions/runs/40514556043) passed its Linux, Windows and deployment jobs. The workflow used the repository secret successfully and deployed the exact tag commit.

Render deployment `dep-dbgamc0m7kps73btb6s0` reached **live** at 08:47 Central on 27 October 2026 (`2026-10-27T13:47:38Z`). `/api/ready` returned HTTP 200 with `ready=true`, `configured=true`, version `0.1.1`, and exact commit `6290cb69872db152c40c551317840eeabc400d2a`. Public URL: https://arm-wrestling-hub.onrender.com .

A private browser smoke against the public HTTPS site passed real administrator sign-in, administration access, Ozark Mountain Arm Wrestling visibility and sign-out. Auth cookies were Secure, HttpOnly and SameSite=Lax; no traces, screenshots, passwords or cookies were recorded. Render Auto-Deploy was reconfirmed Off after deployment. The ordinary local app remains separate at http://127.0.0.1:3000 .

Ben's public-browser sign-in, administration access, promoter visibility, Secure/HttpOnly/SameSite cookies and sign-out also passed. With separate explicit owner approval, replaced his reserved local email while preserving his user ID, password, administrator grant and memberships; local sign-in with the existing password passed. Updated ignored identity and credential records. No email was sent and no application release was needed for account provisioning.

See [online testing](19-online-testing.md) for the first walkthrough and private credential-file locations. The verified scope is account/admin testing. Real external email delivery, provider sign-in and tournament operations remain the limits listed above; no claim of full legacy parity is made.
