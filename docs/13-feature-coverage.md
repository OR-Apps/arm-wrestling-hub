# Feature coverage and expansion register

Updated 27 October 2026. The user requires every supported Flask workflow plus the original SaaS scope, with room for future features. The tables retain the complete requirements. Candidate 0.2.0 implements the legacy workflows and core SaaS event/access increment described below; future scope is not silently removed. MFA remains explicitly deferred.

Current v0.5.1 registration implementation/rollout evidence is in [guide 27](27-tournament-registration-workflow.md): connected setup/open/share/entry controls, approved eligible-account name search, stable account-linked entries, private own-entry summaries and explicit display-only tournament lists. Acceptance passes 188 unit cases (including the same 132 Flask scenarios), 105 database checks plus historical imports and 18 browser flows. Historical candidate counts below describe the original increment. Signup phone is now optional and email confirmation deferred as recorded in [26](26-signup-phone-and-email-deferral.md).

## Candidate implementation evidence

L01–L20 now have application modules: independent persisted event IDs; defaults seeded once; custom classes and both arms; stable accountless/self identities; guarded rosters; fixed double elimination/finals/placements; descendant-aware corrections; reset/cancel history; graph/list/path/loss views; automatic/manual conflict-safe tables; announcer/live displays and polling; archived fixed/wave import. The engine matches **132 frozen original-Python scenarios**. The real tournament/security suite passes **22 cases**, the foundation suite **19**, and browser acceptance **7 flows** (including QR decoding, print/mobile, conditional reset final, user access changes, support actions/attribution/stale tabs). Explicit support expiry also passes browser verification.

This is local candidate evidence, not a live-event certification. Synthetic SQLite wave/fixed imports pass source/count/map/replay/idempotency checks; a real customer database and full event-day/restore rehearsal have not been supplied/completed. No IFA certification or production concurrency/load claim is made. See [checkpoint 20](20-tournament-implementation.md) and [implemented API/import guide 21](21-tournament-api-and-import.md).

N01/N03/N05 and event core N07–N11/N14–N16/N18/N20/N23–N26 now have implementations or foundation evidence, with limits: OAuth providers await configuration, event branding is theme/name/venue (media management remains future), polling provides committed live updates, exports are CSV/JSON, and support is not account-token exchange. N02 real-provider linking, N06 accountless claims, N12 alternative formats/manual seeding, N13 typed forfeit/DQ/no-show policies, N17 actual restore/load drills, N19 billing/notifications and full generated OpenAPI remain explicit later gates. Membership management exists; email invitations remain future. None of these later additions is required to duplicate unsupported capabilities in the original Flask app.

Administrator access management is now tracked explicitly:

| ID | Requirement | Candidate behavior |
|---|---|---|
| N27 | Administrator create/manage any promoter tournament | Server/SQL permissions, mandatory administrative reasons, tenant-scope and cross-promoter browser tests. |
| N28 | Global user management and RBAC | Paginated directory, versioned role/activation edits, last-admin/owner guards, promoter and event/table roles. |
| N29 | Action-enabled impersonation | Recent sign-in, required reason, 15-minute session-bound grant, banner/exit, both actors audited, no nested/admin targets or account-security/platform-role edits. |
| N30 | Public promoter directory and social profiles | Candidate0.3.0: public logo cards/search/location filters, profile/editor pages, validated Facebook/Instagram/YouTube/website links, sample labels and preserved private account contacts. See22. |
| N31 | Follow promoters for new tournaments/events/info | Candidate0.3.0: verified-user opt-in/out, atomic outbox, first-publication dedup, current eligibility checks, confirmation-only unsubscribe and actual local inbox tests. Owner chose local email first; hosted sender/worker configuration is a separate release gate. |
| N32 | Public website roadmap and administrator tracking | Candidate0.3.0: collapsible milestones, status/search filters, honest active progress, live/local badges and versioned/audited administrator edits. |
| N33 | Event and puller reference samples | Candidate0.3.0: explicitly labeled read-only catalogs and operator import; no invented accounts/results/relationships; raw source folders excluded from Git. Owner authorized local and Render samples. |

Latest decision supersedes N31's activation plan: **follow emails are Backlog**. The tested code/history is preserved, but default UI/API/queue/worker guards are off and pending deliveries are cancelled. Sender setup no longer blocks releasing unrelated site features. See23.

## Legacy coverage

