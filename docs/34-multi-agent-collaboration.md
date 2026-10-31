# Arm Wrestling Hub: collaborator and agent handoff

Prepared 31 October 2026 for the owner, Codex, Grok Bot and other explicitly assigned contributors. This guide explains how to share the work; it does not install a bot, connect accounts or grant permission to operate production. Root [AGENTS.md](../AGENTS.md) remains the starting guide for every task. Read the current checkout rather than assuming another agent's chat history is available.

## What to give a collaborator

| Item | What the collaborator needs |
|---|---|
| Repository | `https://github.com/OR-Apps/arm-wrestling-hub`, using their own authorized GitHub account or bot integration. Scope access to this repository and the contribution tasks it needs. Organization administration is unnecessary for ordinary contributions. |
| Working environment | Their own clone or task workspace, Git, pinned Node 24.22.1 and npm 11. Full local database/browser acceptance additionally needs the local services and browser described in `saas/README.md`; verify the host supports them. The owner's Windows portable runtime and ignored configuration are not present in a fresh clone. |
| Project context | Root `AGENTS.md`, this guide and the reading order below. Committed documentation carries decisions between agents; private conversations and local files do not automatically transfer. |
| Assignment | One Linear issue or written task with the problem, expected behavior, scope and acceptance criteria. Include relevant screenshots or reproduction steps after checking for private information. |
| Coordination | A visible task owner, branch/PR link and any other active work that overlaps. Linear access is useful when the issue is the coordination record; it is not required just to inspect the repository. |

The bot should report which tools it actually has: repository/PR access, issue access, runtime, local database services and browser support. A plugin or model name is not proof that a capability is available. Use the bot's supported repository integration; this guide does not assume Cursor, pstack, a particular model family or a particular hosting service.

Production Render/Supabase credentials, the release deploy hook, administrator passwords, browser sessions and the owner's `.local/` or `.env.local` are not onboarding requirements. Generate isolated development configuration through the documented local workflow. Provide additional access only when the assigned task needs it, using an approved secret mechanism rather than chat or committed files.

## Reading order

1. Root `AGENTS.md`: current release, instruction precedence, product rules, protected data and required skills.
2. `docs/33-button-edges-pullers-and-sample-retirement.md`: latest recorded verified application checkpoint at the time this handoff was written.
3. `docs/16-implementation-log.md`: recent verified work and outstanding limits. Earlier candidate paragraphs are history.
4. `docs/17-release-and-render.md`: feature branches, PR checks, immutable tags and release-triggered deployment.
5. `saas/README.md`: platform requirements, local setup and real test commands.
6. `docs/24-agent-reliability-and-skills.md`: reviewed skill installation and update procedure.
7. The checkpoint and code relevant to the assignment. Tournament work commonly needs guides 20, 21, 27, 29 and 31; profile/security work needs guide 30 and the applicable project skill. `docs/architecture-map/flows.json` and `docs/architecture-map/site/FLOWS.md` are navigation aids; confirm behavior against current code.

At this checkpoint, production is recorded as **v0.8.1**, exact application commit `c1aad5d9591c490a1fb8c22705e7713c6be951d4`, with **23 immutable migrations**. A newer documentation commit on `main` is expected and is not a new application release. Check current root guidance before treating this snapshot as current. Historical acceptance is 206 unit cases including 132 frozen Flask graphs, 134 database checks plus imports and 21 browser flows; these numbers are previous evidence, not tests performed by a newly arriving agent.

## Working together

Use one owner for each issue or bounded task. Record the owner, intended behavior, acceptance criteria, branch/PR and overlapping work in the agreed issue or handoff document. Updating an external issue or posting a message still requires authorization for that channel; repository access alone does not grant it.

Each contributor uses a separate clone or Git worktree and a separate feature branch. For Codex-created branches, retain the `codex/` prefix; other contributors can use a clear identity/task prefix. Two chats in one checkout share uncommitted files and Git state, so changing branches in that checkout affects both. Before creating work, inspect Git status, recent commits and the target branch. Never discard another contributor's edits or reset an active worktree.

Agree on file ownership when tasks overlap. Coordinate shared changes such as contracts, migrations and the root guide before editing them in parallel. Keep a single reviewed sequence for migration additions and a single operator for any authorized hosted rollout. A receiving agent must inspect the diff and distinguish checks it reran from checks reported by someone else.

For implementation, take one verifiable increment through the existing code, relevant checks and a reviewable PR. Preserve the working architecture and original Flask compatibility requirements. Keep purpose/security comments on new code and record material decisions, actual validation, limitations and the next step in Markdown. JSON explanations belong in the corresponding documentation.

Merging, publishing releases, deploying, sending external messages and modifying hosted records depend on the owner's task authorization. Existing explicit authorization remains valid within its scope; do not ask again unnecessarily. The initial onboarding request below is discovery only. An implementation assignment should state which additional actions it authorizes.

## Development and validation

Run commands with the pinned runtime. From the repository root:

```text
node tooling/agent-skills/manage.mjs install
node tooling/agent-skills/manage.mjs verify
```

