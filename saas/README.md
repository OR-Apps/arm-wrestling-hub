# Arm Wrestling Hub

Unreleased **0.10.0 Clubs candidate** adds public club discovery, immediate club publication, private practice details, approved membership and club management. Run locally at `/discover`; [guide 36](../docs/36-club-discovery.md) records implementation and acceptance. Local migration 25 is applied/immutable; hosted stays at 24. Apple enrollment is pending, so real map/place-search verification and production rollout are still required. Lists and manual coordinate entry work without Apple configuration. [Apple setup](../docs/club-discovery/apple-maps-setup.md) keeps signing keys in ignored files/server settings.

Released **0.9.0** adds optional private birth dates to signup/My profile, editable and clearable at any time, with eight-digit numeric entry and safe reuse in new self-registrations. Existing tournament dates/results remain unchanged. All 24 migration hashes, 230 units, 145 database checks, 22 browser flows, Linux/Windows release checks and both online administrators pass. [Guide 35](../docs/35-numeric-birth-date-entry.md) records the exact rollout.

Adding another developer or agent? Start with root `AGENTS.md` and [the collaboration handoff](../docs/34-multi-agent-collaboration.md) for repository access, independent working copies, a first discovery assignment and the shared verification/release process.

Released **0.8.1** fixes reversed color seams on gradient buttons, changes tournament tabs to Pullers and retires all 292 sample events. The 113 puller reference samples remain. The expressly authorized completed DEMO is in recoverable Trash with its entries/results retained; the other real event is unchanged. All 23 migration hashes match and both administrators pass online. [Guide 33](../docs/33-button-edges-pullers-and-sample-retirement.md) records the exact tagged rollout and passing acceptance.

Released **0.8.0** applies the owner’s TerraShade-inspired navy/cyan/violet theme, bundled licensed Inter, rounded controls and current-destination navigation across the app. Dark default, saved light appearance, private contacts and tournament behavior remain. Local and release checks pass206 unit cases,134 database checks plus imports and 21 browser flows; both online administrators, public/signup/font/mobile checks and sequential privacy smokes pass. See [guide 32](../docs/32-terrashade-theme.md) for palette/provenance, sampled contrast and exact deployment evidence. No schema or API change was needed; 22 migrations remain immutable.

Released **0.7.0** clarifies tournament publication and registration, adds one-step creation/opening, visible status buttons, public browsing for every account and recoverable tournament Trash. Read [checkpoint 31](../docs/31-tournament-publication-and-trash.md) for the walkthrough, permission boundaries and verified rollout. PR 33, published-tag workflow 40780731741 and the exact Render deployment pass; all 22 migration hashes match. Acceptance passes 206 unit cases,134 PostgreSQL checks plus imports and 20 browser flows, with both online administrators and unchanged existing events.

Released **0.6.2** makes eligible puller profiles public without a signup or profile visibility choice; account email and cell number remain private. It preserves event-specific registration privacy and challenge preferences. See [checkpoint 30](../docs/30-public-puller-profiles.md) for compatibility, safety checks and verified rollout evidence.

Released **0.6.0** adds staged tournament creation, selectable division/weight presets, visible Arm/Division/Weight filters, a flat entrant review, editable schedule/rules, podium medals and version-preserving pre-start reshuffling. See [checkpoint 29](../docs/29-tournament-setup-filters-and-presets.md) for the owner walkthrough, compatibility details and verified release evidence. Acceptance passes 199 unit cases,119 database checks plus historical imports and 19 browser flows, Linux/Windows production checks, both online administrators and hosted setup/privacy/signup/mobile checks. All 19 migration hashes match locally/hosted; the retained DEMO results are unchanged and the four new Roadmap features are complete/live.

Released version **0.2.0** adds real tournaments, self/assisted registration, shareable registration links, downloadable QR codes/print flyers, fixed double-elimination brackets, corrections, tables/live displays, user administration and action-enabled support sessions. Accounts, private profiles and promoter approval/suspension remain functional. See [the implementation checkpoint](../docs/20-tournament-implementation.md) for verified coverage and actual deployment state.

Released **0.3.0** adds public promoter profiles/social links, a public Roadmap with administrator tracking tools, and clearly labeled event/puller sample catalogs. **Follow emails are in Backlog**: opt-in/queue/delivery gates default off and the worker stays stopped. Read [checkpoint 23](../docs/23-roadmap-and-samples.md) for actual validation/release state and the owner's authorization to show labeled samples locally and on Render.

