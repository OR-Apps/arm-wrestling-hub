# Git strategy, tagged releases and Render setup

Current verified release: **v0.6.2**, exact commit `145ba6cccd06dd1eaacc9ca8fa6f62db088f41d0`; all 20 migrations match locally/hosted. Release workflow `40738502092` succeeded and Render deployment `dep-dbh3atrl550s73er8am0` is live with matching readiness. Eligible puller profiles are public while account email and cell number stay private. Both administrators, anonymous profile/contact checks and signup desktop/phone controls pass online. Auto-Deploy is Off; follow emails/MFA/signup verification remain deferred. [Checkpoint 30](30-public-puller-profiles.md) records rollout and preserved data; [checkpoint 29](29-tournament-setup-filters-and-presets.md) documents the tournament workflow. Earlier release references describe history. Documentation-only merges do not move the published tag or redeploy production.

## Development and release model

Use short feature/fix branches from `main`, test locally, push and open a pull request. Merge after checks pass. `main` is the reviewed integration branch, not an automatic production trigger. Publish a GitHub Release with a matching immutable SemVer tag when ready to update production: change → test → merge → publish `v0.1.0` → release checks → exact-commit Render deploy → health verification. Future patches use `v0.1.1` and later; version 1.0 is reserved for the applicable complete-product acceptance gate.

The release workflow runs only for published, non-draft, non-prerelease GitHub Releases. It reruns Linux/Windows checks against that tag and deploys only after success. The deployment script rejects a tag that differs from `saas/package.json`, resolves the tag to its commit, verifies the commit belongs to `main`, passes that exact SHA to Render and checks the live version/SHA plus restricted-database/Auth readiness at `/api/ready`. Pushing an arbitrary tag without publishing a release does not deploy. Never move an existing release tag; make a new version instead. Rollback is an explicit deployment of a known compatible earlier release, with database compatibility checked first.

The GitHub `production` environment already exists. `RENDER_DEPLOY_HOOK` is an existing **repository secret** and `RENDER_SERVICE_URL` is a production environment variable; do not duplicate/retrieve them for routine work. The hook is a credential; enter replacements directly in GitHub settings, never in Markdown, source, issues, chat or logs. The workflow does not need a broad Render account API token. The environment is restricted to version tags; required reviews/main protection may be added only when supported by the repository plan. See the actual limits below.

Actual repository configuration: the `production` environment exists and accepts `v*` tags. GitHub rejected private-branch protection with HTTP 403 on the current Free plan. PR review/check discipline is used, but server-enforced main protection is not active. Render Auto-Deploy is verified Off. Hosted Supabase and the public production URL are configured; see [the current connection checkpoint](18-hosted-connection-checkpoint.md) for deployment-secret and live verification status.

## Existing Render service

Set **Settings → Build & Deploy → Auto-Deploy: Off** before merging application changes. A repository file cannot silently reconfigure an existing manually created Render service. This is essential to the user's requested release control. The blueprint also specifies `autoDeployTrigger: off` for newly created services.

| Setting | Value |
|---|---|
| Service type / language | Web Service / Node |
| Branch | `main` |
| Root Directory | `saas` |
| Build Command | `npm ci --no-audit --no-fund && npm run build` |
| Start Command | `npm start` |
| Health Check Path | `/api/health` |
| Node version | `24.22.1` |
| Auto-Deploy | **Off** |

The server binds `0.0.0.0` and Render's `PORT`. `render.yaml` is a reference blueprint with the free service plan; this work does not authorize a paid plan or create cloud infrastructure. A service can start its public landing/setup page before accounts are configured. Healthy/configured account operation additionally requires the hosted services below. No local keys, localhost database URLs or test administrator credentials belong in Render.

## Hosted database and account configuration

