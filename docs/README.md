# Arm wrestling SaaS discovery and design

For continuation, start with root `AGENTS.md`, log 16, release guide 17, `saas/README.md` and current [checkpoint 25](25-puller-profiles-and-tournament-acceptance.md). Verified v0.4.0 is live with 17 migrations. Earlier numbered plans/candidate states below are historical context. [Guide 24](24-agent-reliability-and-skills.md) documents reproducible agent installation and project-specific skill adaptations.

Discovery/design deliverables and the first working foundation increment. Both original source projects are preserved. The application now lives in [`saas/`](../saas/README.md); current implementation and hosted deployment limits are recorded in 16 and 17. Earlier numbered documents retain their original audit/design context rather than serving as claims that every planned capability is implemented.

| Document | Purpose |
|---|---|
| [01 Existing project audit](01-existing-project-audit.md) | Verified features, full legacy parity inventory, defects, stack and migration. |
| [02 Technical architecture](02-technical-architecture.md) | Stack comparison, architecture decisions, costs and system boundaries. |
| [03 Product requirements](03-product-requirements.md) | Personas, workflows, states, new requirements and MVP boundaries. |
| [04 Data model](04-data-model.md) | PostgreSQL entities, ownership, constraints, retention and migrations. |
| [05 RBAC and tenant security](05-rbac-and-tenant-security.md) | Permission matrix, Auth, RLS, onboarding and threat model. |
| [06 Tournament engine](06-tournament-engine.md) | Legacy algorithm preservation, deterministic commands and corrections. |
| [07 API specification](07-api-specification.md) | Versioned resource catalog, concurrency, errors and [OpenAPI starter](api/openapi.json). |
| [08 Implementation roadmap](08-implementation-roadmap.md) | Exact next milestone, files/modules, acceptance and legacy parity checklist. |
| [09 Deployment and operations](09-deployment-and-operations.md) | Future Windows/staging setup, backups, restore and rollback runbooks. |
| [10 Testing strategy](10-testing-strategy.md) | Exact audit outcomes, limitations and future quality gates. |
| [11 Open decisions](11-open-decisions.md) | Product/rule questions, assumptions, traceability and decision log. |
| [12 UI and design system](12-ui-and-design-system.md) | Reference-based purple theme, navigation, forms and [clickable local preview](design-preview/index.html). |
| [13 Feature coverage](13-feature-coverage.md) | Every legacy capability plus the original SaaS requirements and future expansion rules. |
| [14 Bracket rules and references](14-bracket-rules-and-references.md) | Reviewed AERS/results references, the supplied IFA source/version and remaining rules acceptance work. |
| [15 Registration sharing](15-registration-sharing.md) | Promoter/director registration links, phone sharing, downloadable QR codes and print flyers; [sharing preview](design-preview/index.html#share). |
| [16 Implementation log](16-implementation-log.md) | Durable implementation checkpoint, actual verification and remaining work. |
| [17 Releases and Render](17-release-and-render.md) | Branch/PR strategy, tagged production releases and safe hosted setup. |
| [18 Hosted connection](18-hosted-connection-checkpoint.md) | Actual hosted configuration and exact-commit release evidence. |
| [19 Online testing](19-online-testing.md) | Existing online foundation walkthrough and provider limits. |
| [20 Tournament implementation](20-tournament-implementation.md) | Candidate tournament, registration, access/support and legacy compatibility evidence. |
| [21 Implemented API and import](21-tournament-api-and-import.md) | Actual event/access endpoints, command boundaries and historical SQLite import. |
| [22 Promoter directory](22-promoter-directory.md) | Candidate public profile design, social links, private follows and locally captured email notifications. |
| [23 Roadmap and samples](23-roadmap-and-samples.md) | Latest email-backlog decision, editable site roadmap, excluded sources and labeled sample catalogs. |
| [24 Agent reliability and skills](24-agent-reliability-and-skills.md) | Offline content-pinned skill installation, custom skills, instruction precedence and installed-version Next.js docs. |
| [25 Puller profiles and acceptance](25-puller-profiles-and-tournament-acceptance.md) | Verified v0.4.0 release, public player identity, consent-based challenges/affiliations and complete synthetic tournament validation. |
| [26 Signup contact and email deferral](26-signup-phone-and-email-deferral.md) | Optional phone, country-code selector and owner-directed immediate signup; exact configuration and release evidence. |

For original discovery history, read 01, 02 and 08. Their Phase 2A plans and initial test limits are historical; use newer checkpoints for implemented behavior and validation. Original bracket invariants passed 132/132 temporary-copy simulations; source hashes and bounded checks are under [evidence](evidence/audit-results.json).

Latest direction: **dark mode is the default**, the first demo promoter is **Ozark Mountain Arm Wrestling**, and the [bracket preview](design-preview/index.html#brackets) has separate round-based winners/losers paths with finals/reset and completed results. MFA remains deferred and full Flask feature parity remains mandatory. Nonsocial signup collects email, private cell number and password; sign-in uses email/password. The preview is sample UI only and does not create accounts or change real tournaments.

The design preview remains a separate visual reference. Released v0.4.0 has real tournament-link provisioning, event/access screens, profiles and challenges in `saas`; see checkpoints 20/25 for actual behavior and limits.
