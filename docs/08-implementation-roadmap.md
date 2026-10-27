# Implementation roadmap

Phase 0/1 completion record and incremental plan. The user subsequently authorized the first runnable foundation, local administrator setup and GitHub delivery. Current implementation and uncompleted Phase 2A gates are recorded in [16](16-implementation-log.md); Render and tagged release configuration is in [17](17-release-and-render.md). No paid infrastructure has been provisioned.

## Updated priorities

The user's 26 October 2026 revision sets these priorities:

1. Deliver every supported Flask workflow before replacing the local app: multi-event management, class/arm registration, fixed double elimination, corrections/reset/cancel, tables, announcer and full live display. L01–L20 below are acceptance gates, not a suggestion to trim features.
2. Add the previously requested SaaS capabilities: independent organizations, reusable athlete identities, staff permissions, configurable events/divisions, online registration, check-in/weigh-in, privacy, exports and reliable operations. Optional/evaluated commercial features retain their stated scope and sequence; they do not disappear from the plan.
3. Build for expansion through bounded modules, versioned APIs/rulesets, reviewed migrations and a feature coverage register. New capabilities should extend the product without rewriting the competition engine or weakening tenant boundaries.
4. Use the reference app's purple palette, neutral surfaces, rounded cards, sidebar and compact tables, with **dark appearance as the default**. Seed the first demo promoter as **Ozark Mountain Arm Wrestling**. Deliver a usable styled shell from the first foundation milestone; see [design system](12-ui-and-design-system.md) and [clickable preview](design-preview/index.html).
5. Provide nonsocial registration with email, private cell number and password, alongside optional Google/Facebook/Microsoft. Sign-in and recovery use email; cell is contact-only.
6. **Defer MFA entirely for now.** Enrollment, challenges, SMS second factors and assurance-level release gates move to a future separately approved feature. Initial security still includes server permissions, tenant isolation, email confirmation, session protection and auditing.
7. Put colored social sign-in choices first on signup, followed by the email form. Add tournament registration links and QR/flyer sharing for owners/admins and assigned directors in **Phase 3**, not a later paid-feature gate; see [15](15-registration-sharing.md).

[Feature coverage](13-feature-coverage.md) maps retained and new requirements to modules, milestones and checks. No requirement is considered implemented merely because it appears in a plan or visual preview.

## Delivered discovery and design

| Deliverable | Location | Status |
|---|---|---|
| Audit, full legacy inventory, risks and migration | [01](01-existing-project-audit.md) | Complete for supplied snapshots; bounded runtime verification recorded. |
| ADRs and stack comparison | [02](02-technical-architecture.md) | Proposed decisions ready for review. |
| Product scope and workflows | [03](03-product-requirements.md) | Proposed; rule decisions explicitly pending. |
| Normalized tenant-aware model | [04](04-data-model.md) | Design only; migrations not applied. |
| RBAC matrix, isolation and threat model | [05](05-rbac-and-tenant-security.md) | Design and test obligations. |
| Bracket domain and concurrency | [06](06-tournament-engine.md) | Characterized legacy; port not begun. |
| Versioned API | [07](07-api-specification.md), [OpenAPI starter](api/openapi.json) | Contract design, not implementation. |
| Operations/recovery | [09](09-deployment-and-operations.md) | Future runbooks with execution gates. |
| Quality gates | [10](10-testing-strategy.md) | Current outcomes separated from planned tests. |
| Decisions and assumptions | [11](11-open-decisions.md) | Reviewer decision list. |
| Reference-based visual direction | [12](12-ui-and-design-system.md), [preview](design-preview/index.html) | Interactive local design concept; sample data only. |
| Preserved and new scope | [13](13-feature-coverage.md) | Coverage register and expansion rules; implementation pending. |

## Exact next development milestone