Use a separate hosted Supabase project for the Render test environment. Provisioning, ownership and any plan choice remain with the project owner; local services are not remotely reachable from Render. Configure Auth Site URL to the service's HTTPS origin and allow only its `/auth/callback` URL. The owner deferred signup email verification in checkpoint 26: disable only signup Confirm Email, preserving email-change/password protections and other hosted settings. Configure a real sender before relying on external recovery delivery or restoring verification. Google/Facebook/Microsoft remain disabled until their applications and callbacks are configured and tested.

Run `npm run db:migrate` from a protected operator environment using that project's migration connection. The reviewed migration creates `app_runtime` without login credentials. Use a separately generated random password to enable that role's login, and use its restricted connection string in Render's `DATABASE_URL`. On a managed database/pooler, verify the exact role-aware connection format and TLS trust for that endpoint; do not disable TLS verification. Migration/owner credentials are not a substitute for the runtime connection.

Set only these web-service variables in Render:

- `APP_ORIGIN`: the exact public HTTPS origin.
- `SUPABASE_URL`: the hosted project URL.
- `SUPABASE_PUBLISHABLE_KEY`: the project's public/publishable key (still kept out of committed configuration).
- `DATABASE_URL`: the restricted runtime-role connection.
- `AUTH_PROVIDERS`: empty until configured; then comma-separated `google,facebook,azure` as applicable.
- `NEXT_TELEMETRY_DISABLED=1`, `NODE_VERSION=24.22.1`.

The web server does not need `SUPABASE_SECRET_KEY` or `MIGRATION_DATABASE_URL`. Keep those only in an ignored operator environment. Run `admins:bootstrap` against the hosted project with two verified real admin email identities and `CONFIRM_HOSTED_BOOTSTRAP=yes`. The script refuses reserved `.invalid` addresses for hosted setup. It writes a private hosted credential file and never sends those passwords to GitHub. Both requested administrators are now provisioned and verified; do not recreate accounts or reset their passwords to repeat setup. Local and hosted users/databases are separate.

## Actual status and limits

The tournament release **v0.2.0** was verified at exact commit `527f91f51f64faa5006846cdbbd12c4b5bc287b3` after PR #13, nine additive hosted tournament migrations and passing Linux/Windows/release checks. Both administrators passed real online browser verification. See [checkpoint 20](20-tournament-implementation.md) and [online guide 19](19-online-testing.md) for new event/access workflows and remaining operational gates. The v0.1.1 history below records the initial connection; all version tags stay immutable.

The existing Render service settings and private runtime connection are configured. Published `v0.1.1` passed release checks, deployed its exact commit, and passed online readiness and administrator browser verification; evidence is recorded in the connection checkpoint. `RENDER_DEPLOY_HOOK` is a repository secret and `RENDER_SERVICE_URL` a production environment variable. Auto-Deploy remains Off. A blueprint or workflow file alone does not prove deployment. Ordinary branch pushes do not deploy.

The account-only foundation limit belongs to initial connection history. The platform includes tournament operations, event/table staff scope, user activation controls, support sessions, public puller profiles with private contacts, challenge acceptance and approved promoter affiliations as recorded in checkpoints 20/23/25. Invitations/accountless claims, complete implemented OpenAPI coverage, approved provider smoke, real-data reconciliation and event-day/load/restore rehearsals remain follow-up gates. Full applicable Flask parity remains required before a real tournament cutover; follow emails/MFA stay deferred.

## References

[Render deploy hooks](https://render.com/docs/deploy-hooks), [deploy settings](https://render.com/docs/deploys), [blueprint configuration](https://render.com/docs/blueprint-spec), [Supabase local development](https://supabase.com/docs/guides/local-development).


Latest online release: **v0.3.0**, exact commit `fb7db24d4e9120db0f04dac106ed93ceb78e76aa`, released through published-tag workflow 40573728277. Render deployment `dep-dbgg6eo473hc73duo4h0` is live; readiness and both administrator browser checks pass. All 14 migrations match the hosted ledger; samples are labeled and follow emails remain disabled. See [checkpoint 23](23-roadmap-and-samples.md). Auto-Deploy remains Off.
