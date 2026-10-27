# PostgreSQL data model

Phase 1 full-product schema design. The identity, organization, application and audit subset now has an applied local migration and Drizzle projections in `saas/`; see [16](16-implementation-log.md). Tournament entities and the illustrative SQL below remain planned. The database uses organization-scoped rows and RLS.

## Ownership and identifiers

Use application UUIDs, UTC `timestamptz`, explicit IANA event time zones, integer minor monetary units plus ISO currency, fixed-precision weight values plus declared units, and named check constraints. All tenant tables carry immutable `organization_id`; event-owned tables also carry immutable `tournament_id`. API inputs never determine owner IDs independently of an authorized parent.

For each tenant parent expose a unique `(organization_id,id)` key; for event children expose `(organization_id,tournament_id,id)`. All tenant foreign keys include the organization, and event relationships include tournament where applicable. A globally unique UUID alone does not prove that a child belongs to its supplied organization/event. Do not allow cascading organization reassignment.

```mermaid
erDiagram
  USERS ||--o| ATHLETE_PROFILES : owns
  USERS ||--o{ MEMBERSHIPS : holds
  ORGANIZATIONS ||--o{ MEMBERSHIPS : grants
  ORGANIZATIONS ||--o{ TOURNAMENTS : hosts
  TOURNAMENTS ||--o{ EVENT_PARTICIPANTS : contains
  ATHLETE_PROFILES o|--o{ EVENT_PARTICIPANTS : links
  TOURNAMENTS ||--o{ DIVISIONS : defines
  EVENT_PARTICIPANTS ||--o{ REGISTRATION_ENTRIES : enters
  DIVISIONS ||--o{ REGISTRATION_ENTRIES : receives
  DIVISIONS ||--o{ BRACKETS : versions
  BRACKETS ||--o{ MATCHES : contains
  MATCHES ||--o{ MATCH_RESULTS : records
```

## Global and platform-owned entities

| Entity | Key fields and constraints | Privacy/access |
|---|---|---|
| `users` | UUID PK; unique `auth_subject`; status active/deactivated; created/deactivated times. Auth provider stores credentials. | Own profile or privileged audited administration. No public user directory. |
| `user_private_contacts` | User PK/FK; cell number normalized with country code, contact update timestamps and explicit notification consent preferences. Required for completed nonsocial signup. No unique-phone constraint. | Owner only by default; promoters receive only explicitly authorized event contact snapshots. Contact-only number: no phone login, SMS confirmation or recovery authority implied. Never store a password here. |
| `athlete_profiles` | UUID PK; unique user FK; public display name/team/photo metadata and visibility choice. | Public fields only by opted-in projection; own full profile. |
| `athlete_private_profiles` | Profile PK/FK; legal name, contact, DOB, location/preferences as needed. | Owner only; minimum fields copied with consent into an event registration snapshot. |
| `platform_role_assignments` | User, role, grant/revoke actor and timestamps; only platform role here. | Restricted administration; never user-editable metadata. |
| `roles`, `permissions`, `role_permissions` | Stable permission codes; role scope global/org/event; unique role-permission pair. | Seeded built-in definitions; custom role editing deferred. |
| `promoter_applications` | Applicant, proposed org/contact/description/location/time zone, status, reviewer/reason, reviewed time; prevent duplicate open application per applicant/proposal. | Applicant and reviewers; creates no membership until approval. |
| `ruleset_templates` | Versioned reusable public/platform templates and attribution; immutable published versions. | Explicit published templates only. Tenant overrides use organization-owned rulesets below. |

Separate PII tables prevent accidentally selecting DOB/contact with public profile columns. Display names do not establish athlete identity. Do not expose provider emails in public results.

## Organization and event entities

All rows below are tenant-scoped unless explicitly stated.

