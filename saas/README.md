# Arm Wrestling Hub

Released version **0.2.0** adds real tournaments, self/assisted registration, shareable registration links, downloadable QR codes/print flyers, fixed double-elimination brackets, corrections, tables/live displays, user administration and action-enabled support sessions. Accounts, private profiles and promoter approval/suspension remain functional. See [the implementation checkpoint](../docs/20-tournament-implementation.md) for verified coverage and actual deployment state.

The working **0.3.0 candidate** adds a redesigned public Promoters directory, public profiles/social links, saved follows, owner announcements and locally captured notification emails. The owner selected local email testing first; online production remains v0.2.0. Read [checkpoint22](../docs/22-promoter-directory.md) before continuing or releasing this candidate.

## Windows local setup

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

Local confirmation/recovery messages are available at <http://127.0.0.1:54324>. No real emails are sent by this local mail service. Standard users must confirm email. Admin bootstrap explicitly provisions confirmed operator-owned accounts.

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

Run `npm run db:seed:promoters` for the owner's curated local sample directory and `npm run notifications:local -- --watch` for the local email pump. Captured mail appears in the existing inbox at port54324. Both commands reject hosted endpoints. Standard `package.json` scripts and `data/sample-promoters.json` are comment-free JSON; their behavior/provenance is explained here and in `data/README.md`. No new package dependency is needed: local delivery uses Mailpit's existing HTTP API. The outbox, current opt-in checks, retry bounds and hosted-provider gate are documented in checkpoint22.

## Hosting and releases

Read [release and Render setup](../docs/17-release-and-render.md). Production deployment is separate from development pushes. Social providers require actual Supabase provider setup; disabled provider buttons remain labeled coming soon. MFA is deferred.

Hosted setup status is recorded in [the connection checkpoint](../docs/18-hosted-connection-checkpoint.md). The server uses the public certificate in `certs/` to verify Supabase database TLS; ship this directory with the application. Certificate and hostname verification stay enabled even if conflicting SSL options appear in the connection URI. Local loopback connections preserve the isolated development configuration.
