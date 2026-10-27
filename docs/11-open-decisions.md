# Open decisions and assumptions

Phase 1 review list, 26 October 2026. These choices are not silently finalized by the documents. They do not block completing the audit; bracket-rule questions must be resolved before implementing affected transitions.

## Decisions requiring review

| ID | Decision | Proposed default | Required before |
|---|---|---|---|
| D01 | Target stack/new application directory | Next.js/TypeScript, Supabase/PostgreSQL, Drizzle, Vercel; separate `saas/`. Preserve both originals. | Phase 2 implementation. |
| D02 | Promoter approval | All promoter applications pending until audited platform approval; no self-granted permissions. | Phase 2 onboarding. |
| D03 | Staff grants; MFA deferred | Matrix in 05; scorekeepers record within assigned scope, directors correct. User deferred all MFA implementation/enforcement; no initial `aal2` gate. | Permissions in Phase 2; MFA only if later approved. |
| D04 | Supported event rules/federation | User selected the supplied IFA document as the initial reference (marked October 2023). Preserve version/source; no universal age/gender/weight inference. Obtain event-specific deviations and validate rule compatibility; see 14. | Eligibility and Phase 4 engine acceptance. |
| D05 | Age/weight eligibility | Explicit cutoff date, intervals/unit/allowance and required evidence; Kids/Masters labels alone do not validate eligibility. | Phase 3 registration. |
| D06 | Double-final reset and placements | Preserve conditional GF2; approve tied lower-place policy and whether all places are published. | Phase 4 competition. |
| D07 | Forfeit/DQ/no-show/withdrawal | Typed outcomes only after loss/standing semantics are approved. No unsupported “winner click” substitute. | Phase 4 affected commands / pilot operations. |
| D08 | Roster freeze, moves and corrections | Freeze on graph generation; amendments/early-result correction require explicit authorized command with impact/reason. | Phase 3/4 workflows. |
| D09 | Formats and seeding | Verified randomized double elimination first; manual seed/single elimination later; round robin optional. | Before additional format selection is exposed. |
| D10 | Table scheduling/rest | Stable identity reservations across arms/classes, same-event concurrency prevented; approve minimum rest, cross-hand overlap and fair queue ordering. | Phase 5 assignment. |
| D11 | Private event/discovery behavior | Draft/private inaccessible publicly; unlisted share behavior must be distinguished from genuinely private authenticated access. | Phase 3 publishing. |
| D12 | Athlete privacy, minors and waivers | Private DOB/contact; versioned consent; accountless assisted entry and verified claims; define guardian roles/evidence and retention with appropriate policy owner. | Before collecting real participant information. |
| D13 | Claims/duplicates/homonyms | No automatic name merges; event-local claim evidence and review, separate global account-linking. | Assisted claim release. |
| D14 | Registration capacity/waitlist/cancel | Atomic unique entries; decide per-event versus per-division seat rules, bundles, waitlist priority, late entries and refund rights. | Phase 3 policy implementation. |
| D15 | Payments/business model | Free/manual-paid pilot; choose subscriptions versus registration collection, promoter merchant onboarding/Connect and refund/dispute responsibility before Stripe. | Phase 6 commerce. |
| D16 | Offline/venue reliability | Online commands with stale/offline read-only display and operational fallback; no offline scoring promise. | Before choosing remote-venue pilot events. |
| D17 | Hosting regions/budget/backups | App/database near initial users; approved paid baseline plus PITR/object backup budget; proposed live DB RPO 5m/RTO 60m. | Any resource provisioning / real-event launch. |
| D18 | Authentication provider configuration | User-owned provider apps/secrets and callback domains; email recovery; Phase 2 BFF session adapter verification. MFA deferred. | Provider smoke tests / hosted staging acceptance. |
| D19 | Global admin access | Action-specific audited elevation and reason, recent primary authentication for sensitive account actions; MFA deferred. | Phase 2 platform admin. |
| D20 | Migration scope | Finished events first; pilot new event; no live mid-bracket cutover without separate rehearsal. Need actual source DB copies to validate historic data. | Import implementation and cutover. |
| D21 | Reuse ownership/license | Verify rights before copying reference UI/utility code; adopt architectural patterns independently in the meantime. | Copying reusable source. |
| D22 | Privacy retention/export fields | Approve public athlete opt-in, organizer operational PII access, audit/waiver/photo retention and personal deletion handling. | Real-data operation. |
| D23 | Nonsocial signup and phone purpose | Confirmed: collect email, private cell number and password; use email/password for sign-in. Cell is private contact-only, not login/recovery, and need not be unique. | Phase 2 signup/profile. |
| D24 | Look and feel | Confirmed: dark default with light toggle; purple `#4b45a1`, neutral surfaces, rounded cards, sidebar and compact tables. First demo promoter: Ozark Mountain Arm Wrestling. AERS-inspired separate round-based winners/losers lanes and finals; see 12/14. | Shared shell in Phase 2; bracket view in Phase 4. |
| D25 | Full feature preservation/expansion | Confirmed: preserve every supported Flask workflow plus original SaaS scope; track additions explicitly in 13. | Every milestone and Flask replacement release gate. |