| Entity | Principal fields | Constraints/indexes and relationships |
|---|---|---|
| `organizations` | Name/unique slug, public description/branding/contact projection, private contact, location/IANA zone, pending/active/suspended/revoked status. | Global UUID; organization status gates administrative commands. Prefer separate private settings table. |
| `organization_memberships` | Org/user/role/status, grant actor; membership represents one user in that org. | Unique org/user; role scope check; index user/status/org. Owner changes lock organization and preserve >=1 active owner. |
| `organization_invitations` | Org/email-normalized/role/optional tournament, token hash, expiry, issuer, accepted/revoked. | Unique token hash; no plaintext token retention; pending invite uniqueness; verified recipient acceptance. |
| `tournaments` | Org, slug, name, venue/description/cover, schedule/deadlines/time zone, operational phase, publication/access mode, disposition, capacity, revision. | Unique org/slug; `(org,id)` key; index published/start and org/phase/start; deadline/time checks. |
| `tournament_amendments` | Event, previous/new schedule or policy revision, reason/actor/time. | Append-only; no silent replacement of material policies. |
| `tournament_staff` | Event/user/role/optional table assignment, active interval. | Unique event/user/role/scope; composite event and table FKs; validate role event scope. Org membership alone need not grant event scoring. |
| `rulesets` | Org, name, immutable version, typed configuration, format, supported engine version. | Unique org/name/version; validate configuration; existing brackets pin version FK. |
| `divisions` | Event, display label, hand, gender category, min/max ages, cutoff policy, weight boundaries/unit, skill/open/custom values, capacity, pricing reference, ruleset version. | Unique normalized event division key; validated bounds; event/org FKs; do not infer rules from display text. |
| `event_participants` | Event-local identity, optional global athlete profile FK, public display-name snapshot, optional claim status, stable event participant ID. | At most one linked participant per event/profile (partial unique index); accountless identities stay distinct until verified. |
| `participant_private_details` | Participant/event, legal name/contact/eligibility data snapshots, consent/retention timestamps. | Composite participant FK. Staff permissions determine field-level projection; no public grant. |
| `participant_claims` | Participant/requesting profile, token hash or evidence reference, expiry/state, approver/reason. | One active claim per participant/requester; atomic verified linking; no cross-event automatic propagation. |
| `tournament_registrations` | Event/participant, status, signup source, submitted actor, confirmation/cancellation timestamps, policy version. | One header per event/participant; composite participant FK. Payment ownership separate. |
| `registration_divisions` | Registration/participant/division/event, state, eligibility decision, fee snapshot, waitlist position. | Partial unique `(org,event,participant,division)` for active states; capacity allocation under division lock. Composite FKs enforce all parents same event/participant. |
| `weigh_ins` | Participant/event, measured value/unit, operator/time, supersedes ID and accepted status. | Append-only measured history; entries reference accepted measurement where required. |
| `waiver_versions`, `waiver_acceptances` | Event/waiver version hash/text reference; registration/person/guardian evidence, accepted time. | Immutable version; unique registration/version/required signer; private signer information; no fake acceptance for imports. |

## Competition, commerce and operations entities

