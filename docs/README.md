# Arm wrestling SaaS discovery and design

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

Start with 01, 02 and 08. Review architecture/migration decisions before Phase 2A implementation. Bracket invariants passed 132/132 temporary-copy simulations; source hashes and bounded checks are under [evidence](evidence/audit-results.json). Reference full build/tests and current dependency advisories remain unverified for the reasons recorded in 10.

Latest direction: **dark mode is the default**, the first demo promoter is **Ozark Mountain Arm Wrestling**, and the [bracket preview](design-preview/index.html#brackets) has separate round-based winners/losers paths with finals/reset and completed results. MFA remains deferred and full Flask feature parity remains mandatory. Nonsocial signup collects email, private cell number and password; sign-in uses email/password. The preview is sample UI only and does not create accounts or change real tournaments.

The [signup preview](design-preview/index.html#signup) now places colored social-provider buttons first. The [Share & QR preview](design-preview/index.html#share) supports copying, phone sharing, QR downloads and a printable flyer. Its default address is an explicitly labeled example; an existing published registration URL can be entered to generate a usable QR. Live tournament-link provisioning remains Phase 3 implementation scope.
