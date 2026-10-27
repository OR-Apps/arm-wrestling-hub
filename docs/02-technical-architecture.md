# Technical architecture

Original Phase 1 design proposal, 26 October 2026. The user subsequently approved a first runnable foundation and selected Render for application hosting. Local implementation/migrations and remaining gates are recorded in [16](16-implementation-log.md); hosted setup is in [17](17-release-and-render.md). No hosted database has been provisioned. The verified starting point remains [the audit](01-existing-project-audit.md).

## Architecture decision record

| ADR | Proposed decision | Rationale and consequence |
|---|---|---|
| 001 | Separate `saas/` workspace; retain both originals. | The primary has valuable competition behavior but no identity/tenant boundary. Reference code is a different business application. Separate work avoids breaking local event operations. |
| 002 | Modular monolith: Next.js with strict TypeScript, React, Tailwind and shadcn/ui. | Public discovery benefits from server-rendered pages; staff screens use interactive React. One deployable application and one service layer. Framework change is justified by the new product boundaries, not appearance. |
| 003 | Shared managed PostgreSQL through Supabase. | Relational constraints and transactions fit brackets, entries, payments and memberships. Organization-scoped rows are sufficient initially; no database per promoter. |
| 004 | Supabase Auth, Storage and optional Realtime; application-owned authorization. | Consolidates services. Provider integration does not replace permission, lifecycle or privacy checks. |
| 005 | Drizzle with `pg` driver; reviewed SQL migrations including RLS. | SQL-visible transactions and PostgreSQL constraints are central. One versioned migration history, not dashboard edits plus an independent ORM history. |
| 006 | REST `/api/v1`, runtime validation, OpenAPI contract; reusable application services. | Browser and future mobile clients share business rules. Server-rendered code calls the same services without HTTP loopback. |
| 007 | Vercel initially; same-region app and database; Node runtime. | Simple preview/release process. Keep long jobs durable and bounded; no local persistent files or process-memory correctness. |
| 008 | Pure deterministic bracket engine plus transactional repository. | Preserve characterized fixed double elimination; persist draw, graph and engine version. Do not recalculate a live tournament from randomized roster ordering. |
| 009 | Vitest, real PostgreSQL integration tests, Playwright and GitHub Actions. | Unit tests alone cannot verify RLS, locks, constraints or cookie/OAuth flows. |
| 010 | Payments optional and disabled by default. | Free/manual-paid events can operate before commercial integration. Stripe Connect is evaluated separately for promoter collections. |
| 011 | Preserve complete legacy parity and track future features explicitly. | L01–L20 plus the new-feature register gate replacement of the local app; small milestones do not delete product scope. |
| 012 | Dark-default purple design system with shared layout/components and optional light appearance. | Reuse the reference palette/style, adapting navigation/forms to arm wrestling. First demo promoter: Ozark Mountain Arm Wrestling. See 12 and bracket/rules references in 14. |
| 013 | Email/private-cell/password signup, email/password sign-in; MFA deferred. | Cell number is private contact data. No SMS or second-factor prerequisite in the initial release. Social providers remain alternatives. |

## Stack comparison

| Criterion | Extend Flask/SQLite | Adapt reference Vite/Express | Proposed Next.js/PostgreSQL |
|---|---|---|---|
| Maintainability | Small Python surface; monolithic handlers/templates need extraction. | Familiar feature folders; JavaScript server and duplicate API types need strengthening. | End-to-end TypeScript; more framework conventions and server/client cache discipline. |
| Hosting | Persistent service/volume and process management; SQLite operational contention. | Persistent Node host needed for stores, CLI jobs and timers. | Managed web runtime + managed database; restricted request duration and connection budgets. |
| Costs | Low laptop cost; hosted operations still need DB/auth/backups. | Cheap single server initially; integrations and manual operations add costs. | Paid managed-service floor plus metered usage; simpler operations, monitor spectator fanout. |
| Development speed | Fastest preservation of existing UI; extensive SaaS infrastructure work remains. | Reusable UI/test patterns; tournament logic still absent. | Initial foundation cost, then reusable auth/forms/server rendering; bounded modules. |
| Concurrent events | Global active file is an immediate blocker; SQLite redesign required. | Global stores/cache are immediate blockers. | Explicit organization/event IDs, constraints and per-event transactions. |
| Live updates | Full-state polling currently. | Sync polling and cached read models. | Revision/ETag baseline; Supabase Realtime as an invalidation channel. |
| Data reliability | No FKs; ad hoc upgrades and file backup responsibility. | Atomic single-file replacement, no relational/cross-file transactions. | PostgreSQL transactions, constraints, reviewed migrations and tested restoration. |
| Authentication | One shared admin session. | Laptop guard plus integration OAuth, no user accounts. | Managed identity plus explicit DB-backed permissions and RLS. |
| Mobile future | New API boundaries would be necessary. | REST pattern is reusable, contracts unversioned. | Versioned API and shared domain logic support native clients later. |
| Lock-in | Low framework lock-in; custom identity/operations burden. | Low hosting lock-in but strong personal-connector assumptions. | PostgreSQL/SQL portable; Auth IDs, Storage and Realtime require adapters/export plans. |

