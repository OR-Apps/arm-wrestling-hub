# Agent reliability and reproducible project skills

P0 scope authorized 27 October 2026: reconcile guidance, expose installed-version Next.js documentation, preserve the seven installed generic skills and create three project skills. This work changes documentation and agent tooling only. Application source, dependency versions, databases, mail workers, release tags and deployments are outside this increment.

## Current guidance and historical evidence

Start with root `AGENTS.md`, the latest section of [implementation log 16](16-implementation-log.md), [release guide 17](17-release-and-render.md) and [application README](../saas/README.md). [Checkpoint 23](23-roadmap-and-samples.md) is authoritative for the recorded v0.3.0 release, 14 applied migrations, labeled samples and disabled follow emails. Checkpoints 18/20/22 preserve earlier connection, tournament and promoter/email candidate evidence; their earlier live versions and local-only migration statements are historical. Guide 19 is the current online walkthrough. Do not replay historical bootstrap/deployment steps.

Explicit current user instructions define the task. Root project rules constrain application architecture, data access and operations; skills provide scoped implementation guidance. Use installed-version official documentation to resolve framework/API examples. Generic snippets are not authorization to change runtime credentials, grants, frameworks or deferred features. Distinguish an actual conflict from an optional example and report only genuinely unresolved requirements that block the task.

## Offline installation

Use Node **24.22.1** from any fresh checkout. The original Windows workspace also has the ignored portable runtime described in `saas/README.md`. From the repository root:

```powershell
node tooling/agent-skills/manage.mjs install
node tooling/agent-skills/manage.mjs verify
node --test tooling/agent-skills/manage.test.mjs
```

These commands need no npm installation, Python, GitHub access, database, credentials or network. `install` copies the reviewed text-only packages from `tooling/agent-skills/catalog/` into ignored `.agents/skills/`. It does not execute the bundled Python/example scripts or contact upstream sources. Existing identical files are retained. Unrelated installed skill folders are left alone; extra files inside a managed package require review. No command deletes files.

The entire catalog and existing installation are checked before installation starts. A changed installed file blocks the operation by default. Review/archive personal edits first; **only after reviewing the differences**, `install --replace` permits replacing differing managed files. Extra installed files still require manual review/archive, even with that option. Installation is repeatable but not a filesystem-wide transaction: an OS write failure may leave missing files; rerun the installer to finish. Never delete an entire `.agents/` directory as a repair step.

For an isolated installation check, `--target .local/agent-skills-check/skills` is supported by `install` and `verify`. Alternate destinations must stay below this checkout's ignored `.local/`; global agent directories and application directories are rejected. Linked/junction paths are rejected. `verify --source-only` validates the catalog without requiring installation. All commands resolve paths from the script's location and work when invoked from another working directory.

`.agents/` stays ignored to protect unrelated local agent configuration. The canonical sources under `tooling/` are versioned instead; never force-add `.agents/`, `.local/`, `.tools/` or raw owner data. Application deployment does not run this installer. CI validates the catalog and a fresh installation on Linux and Windows with the pinned runtime.

## What the two locks mean

- Root `skills-lock.json` is the original installer's provenance record for the seven generic skills. It is preserved unchanged. Its source paths and `computedHash` values are not treated as authenticated upstream revisions or as this tool's checksum format.
- `tooling/agent-skills/manifest.json` records the complete sorted file inventory, SHA-256 content hashes and provenance for all ten packages. Hashes cover strict UTF-8 text normalized from CRLF to LF, making the same checkout/install reproducible on Windows and Linux. Supporting rules, examples, licenses and compiled guides are included. Binary assets and links are rejected rather than silently omitted. JSON has no comments; this section documents the format.

The seven generic packages are snapshots of the owner's installed files, with LF normalization only. This is a content-pinned snapshot, not a claim that their original upstream commit was resolved. Existing license files and metadata are preserved. Do not relicense vendor content or describe it as project-authored. Current upstream web interface guidelines remain an external resource fetched for a requested UI review; the installed skill package itself is pinned.

## Skills and project adaptations