| Entity | Principal fields | Constraints/indexes and relationships |
|---|---|---|
| `brackets` | Division/event, version, ruleset/engine version, lifecycle, random seed/draw metadata, revision, supersedes. | One active bracket per division via partial unique index; no simultaneous legacy/fixed engine. Reset/cancel preserve history. |
| `bracket_entries` | Bracket/registration entry/participant, seed and slot. | Unique bracket/registration entry; unique bracket seed/initial position; all sources same division/event. |
| `matches` | Bracket/event, stage/round/position, state, p1/p2 entry IDs, winner/loser if decided, revision. | Unique bracket/stage/round/position; composite bracket-entry FKs; p1 != p2; winner/loser must match nonnull slots; no same athlete self-match. |
| `match_edges` | Bracket/source/destination/slot/winner-or-loser kind. | All references same bracket/event; unique destination/slot for graph-routed slots; slot check 1/2; reject cycles at graph commit. |
| `match_results` | Match/command, outcome type, winner/loser where defined, actor/reason/time, supersedes result. | Append-only result revisions; unique command ID; one effective result via match pointer; no destructive overwrite. |
| `standings` | Bracket/version/participant/place/tie group/status/publication revision. | Unique bracket/participant; place >=1; ties explicitly allowed only by ruleset; derived projection, not independent scoring truth. |
| `competition_tables` | Event/number/name/active. | Unique event/number; legacy supported range 1–20 initially. |
| `table_assignments` | Table/match/assigned time/released time and operator. | Unique active table and active match via partial indexes; composite event FKs. |
| `athlete_reservations` | Event/participant/active assignment; optional rest-until. | Unique event/participant while reserved; coordinates manual and automatic assignment across all divisions/hands. |
| `payments` | Event/registration, provider account, object ID, amount/currency, payment/refund state. | Unique provider/account/object; server-calculated amount; append transaction/refund ledger as needed. No card data. |
| `payment_webhook_events` | Provider/account/event ID, signature-verified reception/state. | Platform operational inbox; unique event ID per provider account; mapped to exact org/payment. |
| `audit_events` | Org/event optional, actor/assurance/privileged context, command/action/resource, reason, minimized before/after, request ID/time. | Append-only ordinary access; org/time, event/time and actor indexes. Platform-only events have null org with action-specific constraints. |
| `idempotency_records` | Actor/org/event/action/key/request hash, resulting status/resource/revision/response reference and expiry. | Unique actor/org/action/key; avoid NULL uniqueness holes using a normalized scope key or separate global scope table. Same key/different hash is conflict. |
| `outbox_events`, `jobs` | Org/event, revision, type, minimized payload, attempts, lease/next attempt/completed. | Commit with domain command; indexed pending lease/available time; unique command/event kind; worker retries are idempotent. |
| `export_jobs` | Org/event/requester/filter/format, revision snapshot, status, private object path, expiry. | Authorization on creation and download; indexed requester/time; short-lived signed link after recheck. |
| `legacy_imports`, `legacy_id_maps` | Org/event/source fingerprint/version, counts, namespace/table/local ID to target UUID, warnings. | Unique fingerprint/source namespace/local ID; idempotent imports; preserve original snapshot/hash. |

Example ownership constraint shape:

```sql
-- Design fragment: all parent keys and policies must also exist in the migration.
UNIQUE (organization_id, tournament_id, id)
FOREIGN KEY (organization_id, tournament_id, division_id)
  REFERENCES divisions (organization_id, tournament_id, id)
  ON DELETE RESTRICT
```

All mutable aggregate roots include a monotonically increasing revision. Cross-row properties such as graph acyclicity, ruleset membership, permitted lifecycle transitions and immutable org ownership require reviewed triggers and application transactions; ordinary `CHECK` constraints cannot inspect other rows. Avoid redundant participant/division IDs unless backed by a composite relationship that prevents divergence.

## Deletion and retention

Use `RESTRICT` for organizations, tournaments, registrations, played brackets, results, payments and audit relationships. Cancel/archive/deactivate through commands. Cascade only disposable draft children or join rows where the aggregate has never been published/played and policy explicitly permits deletion. Deactivating a user revokes sessions/roles and can pseudonymize personal data later without deleting historical match facts. Audit PII must be minimized so deletion requests do not require rewriting all history; retention durations require product/privacy approval.

Global athlete profile deletion must not cascade into other promoters' historical results. Event snapshots retain only permitted information; optional global links can be removed/pseudonymized through a controlled workflow. Legal and consent policy is unresolved in [open decisions](11-open-decisions.md), not assumed from this schema.

## Migration and seed plan

Phase 2 SQL migration order: runtime/helper roles and schemas; users/organizations/membership/application/invitation; permission definitions; policies/grants and audit. Phase 3 adds events/rulesets/participants/registrations; Phase 4 competition; Phase 5 tables/jobs/projections; optional commerce later. Every step is tested by constructing an empty database and upgrading the previous released schema.

Synthetic seed: **Ozark Mountain Arm Wrestling** as the first Missouri promoter, plus an independent Texas promoter; two events under Missouri plus one simultaneous Texas event; owner/admin/director/scorekeeper users with different cross-org memberships, one athlete registered in both organizations, private/DOB fields to detect leakage, accountless entrants and unpublished events. Organization and tournament names remain separate fields. Never seed real provider accounts or hard-coded credentials. Freeze test fixtures and engine expectations independently of implementation output.
