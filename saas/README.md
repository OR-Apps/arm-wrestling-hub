# Working foundation

This is the runnable account foundation, version 0.1.1. Accounts, private profiles, promoter applications, platform review, promoter suspension/restoration and audit history are functional. Event registration, brackets, scoring, sharing links/QR and event-day tools remain later milestones; the old design preview demonstrates their intended appearance.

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

## Hosting and releases

Read [release and Render setup](../docs/17-release-and-render.md). Production deployment is separate from development pushes. Social providers require actual Supabase provider setup; disabled provider buttons remain labeled coming soon. MFA is deferred.

Hosted setup status is recorded in [the connection checkpoint](../docs/18-hosted-connection-checkpoint.md). The server uses the public certificate in `certs/` to verify Supabase database TLS; ship this directory with the application. Certificate and hostname verification stay enabled even if conflicting SSL options appear in the connection URI. Local loopback connections preserve the isolated development configuration.