A Flask/PostgreSQL service with a React frontend remains technically viable if retaining Python ownership is decisive. Vite/Express/PostgreSQL is also viable for a staff-only SPA; it adds a separately maintained API deployment or static delivery arrangement without preserving more tournament logic. Choose the preferred stack for public/athlete/staff needs, while carrying forward the engine's behavior rather than rewriting it blindly.

### ORM choice

Drizzle keeps SQL and transaction control explicit; custom SQL handles RLS, partial indexes and integrity triggers. Prisma offers a mature generated-client/data-model workflow and can also run transactions and custom migrations; it is not rejected for capability. Its abstraction adds less value here because detailed PostgreSQL policies and graph invariants require SQL review either way. The choice is a team maintainability judgment, not a benchmark claim. [Drizzle transactions](https://orm.drizzle.team/docs/transactions), [Drizzle migrations](https://orm.drizzle.team/docs/migrations), [Prisma unsupported-feature migration guidance](https://www.prisma.io/docs/orm/v7/prisma-schema/data-model/unsupported-database-features).

Use a single checked-in `saas/db/migrations/` history. If Drizzle Kit generates files, append reviewed SQL for policies/triggers to that history; apply in order through one migration runner. Never run schema `push` against staging/production. Connection pooling for horizontally scaled functions requires an explicit pool budget and transaction-scoped context. [Supabase pooling](https://supabase.com/docs/guides/database/connecting-to-postgres/pooling-and-limits).

## System boundaries

```mermaid
flowchart LR
  Public[Public website and display] --> Web[Next.js pages and API v1]
  Athlete[Athlete portal] --> Web
  Staff[Promoter and table staff] --> Web
  Admin[Platform administration] --> Web
  Web --> Auth[Supabase Auth]
  Web --> Services[Application services and permission checks]
  Services --> Engine[Pure tournament engine]
  Services --> DB[(PostgreSQL with RLS)]
  Services --> Objects[Storage]
  DB --> Outbox[Transactional outbox and jobs]
  Outbox --> Live[Realtime invalidations]
  Live --> Staff
  Live --> Public
```

Modules: identity, organizations/onboarding, authorization, athlete profiles, tournaments/rulesets/divisions, registration/eligibility, competition, table operations, publishing, exports, audit and optional billing. A module owns its application services and repositories. Cross-module work uses services and the shared transaction context; raw database handles stay server-only. Routes validate/authorize/map errors and delegate; React never contains authoritative eligibility or advancement logic.

Expansion is a required product property: keep ruleset and engine versions explicit, expose versioned module APIs, evolve schemas with reviewed migrations, use stable IDs and keep notifications/payments/realtime behind adapters. A new reporting, ranking, membership, federation or notification feature should attach to these boundaries, not require a second competition engine or promoter-specific forks. Future feature names here are examples, not commitments. [Feature coverage](13-feature-coverage.md) is the scope register; [design system](12-ui-and-design-system.md) defines reusable UI tokens and patterns.

Target structure:

```text
saas/
  src/app/                     public, athlete, promoter, platform routes
  src/app/api/v1/              thin HTTP adapters
  src/modules/<module>/       domain/, application/, infrastructure/
  src/modules/competition/domain/  graph, advancement, corrections, standings
  src/components/ui/          reviewed shadcn primitives and product components
  src/server/                 auth, authorization, db context, errors, logging
  src/contracts/              runtime schemas and OpenAPI components
  db/schema/                  Drizzle table definitions
  db/migrations/              one SQL migration history
  db/seeds/                   synthetic fixtures only
  tests/{unit,integration,e2e}/
  scripts/                    portable setup, migration and verification commands
  .env.example
```

## Identity and data access

One Auth subject maps to one platform user and reusable athlete profile. Memberships and tournament assignments grant administrative access; registering in an event grants no organization membership. Assisted entrants remain event-local until securely claimed. A promoter receives only registration data needed for their event, never the athlete's other promoters' records.

Ordinary API DB access uses a custom login role that does **not** own tables and has **no BYPASSRLS**. The server verifies identity, opens a transaction and sets subject/assurance context with transaction-local settings. RLS checks current memberships/assignments and resource ownership. Drizzle direct SQL connections do not automatically carry a Supabase user's JWT; this context bridge must be implemented and tested. Service/admin keys and migration-owner connections are excluded from ordinary request code.

PostgreSQL owners and BYPASSRLS roles can bypass policies; RLS is not protection if every request uses those credentials. Apply permissions plus `USING`/`WITH CHECK` and restricted grants. [PostgreSQL row security](https://www.postgresql.org/docs/17/ddl-rowsecurity.html), [Supabase RLS guidance](https://supabase.com/docs/guides/database/postgres/row-level-security). See [the security design](05-rbac-and-tenant-security.md) for the precise trust boundary.

## Concurrency and event performance

Every scoring/correction command locks the tournament operations row, then bracket/match rows in a consistent order. This deliberately serializes short state mutations within one event, including table reservations; independent events continue concurrently. A bracket revision precondition detects stale clients; idempotency records make retries safe. Replace event-level serialization with narrower locks only if measured contention warrants it.

Optimize public reads separately: small published event projections, bounded pagination and revision-based ETags. Cache keys include visibility, organization/event, revision and response audience. Private responses use `private, no-store`; never reuse the reference's global cached snapshot. Database remains authoritative, and browser state can always be refetched after reconnect.

Start with polling plus conditional requests. Add Supabase Realtime private broadcast subscriptions for staff invalidations when Phase 5 warrants it. A committed database outbox supplies event/revision IDs, not personal payloads; duplicate or out-of-order messages trigger revision reconciliation. Public displays receive only published projections. Supabase channel authorization has its own RLS boundary and must be tested separately from REST authorization. [Realtime authorization](https://supabase.com/docs/guides/realtime/authorization).

Vercel now documents native WebSockets with connections ending at function maximum duration; older limits pages may conflict. Supabase Realtime remains the proposed choice because it consolidates the existing provider, not because Vercel categorically lacks WebSockets. Polling remains a fallback. [Current WebSocket documentation](https://vercel.com/docs/functions/websockets).

No durable in-process timer is required. Use PostgreSQL job/outbox records and a scheduled, authenticated bounded job runner; introduce a dedicated worker host only if exports/jobs exceed request budgets. No Redis, message broker, microservices or separate search service is justified initially.

## Cost and portability

Published starting prices checked on 26 October 2026: Supabase Pro from $25/month and additional projects from $10/month; Vercel Pro $20/month. A simple production-plus-small-staging planning floor is approximately **$55/month** before extra developer seats, usage, PITR, email, monitoring, backups, domains, taxes and payments. This is arithmetic on plan starting prices, not a quote or reliability budget. [Supabase pricing](https://supabase.com/pricing), [Vercel pricing](https://vercel.com/pricing).

Spectator connections/egress, realtime message fanout, database compute and backup retention are likely more consequential than the initial web deployment. Set usage alerts/budgets, measure simultaneous events, and avoid broadcasting entire graphs after every score. Daily backups alone do not satisfy the proposed live-event recovery target; PITR or an equivalent recovery design requires separate costing.

Mitigate lock-in through SQL migrations, standard PostgreSQL dumps, stable app UUIDs, separate provider identity mapping and adapters for Auth/Storage/Realtime. Moving providers still entails account/session migration, media copying and reconnect changes. Next.js can run on Node/Docker outside Vercel, but shared caches and deployment configuration need review. [Next.js self-hosting](https://nextjs.org/docs/app/guides/self-hosting).

## Review gates

Accept the target stack and tenant/security model before Phase 2. Pin compatible supported versions at scaffold time using current vendor guidance and lockfiles; the snapshot's reference versions are not automatic target pins. Phase 2 must prove the non-owner RLS connection path on real PostgreSQL, Windows setup and CI before tournament feature development. See [roadmap](08-implementation-roadmap.md), [operations](09-deployment-and-operations.md) and [open decisions](11-open-decisions.md).
