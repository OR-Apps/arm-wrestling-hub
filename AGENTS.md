# Project continuation guide

Active candidate **v0.6.1** on `feat/public-puller-profiles`: the owner explicitly made all eligible user/puller profiles public while requiring account email and cell number to stay private. Read `docs/30-public-puller-profiles.md`, which supersedes earlier opt-in/private-puller policy. The locally applied additive migration `20261028171746_public_puller_profiles.sql` is immutable; local ledger20, hosted19. Existing stored profile choices are not rewritten; eligibility still excludes inactive/unconfirmed/banned accounts. Tests cover public signup, legacy private preferences, private contact projections and account-status guards. Hosted rollout and final check results remain pending. Never identify or change the separately blocked pending hosted signup, modify existing tournament data, restart follow email delivery, or move release tags.

Latest application release: **v0.6.0** at `1ece808d9fe558d00be14a88c32d120c27ad2c2b`, PR 28 / checks 40644668965, successful release workflow 40728647317, live Render deployment `dep-dbh2e3ui0phs73ckfbd0`. Read `docs/29-tournament-setup-filters-and-presets.md`. Upper-limit class names (176 means166–176; next177–187), promoter-configured Youth ages, visible filters, competitive division groups, preset wizard, flat entrant review, schedule/rules, medals and version-preserving pre-start reshuffle are implemented. All 19 migration hashes match locally/hosted; new SQL is immutable. Acceptance:199 units including 132 frozen Flask cases,119 database checks plus imports,19 browser flows and production checks. Hosted setup/results/registration/privacy/signup/mobile checks pass; both online administrators pass and all four new Roadmap features are complete/live. Seven pre/post migration data digests match; the retained hosted DEMO remains completed revision 45 and the earlier draft revision 2. Pending signup is untouched; follow emails remain off. Supabase migration MCP returned expired request state without applying; isolated CLI dry-run/db push with baseline guard and audit succeeded. Do not rerun its rollout.

Latest hosted operation: owner explicitly authorized a full Render DEMO tournament rehearsal on 27 October 2026. It completed on unchanged v0.5.1: unlisted event `e0e40343-a5b7-44c8-bf1e-2a38fc713f67`, five DEMO competitors (two existing account links/three walk-ins), ten entries, seventeen UI-scored matches, both arms finalized, revision 45. Right played its reset final; Left finished without one. Results/privacy/exports/QR/mobile and unchanged prior-event revision checks pass. Read `docs/28-render-tournament-rehearsal.md` before touching these retained test records. This supersedes earlier read-only hosted-test limits only for this expressly requested DEMO, not the default local integration guards or the separately blocked pending signup. No application/schema/credential/role/deployment change was needed.

Previous registration release was **v0.5.1**, exact commit `9b6f67913d731919aa085e1d5d5f69a8c12bb699`, successful workflow `40621026169`, live Render deployment `dep-dbglt0142hec73df9h5g`. Read `docs/27-tournament-registration-workflow.md`. All 18 migration fingerprints match locally/hosted. The registration desk connects setup/open/share/account or walk-in entry; the owner approved eligible active account names with private contacts hidden. Private entrants see only their own registration, and tournament lists enumerate display fields without creator Auth IDs. Acceptance passes 188 units/105 database checks/historical imports/18 browser flows. Both real administrators, hosted registration/privacy/mobile and signup controls pass. Roadmap is complete/live; follow emails stay off. Keep all published tags and applied SQL immutable; the separately blocked older pending signup remains untouched.

Signup behavior shipped in v0.4.2 and remains documented in `docs/26-signup-phone-and-email-deferral.md`: phone is optional with a United States (+1) country selector, and signup email verification is deferred locally and hosted. Country labels are deterministic and forms wait for handlers before accepting input/submission. New accounts use Supabase auto-confirmation and receive a real session; identity/session/activation/RBAC checks remain enforced. One pre-existing pending signup requires separate permission before any identifying lookup or confirmation change; automatic approval review rejected those actions, which did not execute. The permission question remains unanswered. This supersedes older signup-confirmation requirements; follow emails remain disabled.