Released **0.4.0** adds opt-in puller profiles, sanitized profile photographs, nickname/state/social links, navigable registration/bracket/result identities, in-app supermatch challenges and approved promoter affiliations. Signup collects starter profile preferences; My profile completes the public profile separately from private contact details. Promoter application approval creates an editable draft profile for its owner. All 17 migrations are applied locally and hosted; both administrators passed online checks. See [checkpoint 25](../docs/25-puller-profiles-and-tournament-acceptance.md) for exact release evidence and limits. Supermatch scheduling/scoring and follow emails remain deferred.

## Windows local setup

Released **0.4.2** fixes a proven difference between server/browser country labels using committed generated metadata, and keeps shared account forms inactive until their handlers are ready. Forms explicitly use POST. The original optional-phone/immediate-signup requirements are unchanged. All 16 browser flows and both hosted administrator checks pass. See checkpoint 26 for exact PR/release evidence and metadata generation; no database migration or account change was required.

Released **0.4.1** makes phone optional, adds an international phone-country selector defaulting to United States (+1), and defers signup email verification locally and hosted at the owner's request. Signup signs in immediately using a provider-issued session. Email verification is future Roadmap work; account/session/RBAC checks remain enforced. See [checkpoint 26](../docs/26-signup-phone-and-email-deferral.md) for current local/hosted configuration and release evidence, including the separate permission needed for a pre-existing pending signup.

For agent work, first follow [the reproducible skill setup](../docs/24-agent-reliability-and-skills.md). From the repository root with Node 24.22.1, run `node tooling/agent-skills/manage.mjs install` and `node tooling/agent-skills/manage.mjs verify`. The offline catalog is versioned; `.agents/skills/` is an ignored local installation. This setup does not start services or change application dependencies.

Before changing Next.js code, read this installation's `node_modules/next/AGENTS.md` and relevant `node_modules/next/dist/docs/` guides (paths relative to `saas/`). Use newly installed docs after any approved framework update; generic React skills supplement them.

Use Node **24.22.1**, npm 11 and Docker Desktop with Linux containers running. A verified portable Node is available in the original workspace under ignored `.tools/node-v24.22.1-win-x64/`; a fresh clone needs its own Node installation. Do not use the machine's old Node 21.

From PowerShell in `saas/`:

```powershell
npm ci --no-audit --no-fund
npm run check:environment
npm run services:start
npm run setup:local
```

Setup captures CLI keys without printing them, applies additive checked migrations and writes ignored `.env.local`. It creates a non-owner runtime database login with a random password. Re-running setup preserves existing credentials. Never commit `.env.local`, `.local/`, database files or provider keys. The operator environment contains Auth administration and migration keys; the deployed web service does not need those keys.

Create ignored `../.local/admin-identities.json` with exactly two objects containing `name` and `email`. Use real email addresses for hosted accounts. Then:

```powershell
npm run admins:bootstrap
npm run db:seed:local
npm run build
npm start
```

Open <http://127.0.0.1:3000>. The two random administrator passwords are written only to ignored `../.local/admin-logins-local.md`. Bootstrap never replaces an existing password or promotes an existing ordinary account based on an email match. Both requested administrators now use owner-supplied real emails locally and on the hosted project. Ben's initial local placeholder was replaced with explicit approval while preserving his local password and grants. Hosted credentials are separate in ignored `../.local/admin-logins-hosted.md`. A social profile URL is not proof of account ownership.

Local recovery messages are available at <http://127.0.0.1:54324>. No real emails are sent by this local mail service. Signup confirmation is currently disabled by owner request; new users sign in immediately, without proving inbox ownership. Admin bootstrap explicitly provisions operator-owned accounts. Restart local services after changing `supabase/config.toml`; preserve existing volumes and data. Hosted Auth settings are separate and must not receive the full local configuration.

## Commands and files

`npm run dev` runs local development; `npm run build` compiles production; `npm start` keeps a Node server running on `0.0.0.0:$PORT` (default 3000). The start command is a real HTTP process, not an echo command.

`package.json` and `tsconfig.json` use standard JSON and therefore cannot contain comments. Their scripts and strict compiler options are explained here. TypeScript, SQL, styles, scripts and workflow files include source comments describing purpose/security boundaries. Framework-generated `next-env.d.ts` is managed by Next.js.

- `src/server/`: verified Auth, current activation/role checks, private transactions and HTTP boundaries.
- `src/contracts/`: strict input schemas; user requests cannot specify admin roles.
- `src/domain/`: deterministic bracket graph, eligibility/time-zone rules, QR encoding and safe CSV cells. The bracket engine is independent of page rendering.
- `src/db/schema.ts`: typed Drizzle projections. `db/migrations/` is authoritative for constraints, RLS and grants.
- `src/app/`: public/account/workspace/admin screens, callback and API routes.
- `scripts/`: cross-platform local setup, operator bootstrap, migrations, credential scanning and exact-commit release deployment.
- `supabase/config.toml`: isolated local services with email confirmation and a local inbox.

