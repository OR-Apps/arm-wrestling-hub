# Deployment and operations

Phase 1 full-product runbook design. A first local application now exists; its actual Windows setup is in [saas/README](../saas/README.md). Render/tagged-release setup and external prerequisites are in [17](17-release-and-render.md). Commands below marked planned remain future full-platform procedures, not completed operations. No hosted database or paid cloud infrastructure has been created; the user selected local development first.

## Environments and secrets

Use isolated local development, staging and production databases/Auth/provider configurations. Previews must not connect to production data. Never clone real private athlete information into test fixtures; staging uses synthetic or explicitly sanitized records. Locate initial app/database close together and measure event venue latency.

| Configuration | Location and handling |
|---|---|
| App/public origin and Supabase URL/publishable key | Environment-specific; only intentional public values use `NEXT_PUBLIC_`. |
| `DATABASE_URL` | Restricted non-owner runtime-role pooled connection; server-only. |
| `MIGRATION_DATABASE_URL` | Owner/migration privileges; CI deployment step or protected operator environment only. Never ordinary web runtime. |
| Supabase privileged Auth key | Narrow server-side administrative workflows; no normal tenant-query bypass. |
| Google/Facebook/Azure client secrets | Provider/Supabase configuration and protected secret store; environment-specific callbacks. |
| Email credentials, job-runner secret and storage backup keys | Server/worker-only; minimal scope; rotation procedure. |
| Stripe credentials and webhook signing secrets | Only when approved/enabled; separate test/live credentials. |

`.env.example` contains placeholders and validation hints. Local `.env.local`, database dumps, media backups, `.session_secret` and all source-event data stay out of version control. Scan repository history and client bundles before release. CI secrets are not exposed to untrusted pull requests. Bootstrap the first platform admin through a protected audited seed/provisioning operation, never “first person to sign up.”

## Clean repository to local Windows development