| Legacy ID | Required capability | Module / milestone | Acceptance evidence required |
|---|---|---|---|
| L01 | Sign-in/session/logout; protect administration | Identity / 2A | Individual account replaces shared password; email/password and scoped access work. |
| L02 | Create/name/save/open independent events | Tournaments / 3 | Multiple events in one org and simultaneous orgs; one browser cannot switch another's event. |
| L03 | Keep saved event data and import older single-file events | Migration / pilot | Read-only source, source-ID maps, dry-run/count/result reconciliation. |
| L04 | Seed legacy classes only once; preserve deliberate deletion | Divisions / 3 | Kids, Men Amateur/Pro and Masters defaults; deletions do not reappear. |
| L05 | Add/edit/remove weight/skill/custom classes, including women's classes | Divisions / 3 | Same capabilities with structured rules and post-start guards. |
| L06 | Assisted name-only entry; multiple classes; independent Right/Left | Registration / 3 | Walk-ins work without accounts; no lost left-hand capability. |
| L07 | Roster removal and edits locked appropriately after start | Registration + competition / 3–4 | Unauthorized late add/remove/edit rejected; controlled amendment path available. |
| L08 | Grouped roster, highlight same athlete across entries, confirmation | Registration UI / 3 | Stable identity highlight, clear confirmation, homonyms stay separate. |
| L09 | Randomized padded fixed double elimination, snake byes/odd fields | Competition / 4 | Frozen graph fixtures and parity tests from 2 through large/odd fields. |
| L10 | Winner/loser advancement, conditional GF2 and placements | Competition / 4 | Transaction tests; no duplicate advancement or premature completion. |
| L11 | Undo result, invalidate descendants, keep unrelated valid results | Corrections / 4 | Preview/reason/audit; independently verified dependency closure. |
| L12 | Cancel bracket retaining entries; reset preserving original draw | Competition / 4 | Distinct commands, version/history retained, stale display events removed/superseded. |
| L13 | Class selector, show/hide, connectors, path highlight and standings | Bracket UI / 4 | Usable graph and original viewing controls, including lower bracket/finals. |
| L14 | 1–20 tables/default four; automatic queue/conflict avoidance | Operations / 5 | Same event setup, identity-based conflict checks across arms/classes. |
| L15 | Manual assign/unassign; busy-table/count guards | Operations / 5 | Manual commands honor the same table/athlete constraints as automation. |
| L16 | Announcer current/upcoming queue, starts, scoring and winner feedback | Announcer / 5 | Full event-day rehearsal; pending reset is not marked complete. |
| L17 | Public table panels, current/on-deck, bracket following, loss roster, overlays/top three | Publishing/display / 5 | All display information retained, privacy-safe, responsive/reduced-motion behavior. |
| L18 | Registration / Bracket Management / Announcer / Live navigation | Shared UI / 2A, 3–5 | Destinations remain easy to reach without iframe/global-event coupling. |
| L19 | Automatic screen refresh | Publishing/live / 5 | Poll/realtime/reconnect recover committed revisions without duplicate announcements. |
| L20 | Older wave-engine historical data | Migration + competition / 4/pilot | Import/read historical results; one active engine/version per division. |

Name autocapitalization, shared admin credentials and global event selection are replaced with better identity/UI behavior; these are not reasons to lose registration or administrative capabilities. The old engine's parallel writable routes are consolidated after regression tests rather than perpetuated as a correctness defect.

## New product coverage