Puller/tournament feature evidence remains in `docs/25-puller-profiles-and-tournament-acceptance.md`. That increment brought the ledger to 17; current total 18 is recorded in guide 27. Opt-in identities/photos, challenges/acceptance only, approved non-staff affiliations and both-arm synthetic tournament acceptance remain supported. Follow emails, MFA and supermatch scheduling/scoring stay deferred.

Inspect Git status and recent commits first. Read `docs/16-implementation-log.md`, `docs/17-release-and-render.md` and `saas/README.md` before continuing. For current product/release state, read `docs/29-tournament-setup-filters-and-presets.md`; for agent setup, read `docs/24-agent-reliability-and-skills.md`.

## Current state and instruction precedence

- Latest verified application release is **v0.6.0** at `1ece808d9fe558d00be14a88c32d120c27ad2c2b`, release workflow `40728647317`, Render deployment `dep-dbh2e3ui0phs73ckfbd0`. All **19 migrations** match locally/hosted. Guide 29 records setup presets, visible filters, entrant review, schedule/rules, medals, pre-start reshuffle and exact acceptance. Both administrators and hosted setup/results/privacy/signup/mobile checks pass. Existing tournament/draw/results digests are unchanged; Roadmap has 35 items with the four new features complete/live. Auto-Deploy stays Off. Earlier release paragraphs below describe preserved history.
- Follow emails remain **Backlog**, disabled in UI/API/SQL/worker with 0 pending deliveries at that checkpoint. Do not restart the mail worker. Sender/worker configuration does not gate unrelated releases. Auth confirmation/recovery email is separate; external sender delivery still requires verification. MFA remains deferred.
- Checkpoint 29 supersedes earlier release/candidate state; checkpoint 26 retains the current deferred signup-confirmation policy. Checkpoint 23 retains sample-import and deferred follow-email evidence. Earlier candidate paragraphs are historical; do not treat them as current setup instructions. Read checkpoints 20/21/25/27 for tournament behavior and remaining real-data, event-day, load and restore acceptance gates. Never claim IFA certification or a tested real-event cutover.
- Explicit current user instructions govern the task. Apply this project's architecture and security requirements when adapting generic skill examples; use installed-version framework documentation for API behavior. A skill's sample implementation does not authorize new frameworks, broader grants, hosted mutations or unrelated product changes. If current requirements cannot be reconciled, identify the specific conflict before taking the dependent action.

## Continuation and operating boundaries

- The working application is in `saas/`; original Flask and reference source directories must stay unchanged and ignored.
- Use pinned Node 24.22.1. The original Windows workspace has a checksum-verified portable runtime in ignored `.tools/node-v24.22.1-win-x64/`.
- Add explanatory purpose/security comments to new code. JSON cannot contain comments; explain it in the relevant Markdown documentation.
- Never stage `.local/`, `.env.local`, credentials, runtime databases, browser profiles or `.tools/`. Run `node saas/scripts/scan-secrets.mjs` from the root before committing. Never print credential file contents.
- Use feature/fix branches, PRs and applicable checks. Production deployment happens only when a matching versioned GitHub Release is published, not from ordinary branch pushes. Existing Render Auto-Deploy is confirmed Off.
- GitHub's Free plan rejected private main-branch protection. The `production` environment is restricted to `v*` tags; do not claim required branch reviews are enforced.
- Hosted Supabase project `damxnimmxoamakghmazm` is connected to the existing Render service. Checkpoint 18 preserves initial connection history; `docs/19-online-testing.md` is the owner walkthrough and checkpoint 27 holds latest release evidence. Never deploy local keys or assume hosted credentials; a draft release is not a completed deployment.
- Both requested administrators are provisioned locally and on the hosted project using owner-supplied real email addresses. Ben's former local placeholder was replaced with explicit approval; his local password and grants were preserved. Credentials remain only in ignored files. Never infer identity or email from a social profile.
- Apply additive migrations as an operator. Never edit an applied migration or use owner/service credentials for ordinary app queries. Integration tests refuse remote data services.
- Keep dark mode as default, the Ozark Mountain Arm Wrestling demo name, email/password login, private contact-only phone numbers and optional social buttons first. MFA is deferred.
- Product copy uses **Promoter / Promoters**, including navigation, headings, form labels and messages. Internal organization identifiers remain compatible.
- Tournament/registration/bracket/table/share/QR/user-management/support modules first shipped in v0.2.0. Its nine tournament migrations are included in the current total of 17; do not reapply or edit any applied migration.
- Update the implementation log with material changes, exact validation, limits and the next milestone. Keep secrets out of those records.
- Preserve ignored `other_data/` and `additional_AW_data/`; raw data/screenshots stay excluded from Git. Owner authorized clearly labeled samples locally and on Render; use operator imports rather than committing source data. External owned/requestPending flags grant no access. Samples create no accounts, ratings, registrations or inferred affiliations. Roadmap is public with administrator-only editing.