**Phase 2A: a styled, locally running identity and two-organization security foundation in `D:\Projects\Arm-Wrestling-Project\saas\`.** Include the reference-based app shell and email/private-cell/password signup. Review the proposed stack, permission matrix and tenant access path first. This milestone requires no MFA, payments, event-engine rule choice or paid cloud provisioning.

### Required files and modules

| Files/module | Purpose |
|---|---|
| `saas/package.json`, lockfile, Node/npm version pins, `tsconfig.json`, Next/Tailwind/ESLint/Vitest/Playwright configs | Reproducible strict TypeScript development and CI. |
| `saas/.env.example`, `.gitignore`, `README.md`, `scripts/check-environment.mjs` | Secret-free setup; native Windows-compatible commands and useful prerequisite errors. |
| `saas/supabase/config.toml`, local setup scripts | Local database/Auth configuration with provider placeholders and isolated test environment. |
| `saas/db/schema/{identity,organizations,authorization,audit}.ts` | Global user/profile and tenant/member/invitation models. |
| `saas/db/migrations/0001_identity_organizations.sql`, `0002_permissions_rls.sql` | Runtime/owner separation, constraints, grants, RLS and append-only audit. |
| `saas/db/seeds/security-fixture.ts` | Missouri/Texas organizations, cross-org role differences, private test fields and accountless test identity placeholders. |
| `saas/src/server/{auth,db-context,authorize,errors,logging}.ts` | Verified identity, transaction-local DB context, explicit scope and safe failures. |
| `saas/src/modules/identity/{domain,application,infrastructure}/` | Email/password auth, private cell contact, profile lifecycle, recovery and session adapter; no MFA. |
| `saas/src/app/globals.css`, `saas/src/components/{layout,ui}/` | Purple theme tokens, light/dark surfaces, sidebar/mobile navigation, cards/tables and accessible forms based on 12. |
| `saas/src/modules/organizations/{domain,application,infrastructure}/` | Pending promoter applications, approval, org memberships/invitations and suspension. |
| `saas/src/modules/authorization/` | Central permission resolution and assignment logic. |
| `saas/src/app/(auth)/`, `(athlete)/profile/`, `(promoter)/organizations/`, `(platform)/applications/` | Minimal functional routes for verifying account and scope behavior. |
| `saas/src/app/api/v1/{me,permissions,promoter-applications,organizations}/` | Thin validated HTTP adapters with no hidden role grants. |
| `saas/src/contracts/` | Runtime request/response schemas and generated foundation OpenAPI. |
| `saas/tests/{unit,integration,e2e}/` | Permission, RLS, session, invitation, deactivation and browser tests. |
| New workspace `.github/workflows/ci.yml` and dependency-update config | Linux CI plus Windows setup/build coverage; no secrets for untrusted PRs. |

The exact framework config filenames follow the pinned supported version. Do not copy the reference's POSIX scripts, data stores, personal integration credentials or unrelated domain modules.

### Acceptance criteria

1. A clean Windows 11 clone can run dependency installation, local services, migrations, synthetic seed and app through documented PowerShell-compatible steps. Missing Docker/Node/provider setup produces a clear error. Original snapshots remain byte-for-byte unchanged.
2. Nonsocial signup requires email, private cell number and password. Email confirmation/login/logout/recovery, profile edit and deactivation work against local Auth; cell is never used as a login identifier or exposed publicly. Google/Facebook/Microsoft adapters have explicit enablement/configuration and mock contract coverage; real provider smoke testing is a later external-credentials gate, reported distinctly.
3. Ordinary user cannot self-assign a role or approve a promoter. Application submission stays pending. Authorized approval creates exactly one active organization and owner, with audit. Suspended users/orgs lose private access and commands.
4. One user can hold different roles in two orgs. Owner/admin/director/scorekeeper grants follow the matrix; invitation acceptance is recipient-bound, expiring and one-use. Last active owner is protected under concurrency.
5. Real PostgreSQL tests under the non-owner runtime role prove cross-org reads/writes fail, cross-parent FK writes fail, missing identity fails closed and pooled requests cannot leak previous actor context. Platform elevation creates attributable audit records.
6. Session refresh behavior is proven for the chosen cookie adapter; authorized primary-authenticated sessions work without MFA or `aal2`. No service credentials/private cell values appear in client bundles/logs/public responses. Cross-site mutations fail. Browser profile/org switching does not change another browser's resource scope.
7. Build, lint, typecheck, unit/integration tests and core Playwright flows pass in CI; the foundation OpenAPI reflects implemented routes. No test skipped due to missing database counts as a pass.

8. Styled signup/sign-in/profile and organization pages start in dark appearance, retain a light toggle, follow the reference palette/components, operate by keyboard, support mobile/tablet navigation and show clear loading/error states. The first demo promoter uses the agreed name. Decorative mockups do not count as functional acceptance.

Phase 2A completion does **not** mean the platform can run tournaments. Phase 2B closes real provider, onboarding polish and session/recovery gaps. Provider app approvals can proceed alongside the event-feature milestones; email/password enables local end-to-end progress while external credentials are configured. MFA is not a pilot or release prerequisite.

## Prioritized backlog and gates

| Order | Milestone | Concrete outcome and acceptance gate |
|---|---|---|
| P0 | Review Phase 1 | Accept stack/new workspace, scoped permissions, eligibility/privacy defaults and authority model. Record decisions in 11; bracket-specific questions need resolution before Phase 4. |
| P1 | Phase 2A foundation | Exact milestone above; tenant isolation and identities precede event features. |
| P1 | Phase 2B account/onboarding completion | Real configured provider smoke tests, email/password recovery, private contact/profile completion, safe identity linking and assisted claim security; no MFA. External provider work can proceed alongside Phase 3–5. |
| P1 | Phase 3 events/registration | Draft/publish/transitions, event-specific URLs, legacy class preset/custom divisions, reusable athlete and assisted multi-arm entries, eligibility/capacity/duplicate/waiver tests, athlete portal. Covers L02, L04–L08. |
| P1 | Phase 3 registration sharing | Canonical event registration route, permission-checked share panel, copy/native phone sharing, locally generated QR, PNG/SVG downloads and print flyer. Preserve event context through signup; test privacy, publication states and independent QR decoding. |
| P1 | Phase 4 competition | Preserve fixed double-elimination draw/routing/finals/standings, class selection/graph trace, reset/cancel/undo; compare against frozen reference fixtures. Transactional scoring/corrections pass conflict and rollback tests. Covers L09–L13 and historical L20 compatibility. |
| P1 | Phase 4 bracket/rules acceptance | Implement the separate round-based winners/losers view and finals from 12. Capture the user-supplied IFA source/version and test rematch/placement, final-reset and rule-specific administrative outcomes before labeling an event IFA-compatible. Reference review and boundaries are in 14. |
| P1 | Phase 5 event operations | Check-in/weigh-in, stable participant reservations, manual/auto tables 1–20, table staff, announcer/queue, reconnect and public live display; simultaneous MO/TX rehearsals. Covers L14–L19. |
| P1 | Migration pilot and essential portability | Read-only importer/dry run, archived event parity and new-event rehearsal, scoped CSV/JSON and operational backups; source/event hashes/counts reconcile. Covers L03 and all inventory parity checks. |
| P1 | Phase 7 minimum release gate | Security review, load/cross-tenant/end-to-end tests, actual restore rehearsal, rollback, staging and release checklist before public pilot. Do not defer reliability until after real event use. |
| P2 | Phase 6 commercial capabilities | Only approved scope: registration payments/Connect decision, subscriptions, refunds, notifications, PDF exports and expanded reporting. Can be implemented before broad launch if required, but free/manual-paid pilot does not depend on them. |
| P2 | Additional competition formats | Approved manual seeding/single elimination; round robin optional. Each selectable format needs independent correctness fixtures and amendment semantics. |
| P3 | Expanded scale/offline/mobile | Dedicated workers or narrower locking when measurements justify; native mobile through versioned API; offline commands only after a separate conflict design. |
| Deferred | Optional future MFA | No implementation, required enrollment or release gating now. Revisit only on a later product decision. |

## Legacy preservation checklist

- [ ] L01 user sign-in/logout preserved with individual credentials.
- [ ] L02 event creation/naming/opening preserved with explicit event scope.
- [ ] L03 data/import path retains source snapshots and local identifiers safely.
- [ ] L04–L05 seeded/custom class management and deleted-class persistence preserved.
- [ ] L06–L08 assisted multi-class/right-left registration, locked rosters and athlete highlighting preserved.
- [ ] L09–L13 double elimination, byes, finals/reset, placements, graph tracing, undo/cancel/reset preserved.
- [ ] L14–L16 automatic/manual tables, queue, announcer and winner feedback preserved.
- [ ] L17 public display's tables, bracket follow, loss roster, overlays and top-three results preserved.
- [ ] L18–L19 navigation destinations and automatic refresh/reconnect preserved.
- [ ] L20 historical older-engine data supported; conflicting active engines prohibited.

These boxes remain unchecked until the new platform implements and tests them. All are required before replacing the existing event-day app, even if an early foundation demo ships sooner.

## Expansion acceptance rules

Before adding a feature, append it to 13 with its intended user, module owner, permissions, data/API changes, acceptance test and delivery phase. Keep match graph logic independent from pricing, notifications and page components. Add typed ruleset versions for supported tournament variants rather than branching on promoter names. Evolve the database through additive reviewed migrations and keep external integrations behind adapters. Add new UI destinations to shared navigation and reuse the design tokens/components. A generic plugin engine or microservices are not required to make ordinary future features possible.

A release replacing the Flask app requires both the legacy checklist and the applicable new SaaS requirements to pass. Separate labels identify a foundation demo, local pilot, hosted pilot and full product release; an early preview must not be presented as feature-complete.

## Fastest safe hosted MVP path

Complete the local security foundation, a single vertical registration flow, verified double elimination, and full legacy table/announcer/display parity. Pilot free/manual-paid events with one approved organization, then run a simultaneous second-organization rehearsal. Use managed app/database services after explicit infrastructure approval; perform a restore and rollback drill before hosting a real event. Keep the original application and backups available through cutover. Do not shortcut tenant isolation, scoring concurrency or public-data privacy for speed.

No duration estimate is asserted before staffing, rule decisions and provider credentials are known. Each milestone ends with concrete passing checks and a reviewable change; incomplete gates remain visible in the decision log.