| Skill | Use and authoritative references |
|---|---|
| frontend-design | New/reshaped UI. Preserve current product decisions rather than treating aesthetic examples as a mandatory redesign. |
| web-design-guidelines | Requested usability/accessibility reviews; fetch the current guidelines as its instructions require. |
| vercel-react-best-practices | Rendering, fetching and bundles. Do not cross-request-cache current identity, roles or support authority. |
| vercel-composition-patterns | Reusable components and explicit variants. `useContext()` remains supported in React 19; `use()` is not a mandatory migration. |
| openapi-spec-generation | Changed API design/documentation. Adapt to Next.js route handlers and Zod; examples do not mandate FastAPI/tsoa or claim planned endpoints exist. |
| supabase-postgres-best-practices | SQL/schema/RLS/locking/query work. Preserve the restricted runtime and transaction-local actor model instead of copying browser-role or `auth.uid()` assumptions. |
| webapp-testing | Browser reconnaissance and acceptance. Retain TypeScript Playwright, synthetic local fixtures and privacy settings; Python helpers are optional. Use visible-state/response assertions instead of global `networkidle` on polling pages. |
| armwrestling-tenant-security | Promoter/event/table/athlete scopes, current permissions, transaction context, support attribution and private/public projections. References identity/services, applied SQL and local integration cases. |
| armwrestling-tournament-operations | Registration and competition invariants, corrections, idempotency/revisions, table conflicts and imports. References the pure engine, frozen fixtures, contracts and guides 20/21. |
| armwrestling-tournament-ux | Mobile registration, shared-device/support flows, brackets/tables, stale/reconnect states and QR/print. References current screens and guides 19–23. |

The three custom entrypoints are deliberately self-contained. They identify repository-root reference paths so installation depth does not break links. Discovery remains automatic through their name/description; none implies permission to provision accounts, operate hosted data, send email or deploy.

## Installed-version Next.js documentation

Before changing Next.js behavior, read `saas/node_modules/next/AGENTS.md` and the relevant file in `saas/node_modules/next/dist/docs/`. For 16.4.3, useful files include:

- `01-app/02-guides/ai-agents.md`
- `01-app/02-guides/upgrading/version-16.md`
- `01-app/03-api-reference/03-file-conventions/proxy.md`
- `01-app/03-api-reference/03-file-conventions/route.md`
- `01-app/02-guides/caching-without-cache-components.md`

Run the pinned `npm ci --no-audit --no-fund` in `saas/` when dependencies/docs are absent, then check the installed package version. Do not download a canary codemod or `.next-docs` copy merely to add guidance when this version already bundles it. Reevaluate docs after an approved version update; this work does not enable telemetry or agent feedback.

Sources checked during the assessment: [Next.js agent documentation](https://nextjs.org/docs/app/guides/ai-agents), [React useContext](https://react.dev/reference/react/useContext), [Playwright readiness guidance](https://playwright.dev/docs/api/class-page#page-wait-for-load-state). Bundled version-matched docs govern implementation details.

## Reviewing skill updates

1. Work on a feature/fix branch. Review upstream/project changes and their licenses before updating the canonical package. Preserve useful local adaptations in this guide/root instructions; do not silently rewrite vendor examples.
2. Keep the original seven-source lock unless intentionally performing a separate reviewed upstream update. For an upstream update, record its exact verified revision/provenance rather than guessing one from the existing hashes.
3. Review changed canonical files, then run `node tooling/agent-skills/manage.mjs lock` to regenerate the manifest. This command accepts the current catalog as reviewed; never use it to hide an unexplained verification failure.
4. Run source verification, installer tests and the skill-creator validator for new/revised custom entrypoints when available. Review behavior against realistic tasks, not only frontmatter. Install reviewed changes locally, using `--replace` only when appropriate, then verify again.
5. Run `node saas/scripts/scan-secrets.mjs`, review `git diff --check` and the file list, and update log 16 with actual checks/limits. Use a PR and applicable CI. A skill-only PR needs no application version bump or published release.

## Acceptance and next milestone

The installer tests exercise fresh/offline installation, idempotency, Windows newline equivalence, refusal of edited/extra installed files, tampered source detection, explicit replacement and destination/link boundaries. These are tooling checks; no application build, browser run or database mutation is needed to validate unchanged application source. Record actual outcomes in log 16.

After P0, retain the assessment's operational priorities: real legacy-backup reconciliation, event-day/load/restore rehearsal, then implemented API contract coverage and measured incremental UI work. Follow emails and MFA remain deferred. No P0 validation establishes live-event cutover acceptance.