This installs the ten reviewed packages offline into ignored `.agents/skills`; it executes no bundled skill scripts. Follow guide 24 if verification fails. Read the relevant installed skill before changing its area. Do not substitute downloaded latest packages or regenerate hashes to silence unexplained differences.

From `saas/`, install pinned dependencies with `npm ci --no-audit --no-fund`. Before changing Next.js code, read this installation's `node_modules/next/AGENTS.md` and the relevant bundled docs. The app uses Next.js, React, TypeScript, Supabase/PostgreSQL and TypeScript Playwright; the repository pins their actual versions.

For database/browser work, follow `saas/README.md` and the existing CI sequence to prepare isolated services: `npm run check:environment`, `npm run services:start`, then `npm run setup:local`. Do this only on a supported development host. Do not copy the owner's runtime files or recreate the two real administrators. Integration tests generate their own synthetic identities and refuse remote database/Auth URLs.

Choose checks appropriate to the change. Available commands in `saas/` include `npm run format:check`, `npm run lint`, `npm test`, `npm run test:integration`, `npm run build`, `npm run typecheck` and `npm run test:e2e`. Database checks generate the synthetic browser fixtures; build and prepare the browser as documented before the full browser run. The GitHub workflow supplies the complete acceptance sequence. For a documentation-only change, verify paths/content, run applicable tooling checks and the credential scan; a runtime or database mutation is unnecessary.

Before every commit, run `node saas/scripts/scan-secrets.mjs` from the root, inspect `git diff --check` and review the staged file list. Keep `.local/`, `.env.local`, `.tools/`, browser profiles, runtime databases, raw owner data and generated credentials ignored. State unavailable tools or services plainly and mark unrun checks as unrun. Do not weaken tests, connection guards or permissions to obtain a passing result.

## Product and operational rules to preserve

- Multi-tenant access: ordinary app queries use restricted `app_runtime`, verified actors, transaction-local context and RLS. Preserve promoter/tournament/table boundaries, current activation checks, support-session attribution, revision checks, idempotency and concurrent-event guards. Owner/service credentials are operator tools, not an ordinary query workaround.
- Public puller profiles keep email and cell numbers private. Signup uses email/password, optional phone with a US default and deferred email confirmation. Social login buttons precede the non-social option when configured. MFA and follow emails remain deferred; the follow-email worker stays stopped.
- Keep dark mode, the current theme, Promoter/Promoters and Division terminology, and Pullers for tournament-facing labels. Do not remove explanatory comments through a third-party workflow. pstack has been reviewed separately; this guide does not install or activate it.
- Preserve tournament creation/publication/registration, share/QR, existing-account and walk-in registration, both-arm double elimination, filters/presets, corrections, results and recoverable Trash. Read the relevant checkpoint before changing competition behavior.
- Every applied migration and published version tag is immutable. New schema work uses an additive operator migration and the existing review procedure. No existing record is deleted without explicit authorization. The completed DEMO is already in recoverable Trash at revision 46 with ten entries/two brackets retained; its earlier active revision-45 descriptions are historical. Do not restore, rerun or permanently delete it as onboarding.
- The separately blocked pending signup remains outside scope. Do not identify it or change its confirmation as a setup step.
- The sample-event catalog is retired; imports must not recreate it. Remaining labeled puller/promoter references are separate from accounts and real results. Original Flask/reference folders and `other_data/`/`additional_AW_data/` stay unchanged and ignored. They are not supplied by a fresh Git clone; request missing task-specific reference material through an approved private channel rather than committing it.
- Render Auto-Deploy stays Off. Ordinary pushes/merges do not deploy. Production uses a matching published versioned GitHub Release, passing checks and exact-commit readiness verification. Do not claim server-enforced branch reviews: the repository's current GitHub plan rejected main protection.

## First assignment for Grok Bot

Inspect the repository and prepare an onboarding report before changing application behavior. Read the files above, establish the current branch/commit and identify the working app. Report which tools and local services you can actually use, the existing verification path and any missing access needed for an assigned task. Summarize the product, current recorded release and important boundaries in your own words.

If an issue is supplied, identify its acceptance criteria, affected areas and overlap with active work. If no issue is supplied, suggest up to three bounded next tasks from the current Roadmap/documented gaps; do not choose and implement a new feature implicitly. Do not modify application code, schema, production data, accounts, credentials, release tags or deployments during this onboarding report. Actual feature work starts from a specific owner assignment.

## Handoff format

Include these fields when handing work between contributors. This is a suggested report shape, not a demand to copy private terminal output.

```text
Task / issue:
Owner / agent:
Expected behavior and scope:
Base branch / commit:
Working branch / current commit:
PR link:
Files or modules changed:
Checks run and actual outcomes:
Checks not run and why:
Open risks, blockers or conflicting work:
Next step and responsible contributor:
```

Keep passwords, tokens, cookies, connection strings, private customer data and production exports out of this report. Persistent project notes and the PR are the shared record; a previous agent's private conversation is not a dependency.