Do not edit applied migrations, restart the mail worker or move version tags.

## Agent skill installation and routing

- Reviewed skill sources live in `tooling/agent-skills/catalog/`; `.agents/skills/` remains an ignored local installation. From the repository root with pinned Node, run `node tooling/agent-skills/manage.mjs install`, then `node tooling/agent-skills/manage.mjs verify`. Installation is offline, checks all files against `manifest.json` and refuses edited installed files by default. Do not bypass mismatches by downloading latest skills or blindly regenerating hashes; follow guide 24's review/update procedure.
- Load the relevant installed `SKILL.md`, not every skill/reference on every task. Use `armwrestling-tenant-security` for private access/context/support/caching; `armwrestling-tournament-operations` for registration/bracket/scoring/tables/import changes; `armwrestling-tournament-ux` for athlete and event-day interaction. These project skills supplement the seven generic skills named below.
- Keep the TypeScript Playwright suite and its local fixtures/configuration. The generic `webapp-testing` Python scripts are optional helpers, not a replacement runner. Prefer visible-state/response assertions to its `networkidle` examples on polling pages; retain private artifacts and disabled traces/HAR/video.
- React 19 supports `useContext`; the composition skill's preference for `use()` does not require mechanical conversion. Cross-request caching guidance must not weaken current authorization/support checks. PostgreSQL examples must preserve `app_runtime`, transaction-local actor context and existing browser-role grant restrictions.

## Next.js installed-version documentation

Read `saas/node_modules/next/AGENTS.md` and the relevant guide under **`saas/node_modules/next/dist/docs/`** before changing Next.js code. This path is resolved from the repository root; the package lives under `saas/`. Run the pinned dependency installation in `saas/` if bundled docs are missing, and verify the installed version against `saas/package.json` rather than guessing APIs.

For the current Next.js 16.4.3 baseline, consult the App Router guides for async request APIs (`cookies`, `headers`, `params`, `searchParams`), `proxy.ts`, Server/Client Components, caching/revalidation and Turbopack. Existing auth/private response cache boundaries take precedence over generic performance recipes. Keep ESLint as its separate check. Future dependency updates must use their newly bundled docs. This pointer does not authorize an upgrade, development-server startup, telemetry/feedback submission or deployment.

## Arm Wrestling SaaS Engineering Standards

This is a multi-tenant tournament management SaaS application.

Before starting implementation:
- Review existing architecture and preserve working functionality.
- Discover and apply relevant skills in `.agents/skills` after installation/verification.
- Do not introduce new frameworks without evaluating the existing stack.

### UI and UX
- Use frontend-design for new page and interface design.
- Use web-design-guidelines for accessibility and usability reviews.
- Use vercel-react-best-practices for React rendering and performance.
- Use vercel-composition-patterns for reusable components.
- Prioritize mobile usability for athlete registration.
- Design promoter workflows for reliable live-event operation.

### API and Database
- Use openapi-spec-generation when designing or changing APIs.
- Use supabase-postgres-best-practices for PostgreSQL work.
- Require authorization for all private or administrative resources.
- Enforce organization and tournament access boundaries.
- Use transactions for operations requiring consistency.
- Prevent duplicate registrations and inconsistent match results.

### Testing
- Use webapp-testing for UI and end-to-end validation, with the project adaptations above.
- Test organization isolation and role permissions.
- Test athlete registration and tournament management.
- Include failure, loading, and empty states.

### Development Process
- Explain important architectural decisions.
- Prefer incremental changes to wholesale rewrites.
- Never delete existing data without explicit approval.
- Do not expose secrets in source code or logs.
- Validate changes with the available tests and type checks.