## Assumptions used in the proposal

- The supplied directories are authoritative snapshots for this review; no promise is made about remote repository freshness. No real SQLite event data or installed reference dependencies were provided.
- Every tournament has exactly one owning organization, and one person can hold different roles in several organizations. Athlete registration is separate from organization membership.
- All verified legacy capabilities must be preserved before replacing event-day use. Fixes to unsafe behavior are documented; old shared credentials/global event selection are replaced.
- The initial product is one application and shared database. Cross-region active-active scoring, tenant databases, external brokers and native mobile apps are not initial requirements.
- This execution covers Phases 0/1 only. SQL migrations, application code, full platform tests and hosted deployment are future work; the audit evidence scripts are bounded review tools.
- Monetary plan prices are current published starting points and exclude reliability add-ons/usage; no purchase is authorized by choosing an architecture.

## Master request traceability

| Request sections | Design/evidence location |
|---|---|
| 1 existing projects | 01 audit; evidence scripts/results; L01–L20 inventory. |
| 2 technology evaluation | 02 ADRs, ten-criterion comparison, costs and portability. |
| 3 multi-tenancy; 4 accounts; 5 RBAC; 6 onboarding | 04 global/tenant model; 05 permissions/RLS/auth; Phase 2A in 08. |
| 7 profiles; 8 tournament management; 9 divisions | 03 requirements/workflows; 04 model; D04/D05/D12/D22. |
| 10 brackets; 11 live operations | 06 engine, legacy inventory and Phase 4/5 roadmap; 10 regression/concurrency/live tests. |
| 12 registration | 03 states; 04 entities/constraints; 07 contracts; D14 policies. |
| 13 API; 14 database | 07 resource catalog/OpenAPI starter; 04 schema/migration/seed design. |
| 15 backups; 16 security | 09 recovery/exports; 05 threat model and 10 security cases. |
| 17 UX | 03 four areas/workflows/accessibility; inventory parity; 10 browser tests. |
| 18 hosting | 02 architecture; 09 clean repository to staging and release/rollback. |
| 19 quality | 10 actual outcomes, future test matrix and realistic fixture. |
| 20 strategy; 21 documentation | 08 ordered milestones and acceptance; eleven numbered documents. |
| 22 operating instructions; 23 first execution | Read-only sources/hashes, temporary tests, review boundary and exact next milestone in 08. |

## Decision log and current milestone

| Date | Record |
|---|---|
| 2026-10-26 | Both local snapshots accessible; primary features verified in source, including newer functionality omitted by its stale README. |
| 2026-10-26 | Full request supplied after truncated paste; scope confirmed as Phase 0 and Phase 1 only. Preserve every supported primary feature. |
| 2026-10-26 | Fixed-engine invariants passed 132/132 temporary-copy scenarios; surrounding lifecycle/security/assignment defects documented. Original source hashes unchanged. |
| 2026-10-26 | Recommended separate TypeScript/PostgreSQL workspace and SQL-visible RLS/transaction boundary; awaiting architecture review before implementation. |
| 2026-10-26 | User revised scope priorities: MFA deferred; complete Flask functionality and original SaaS requirements retained; reference colors/style adopted; expansion remains a design requirement. |
| 2026-10-26 | User confirmed email/password sign-in, with cell number collected privately as contact information during nonsocial registration. No phone login or SMS/MFA gate. |
| 2026-10-26 | User selected dark as default, named first demo promoter Ozark Mountain Arm Wrestling, and supplied AERS/US Armwrestling results plus an IFA PDF as design/rules references. Preview updated; source-specific rules review recorded in 14. |
| 2026-10-26 | User supplied three local bracket screenshots. Preview refined to compact gold-highlighted name bars, thin connectors, champion strip/terminal, win–loss podium figures and visible match provenance; the sample competition graph and dark/purple app shell remain unchanged. |
| 2026-10-26 | User requested colored social sign-ins above the email form and event registration sharing with QR/phone/print support. Added preview controls and Phase 3 feature/permission contracts in 15; no public site was provisioned. |

The user authorized implementation, selected Render with owner-controlled published releases, requested two full-access administrators and chose local development first. The first identity/organization increment is implemented and tested; current acceptance gaps and the next milestone are in [16](16-implementation-log.md). Competition-policy choices remain due before the relevant tournament phases; see [08](08-implementation-roadmap.md).