| ID | Original/new requirement | Module / milestone | Scope and acceptance |
|---|---|---|---|
| N01 | Email/private-cell/password registration | Identity / 2A | Email/password sign-in/recovery; optional private cell contact with US-default country selector. Signup confirmation deferred; no phone uniqueness/login/MFA. |
| N02 | Google/Facebook/Microsoft alternatives, identity linking | Identity / 2A adapters, 2B real tests | Social optional to users; all requested providers retain scope; do not claim unconfigured buttons work. |
| N03 | Profile updates, verification, recovery, deactivation | Identity / 2A–2B | Current account status and sessions enforce changes. |
| N04 | Organizations, differing cross-org roles and controlled onboarding | Organizations/authorization / 2A–2B | Pending requests grant nothing; approval/invitations/suspension audited. |
| N05 | Tenant isolation/RLS, platform oversight and audited privileges | Authorization/audit / 2A onward | Real PostgreSQL cross-org and same-org/event scope tests; no client-only filtering. |
| N06 | Reusable athlete profiles, private PII, accountless claims | Athletes/registration / 2A–3 | No name/email-only claims; private contact/DOB never in public output. |
| N07 | Venue/date/time zone, branding, visibility, policies and lifecycle | Tournaments / 3 | Draft/publish/open/close/check-in/run/complete/archive plus explicit cancel/postpone/amend. |
| N08 | Configurable hand/gender/age/weight/skill/open/custom divisions | Divisions/rulesets / 3 | Approved typed eligibility and frozen ruleset versions, not universal hard-coded federation rules. |
| N09 | Discovery, self/assisted entry, duplicates/capacity/cancellation | Public/registration / 3 | One identity across orgs, atomic multi-entry signup and policy states. |
| N10 | Waitlists, waivers/guardian workflows and division moves | Registration / 3, policy-gated | Explicitly configured, tested policies before exposure; not silently dropped. |
| N11 | Deterministic engine, concurrency/idempotency, finalization | Competition / 4 | Real conflict/retry/rollback/correction tests in addition to topology fixtures. |
| N12 | Manual seeding/single elimination evaluation; optional round robin | Competition / later extension | Retain evaluation scope; approve rules and independent tests before selection. |
| N13 | Forfeit/DQ/no-show/withdrawal | Competition/operations / 4–5 | Typed rule-approved outcomes and preserved historical results. |
| N14 | Check-in/weigh-in, staff/table workflow, live coordination | Operations / 5 | Private measurements, staff-specific permissions and no double booking. |
| N15 | Realtime, reconnect, duplicates/stale-session behavior | Publishing/operations / 5 | DB authoritative, committed events only, poll fallback; offline write support separately evaluated. |
| N16 | CSV/JSON and PDF evaluation, scoped exports | Exports / pilot; PDF later | Consistent authorized data, formula safety and private download; exports are not backups. |
| N17 | Backups/PITR/restore, monitoring, rollback and Windows/staging | Operations / foundation onward; release gate | Actual rehearsals and approved service budget before real-event hosting. |
| N18 | Versioned API/OpenAPI, maintainability and mobile readiness | All modules / every milestone | Services outside page handlers, schemas, bounded API contracts and tested migrations. |
| N19 | Optional payments/subscriptions/refunds and notifications | Billing/notifications / 6, approved scope | Server pricing/provider webhook reconciliation, no payment dependency for free pilot. |
| N20 | Reference-based accessible responsive look and feel | Shared UI / 2A onward | Purple tokens, light/dark, mobile navigation, keyboard/focus and full event-day readability. |
| N21 | Future feature expansion | All modules / every milestone | Each addition gets module/permission/API/data/test ownership below; no generic platform rewrite. |
| N22 | MFA | Identity / deferred | Explicitly excluded from current implementation and release gating; revisit only if later requested. |
| N23 | Dark default and named first demo promoter | Shared UI + seeds / 2A | Start dark on fresh load with light toggle; Ozark Mountain Arm Wrestling is the organization name, independent from event title. Preview updated; production pending. |
| N24 | AERS-style winners/losers rounds and IFA reference | Competition/results / 4 | Separate lanes, final/reset, graph/list/filter/trace/standings controls. Preserve actual draw provenance and validate rule-specific rematches before a compliance claim; see 14. |
| N25 | Promoter/director registration link, phone sharing, QR and print flyer | Tournaments/registration/publishing / 3 | Candidate implements scoped official share tools, canonical link and independently decoded PNG/SVG/print; lifecycle/privacy rules remain authoritative. See 15 and 21. |
| N26 | Social sign-in first with colored icons | Identity/shared UI / 2A | Google/Facebook/Microsoft above email form, equal prominence and recognizable provider assets; actual OAuth remains gated by provider configuration. |

## How to add the user's next features

Before implementation, add a row with an ID and the following fields: problem/user, workflow, owning module, affected organization/event scope, permission, private/public data, schema migration, API contract, UI destination, dependencies, acceptance test and intended phase. Mark it proposed/approved/implemented/verified separately. Do not mark a feature verified until its evidence passes.

Use events/outbox for optional integrations, stable athlete/event identifiers for new views, frozen ruleset/engine versions for competition changes and additive migrations for storage changes. Keep payments, rankings, notifications or other future modules outside core graph advancement. Extend shared UI tokens and components instead of copying entire screens. New features must continue to pass legacy and tenant-isolation checks.

No need to choose every future feature now. The architectural boundaries support additions while the register keeps new commitments visible and prevents old functionality from being lost.

N30, N32 and N33 are now released in v0.3.0 and verified locally/on Render; see23 for exact evidence. N31 remains Backlog and disabled at all delivery/opt-in boundaries.


## Puller profiles and complete tournament acceptance, candidate0.4.0

N06 gains opt-in user-configured public profiles, photographs, nickname/state/social links and explicit profile navigation from registration, brackets, tables and finalized results. Accountless identity claims remain deferred; walk-ins and samples stay separate. Athlete-to-promoter affiliations require both sides' consent and create no staff grants. Existing reviewed applications create an owner membership and a draft promoter profile. Supermatches include challenges and acceptance only, as the owner selected; scheduling/scoring remain future scope.

L01–L20 remain implemented as described above. The expanded browser walkthrough completes both arms, a conditional reset final, finalized placements, event completion and anonymous results navigation. It found and fixed the public bracket draw-shape bug; real PostgreSQL regression23 now checks that projection. The original132 frozen Python scenarios still pass unchanged, with legacy fixed/wave import reconciliation retained. Automated acceptance is not an actual event-day/load/restore rehearsal or real customer-backup reconciliation. See25 for exact current evidence and remaining gates.