Future Phase 2 setup must work in PowerShell on Windows 11 without POSIX environment assignments, `chmod`, Bash-only scripts or personal CLI connectors. Install a pinned supported Node/npm toolchain selected during scaffold review, Git and a Docker-compatible runtime. Supabase CLI supports local services with a container runtime on Windows; verify the actual installed prerequisites rather than assuming the experimental native runtime supports Windows. [Supabase local development](https://supabase.com/docs/guides/local-development/cli/getting-started).

Planned sequence after those files exist:

```powershell
Set-Location -LiteralPath 'D:\Projects\Arm-Wrestling-Project\saas'
npm ci
Copy-Item -LiteralPath '.env.example' -Destination '.env.local'
npm run check:environment
npm run services:start
npm run db:migrate:local
npm run db:seed:local
npm run dev
```

The seed command refuses nonlocal environments by default. Local reset commands must clearly identify an isolated development database and require a deliberate reset option; no setup script drops data silently. Start/stop scripts wrap pinned CLI versions and report service health without printing connection secrets. Document exact local URLs/ports at implementation time.

## Clean repository to staging

This is the intended future staging procedure, not evidence of a completed deployment:

1. Review architecture and permission decisions; implement Phase 2 and pass local/CI gates. Create the new Git repository or approved application repository layout without modifying original snapshots. Define protected branches and required checks.
2. Prepare a concrete infrastructure plan: provider/team/project names, region, service tiers, projected monthly floor, PITR/storage/email costs, preview visibility and DNS/domain choice. Obtain explicit approval before provisioning or spending.
3. After approval, create isolated staging Supabase and Vercel projects. Configure runtime and migration roles separately, email sender, URL allowlists and OAuth apps/callbacks. MFA and SMS-provider provisioning are deferred; email/password signup collects cell number privately without a verification-text expense. Disable direct private Data API/table access. No public signup/provider button is presented as working until tested.
4. Store environment secrets through provider/CI secret settings. Review `.env.example` against deployed values through redacted validation. Require runtime to fail closed when security configuration is missing.
5. Build a release from a reviewed commit with pinned dependencies. Apply versioned migrations once using a protected deployment job and an advisory migration lock; record release/schema version. Run policy/constraint tests against the staging runtime role, not the owner role.
6. Seed only synthetic Missouri/Texas fixtures; deploy the same application build to staging. Protect staging access, then run browser/auth/tenant tests, provider smoke tests, health checks and cross-org export/cache checks.
7. Record staging URL, commit, schema version, provider test results and remaining gaps. A deployment alone is not acceptance. Rehearse an event and restore before production authorization.

When implemented, scripts should distinguish `db:migrate:local`, `db:migrate:staging` and `db:migrate:production` with target validation. Do not run inferred deployment commands against an unknown URL. Migrations are a release operation, not a per-request or every-function-start action.

## CI and release gates

On PR: clean dependency install, format/lint/typecheck, pure unit tests, real PostgreSQL/RLS migration tests, API contract checks, production build, core Playwright flows, dependency/secret scanning and action/workflow validation. A Windows job verifies local command portability. Pin action commits and tool versions; update through reviewed dependency changes. Coverage must include authorization handlers and middleware, not only service helpers.

After merge: protected staging migration/deploy, smoke/E2E checks and release metadata. Production promotion follows explicit deployment authorization, backups/recovery readiness and passed staging gate. Use expand/contract migrations: add compatible schema first, deploy compatible readers/writers, backfill with progress, remove old fields only in a later release. Keep a previous compatible build ready for rollback.

## Backups and recovery targets

Proposed targets for approval: live-event database **RPO <=5 minutes** and **RTO <=60 minutes**; object/config **RPO <=24 hours**, **RTO <=4 hours**. These are design acceptance targets, not achieved guarantees. Daily-only backups cannot meet the live-event RPO. Production requires budgeted PITR or an independently tested equivalent; without it, publish the actual weaker recovery level and do not claim the target is met.

Supabase's managed database backups exclude Storage object contents; database metadata does not restore athlete photos, covers or export artifacts. Include independent object backup and provider configuration recovery. Verify plan/retention/PITR availability and costs before purchase. [Database backups](https://supabase.com/docs/guides/platform/backups).

| Asset | Proposed backup/retention | Verification |
|---|---|---|
| PostgreSQL app/Auth data | Managed PITR for live operation plus nightly encrypted off-provider logical backup; proposed 30-day daily retention, 12 monthly archives subject to approved privacy/budget policy. | Monitor completion and decryptability; restore monthly and before major migration. |
| Storage objects | Daily encrypted off-provider inventory/copy with version/hash manifest; proposed 30-day versions. | Restore representative photos/covers and validate paths/ownership. |
| Config, policies and migrations | Version-controlled nonsecret config plus secure secret/config inventory with rotation/restore procedures. | Recreate an isolated environment; verify callback/email/storage/RLS settings. |
| Original SQLite events | Immutable source snapshots/backups plus importer fingerprint/count reports. | Open read-only, compare counts and fixtures; do not rely on a live raw file copy during writes. |
| Audit/export artifacts | Retention separate from backup retention; private scoped objects and expiring links. | Check unauthorized download denial and policy-driven expiry. |

Use separate backup credentials/account access, encryption in transit/at rest and a recoverable secret/key inventory. Do not put decryption keys next to ciphertext in the same broadly accessible backup. Backup/job failure and stale recovery points must alert an operator. Retention values above are proposals, pending privacy/business approval.

### Restoration procedure

1. Incident lead records incident time, affected org/events and target recovery point; freeze writes/worker dispatch as appropriate. Preserve forensic state and current backups. Do not restore over a running production database without approval.
2. Restore the chosen database recovery point into an isolated environment using the provider-supported procedure or validated logical-backup tooling. Restore object contents and configuration separately; disable outbound messages/payments/jobs during validation.
3. Verify schema version, constraints/RLS/grants, users/memberships, organization boundaries, registration counts, bracket graph/results/standings, payment ledger and object ownership. Compare documented checksums/commands with incident records. Provider backup clones may omit operational settings; reapply reviewed configuration deliberately.
4. Replay no external side effect blindly. Reconcile payment provider events, exports, notification/outbox jobs and commands acknowledged after the recovery point. Recovered records must not cause duplicate charges or duplicate bracket advancement.
5. Run the synthetic tenant/API/E2E checks and an organizer-led event reconciliation. Measure actual RPO/RTO. Obtain cutover authorization, update routing/config and reopen writes; communicate any missing commands requiring review.
6. Record drill/incident outcome, timings and deviations. A backup is not considered operationally verified until this restore sequence passes.

Provider restore is not a safe mechanism for undoing one promoter's mistake: use scoped application correction/import workflows. Restoring the shared DB affects all tenants and requires incident coordination.

## Exports versus backups

Promoter CSV/JSON exports contain only their authorized event fields and named schema version, IDs, draw/engine/ruleset versions, entries/results and projection revision. They omit private global identities, provider credentials and other tenants' history. They support portability but cannot reconstruct platform authentication, schema/config, all audit state or media by themselves.

Generate from a consistent authorized snapshot. Recheck membership/status on download, use private objects with short-lived URLs, record audit, limit export workload and neutralize spreadsheet formulas. PDF bracket/event reports can be added after layout/accessibility/large-field evaluation; they are presentation artifacts, not restorable records.

## Monitoring and event-day fallback

Monitor request errors/latency, DB pool saturation/lock waits/deadlocks, match-command conflict/error rates, outbox lag, stale display revisions, provider failures, worker retries, backup age and spend. Alert on actionable failures and missing acknowledgements. Protected readiness checks probe essential DB/Auth dependencies without exposing credentials; public liveness reveals minimal state. Correlate support incidents by request/command/event IDs.

During connectivity loss, show last refresh time and disable unsafe scoring. Do not silently queue competing offline commands. Keep a rehearsed manual event record and reconciliation procedure; switching to the original local app mid-event is not automatic and can create split histories. Decide offline requirements before promising remote-venue operation.

Rollback changes application build/config where schema compatibility permits; it does not reverse database history. Pause writes if scoring correctness is uncertain, preserve commands and compare graph revisions before continuing. Destructive down-migrations are not a routine rollback strategy.

Optional payments use separate platform subscription versus promoter registration collection models. Stripe Connect addresses multiple merchant accounts; approval of merchant/refund/payout responsibilities precedes integration. Verify webhook signatures against raw bytes, persist provider-event uniqueness and reconcile server-side state; a success redirect never marks a fee paid. [Stripe Connect](https://docs.stripe.com/connect), [Stripe webhooks](https://docs.stripe.com/webhooks).