## Verify

```powershell
npm run lint
npm run typecheck
npm test
npm run test:integration
npm run build
npm run test:e2e
node scripts/scan-secrets.mjs
```

Integration tests require local services and refuse remote database/Auth URLs. They use the actual `app_runtime` login and write synthetic browser-test identities to ignored `../.local/e2e-fixture.json`. They never read the two real administrator passwords. The browser suite normally needs `npx playwright install chromium`; on the original Windows machine, set `PLAYWRIGHT_CHROME_PATH` to the installed Chrome executable to reuse it. Browser traces/HAR are disabled to avoid recording session cookies and form payloads. Local fixture users are retained for inspection; reinitializing local services is a deliberate operator task, not an automatic destructive test step.

The integration suite writes a safe summary under `docs/evidence/`. Passing local checks does not claim a production penetration test, disaster-recovery rehearsal or full Phase 2A completion.

The integration runner executes the foundation, tournament/security and historical-import suites sequentially against local services. Browser tests cover registration return paths, actual SVG/PNG decoding, print/mobile layout, the reset final, user deactivation, support actions/attribution/stale tabs and expiry. The new pinned `qrcode-generator` dependency encodes QR codes locally; development-only `jsqr` independently decodes their output. Both use the MIT license. Standard JSON dependency/fixture files deliberately contain no comments.

## Tournaments and support

Open **Tournaments → Create tournament**. Administrators select any promoter; promoter owners/admins select their own. Configure divisions, publish and open registration. **Share & QR** provides the official link, native phone sharing, SVG/PNG downloads and a public-only print flyer. **Registration**, **Bracket management** and **Announcer & tables** retain the old competition workflows with separate event identifiers, bounded roles and concurrent-update protection.

**Users & roles** is administrator-only. It supports account activation, platform access, promoter memberships and support sessions. Support requires a recent sign-in and reason, lasts at most 15 minutes, uses the selected user's current permissions, shows a persistent exit banner and records both identities. Support cannot change passwords, account security or platform roles, target another administrator, or nest sessions. Deactivation revokes older application sessions even after restoration; sign in again to resume.

Historical SQLite import is an operator tool with dry-run by default. Read [the API/operator guide](../docs/21-tournament-api-and-import.md) before applying a consistent backup. Original source files and databases are never edited.

Run `npm run db:seed:promoters` for the curated local promoter directory, `npm run db:seed:roadmap` for initial tracking items (preserving edits), and `npm run db:import:samples` for ignored puller JSON only. The default is `../additional_AW_data/pullers_from_events.json`; `--pullers` selects another file. Sample events are retired; `--events` is rejected and the database blocks old event imports. Remote import additionally requires `CONFIRM_HOSTED_SAMPLE_IMPORT=yes`; only use it with the owner's explicit sample-publication authorization. Standard JSON scripts contain no comments; this guide and `data/README.md` explain their behavior. The importer creates reference summaries only, with no accounts/rosters/results/ratings. Both raw source folders and screenshots stay ignored.

Do not run a follow-email worker while the feature is backlogged. `notifications:local` exits paused when its database gate is off. Default integration/browser suites validate that disabled state; previous positive delivery tests are preserved under `tests/backlog/` for future explicit testing. Auth confirmation/recovery emails are separate and remain available.

## Hosting and releases

The registration desk connects draft setup, class review, publish/open, share/QR and existing-account or walk-in entry. [Guide 27](../docs/27-tournament-registration-workflow.md) records the accepted search/privacy policy, operator walkthrough, tests and actual release state. Eligible account names are searchable only by that event's registration managers; contact details stay private. Its generated API slice is [registration.openapi.json](api/registration.openapi.json), with schema drift checked in unit tests.

Read [release and Render setup](../docs/17-release-and-render.md). Production deployment is separate from development pushes. Social providers require actual Supabase provider setup; disabled provider buttons remain labeled coming soon. MFA is deferred.

Hosted setup status is recorded in [the connection checkpoint](../docs/18-hosted-connection-checkpoint.md). The server uses the public certificate in `certs/` to verify Supabase database TLS; ship this directory with the application. Certificate and hostname verification stay enabled even if conflicting SSL options appear in the connection URI. Local loopback connections preserve the isolated development configuration.
