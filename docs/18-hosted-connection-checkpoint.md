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

The project had no application schemas, no application role, no migrations and zero Auth users before setup. Applied the reviewed `0001_foundation.sql` through the Supabase migration tool as `identity_organization_foundation`. Recorded its SHA-256 (`5954dbfd22fd15a4f067ca41b6a9090fcdb4837b8d549c88f069f7ec540f996a`) in the private operator migration ledger. All seven `app` tables have RLS enabled and remain outside the exposed public schema. The runtime role is created without login until its generated credential is applied.

Private runtime password/verifier and operational SQL are prepared under ignored `.local/hosted-runtime.json` and `.local/hosted-runtime-role.sql`. Do not display, commit or return their contents in tool output. Apply the SQL through the authenticated CLI from its file, capturing output internally and printing status only. A previous helper that would have returned credential material in command output was rejected and never executed; do not repeat that approach.

## Earlier authentication attempts (resolved)

Supabase and Render connectors work. Their available tools do not expose all required settings. A checksum-verified Render CLI 2.31.0 is installed in ignored `.tools/render-cli/`; use `RENDER_CLI_CONFIG_DIR` pointing to ignored `.local/render-cli-auth`. Render CLI's first device login ended with `slow_down`; a replacement device authorization is pending. Do not repeatedly retry a failing auth path without diagnosis.

The owner reported saving `.local/hosted-operator.env`, but readback still showed empty key and pooler-host values. Do not overwrite or expose that private file. A visible PowerShell window was opened for the owner's Supabase CLI login; its one-time code belongs only in that window. CLI commands use the pinned Node 24 runtime and `--agent no --output-format text` when interacting with a human. The CLI supports `db query --project-ref ... --file ...` through Management API and `projects api-keys --reveal`; capture any key-bearing response inside a local process and never print it.

The owner then clarified they are away from the computer and using ChatGPT on an iPhone. Stop relying on desktop windows or local file editing. Fresh phone-compatible Supabase and Render approval links were provided. Supabase requires its short, single-use CLI verification code to be relayed back to the waiting authorized CLI; this is distinct from a long-lived API key or password. Do not save that code in project records. No successful CLI sign-in is confirmed yet.

Supabase's security advisor initially flagged mutable lookup paths in `private.actor_id` and `private.elevated`. Added and applied the CLI-generated additive migration `20261027051726_pin_private_function_search_paths.sql` locally and remotely; subsequent hosted security advisories are empty. Anonymous and browser roles are confirmed unable to access the private app schema or signup-bootstrap function. The app runtime's intended function grant is present. This is an advisor result, not a full hosted penetration test.

These historical login attempts are superseded by the confirmed setup below. Ben's real email is still missing; do not invent a verified hosted identity from his Facebook profile or reuse the local reserved address. Keep the existing local `.env.local` and test services separate.

Use a new `v0.1.1` candidate for the current Promoter wording and hosted setup; never move the existing `v0.1.0` tag. Publish only after local/CI checks and hosted configuration are ready. Verify Render reaches `live`, exact commit/version readiness succeeds and hosted sign-in works before claiming online testing is available.

## Candidate verification

Prepared package version 0.1.1 and made the visible version badge/readiness test derive from the package version. Hardened deployment URL validation so malformed secret URLs cannot appear in native URL error messages. The credential scan now checks hosted operator/runtime material by exact value and recognizes Supabase management/Render API key patterns. Formatting/lint, four unit contracts, nineteen real local PostgreSQL security cases, production build/type checking and five existing browser flows passed. Local development remains healthy and separate from the hosted project. No hosted login or Render deployment is claimed yet.

## Confirmed hosted setup, 27 October 2026

Both CLI logins succeeded. Supabase CLI uses its saved OS credential; Render CLI uses ignored `.local/render-cli-auth`. Never return either saved credential or API-key responses in command output. Supabase hosted operations use isolated `--workdir .local/hosted-supabase`, explicit project ref and `db query --linked`; the normal local development project remains separate.

Applied the prepared runtime-role credential file through authenticated CLI, with output captured privately. Verified a session-pooler connection on port 5432 as `app_runtime`, without superuser or BYPASSRLS. Resolve the actual pooler host from the authenticated link cache rather than guessing an AWS hostname. Supabase's public root certificate is committed under `saas/certs/`; its provenance/fingerprint/expiry are recorded there. Hosted connections verify the chain and hostname. Strip URI SSL parameters before passing explicit TLS options so pg cannot discard the trusted CA. No TLS verification bypass is used.

Saved only required web runtime settings on Render; `AUTH_PROVIDERS` is absent and defaults to empty, keeping social providers disabled. Supabase secret/migration credentials are excluded. Auth Site URL and its only callback allowlist entry now use the Render HTTPS origin; email confirmation remains enabled.

Created the authorized Orrin hosted administrator with a generated password, verified password sign-in, and confirmed one active administrator in the database. Created Ozark Mountain Arm Wrestling and its owner membership. Password/journal are only in ignored `.local/admin-logins-hosted.md` and `.local/hosted-admin-bootstrap.json`. Bootstrap persists its private journal before account creation and refuses elevation of an unrelated existing email identity. Ben remains pending a real email. No local fixture identities were copied to the hosted project.

GitHub production variable `RENDER_SERVICE_URL` is set. The deploy-hook secret is still pending owner entry: Render CLI/public API/MCP do not expose retrieval of the hook. The owner can copy it directly from Render Settings to the GitHub production environment; never put it in source/chat. Do not replace this narrow secret with a broad account API token.

The latest hosted security advisor has no database/RLS/function findings; Auth reports leaked-password protection disabled. That check requires Supabase Pro or above, so no plan upgrade was made. See [password-security remediation](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection). Hosted sender and social-provider configuration remain unverified; do not claim arbitrary external email delivery works.

TLS regression tests now cover driver URI parsing, verified remote trust, local development and redacted invalid configuration errors (8 total unit checks). Real local PostgreSQL checks pass (19). Production build/type checking passes after replacing a stale generated `.next` cache that prevented a compiler child process from starting. Browser validation and PR/release checks remain to be completed for this final candidate. No online deployment is claimed until its exact commit is ready and browser login passes.
