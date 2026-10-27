# Existing project audit

Reviewed 26 October 2026. Scope: Phase 0 and Phase 1 of [the complete request](../initial-request-to-review-code.md). Both supplied directories were accessible. This is an audit of the local downloaded snapshots, not a claim about the current GitHub branches. Neither original project was modified.

## Recommendation

Preserve the tournament application's event workflows and characterize its fixed double-elimination engine before porting it. Create a separate SaaS workspace with PostgreSQL, organization-based tenancy, named user identities and transactional application services. Adapt the reference project's React organization, validation and CI practices; do not use either local storage/authentication design as the SaaS foundation.

The modernization must preserve **all supported legacy features** listed below. A feature may move to a later delivery phase, but it cannot disappear silently from the release plan. Bug compatibility, shared passwords and a global active event are not preservation requirements.

## Evidence and verification

Primary source prefix `P`: `Armwrestling_V34_1_Fixed_Download/`. Reference source prefix `R`: `example-project-tsm-manager-hub-main/tsm-manager-hub-main/`. Line references identify the supplied snapshots.

- Read the complete primary `app.py`, six HTML templates, launcher, requirements, README and version notes. Reviewed the reference manifests and lockfiles, entry points, routing, middleware, storage/encryption, OAuth, subprocess/connectors, scheduler, read model, representative UI/data utilities, tests and CI.
- [Reproducible primary checks](evidence/audit_checks.py) import and exercise only a temporary copy. [Results and SHA-256 inventory](evidence/audit-results.json) record original files before/after, actual schema and observed HTTP responses. Python 3.14.7 / Flask 3.1.3 are review-runtime versions, not pinned project requirements.
- [Reference module checks](evidence/reference_checks.cjs) and [results](evidence/reference-results.json) exercise dependency-free modules without starting connectors or writing to original data.
- No tournament databases or runtime secret files were supplied. Schema findings come from source and a newly initialized temporary database. Existing live-data quality and upgrade behavior against real historic databases remain unverified.
- No browser automation, production load test, authenticated provider test, dependency advisory scan or hosted validation was completed. The reference has no installed dependencies and requires Node >=24 / npm 11.21.1; the available runtime is Node 21.5.0 / npm 10.2.4. Its complete Vitest/Jest suites, build, lint, coverage and Snyk gates were not run. No passing historical CI result was assumed.
- An npm vulnerability lookup against temporary manifest/lockfile copies failed DNS resolution for all three packages. Automatic approval review then rejected a network-enabled retry because it would send dependency metadata to the public npm registry without explicit permission. Approval was requested; advisory status remains unknown. [Scan status](evidence/dependency-results.json).

## Primary technology and persistence

| Area | Verified implementation |
|---|---|
| Server | Python; Flask constraint `>=3.0,<4`; stdlib SQLite, pathlib, random, secrets, hmac and JSON. No Python runtime pin or transitive lockfile. |
| Browser | Jinja-served HTML; inline plain JavaScript and CSS; SVG bracket connectors. No React, TypeScript, bundler, component package or external frontend dependency. |
| Startup | `START_WINDOWS.bat` installs requirements on every launch, sets a shared default admin password, invokes `py app.py`. `app.py:607` binds Flask's development server to `0.0.0.0:5000`. |
| Events | `Tournaments/<slug>/tournament.db` plus `name.txt`; `active_tournament.json` selects one event for the entire server (`app.py:8–58`). New event creates a separate SQLite file. |
| Sessions | `.session_secret` generated on import, signed Flask session, one `admin` boolean; HTTP-only cookie, SameSite=Lax, twelve-hour lifetime (`app.py:9–15,59–81`). No named user identity. |
| Schema upgrades | Import-time initialization, `CREATE TABLE IF NOT EXISTS`, conditional arm column, one-time default-class seed. A legacy top-level `tournament.db` is copied, not deleted. No versioned migrations. |

### Actual database schema

| Table | Fields and role |
|---|---|
| `divisions` | `id,name,arm`; case-insensitive unique class name plus arm; default arm Right. |
| `players` | `id,division_id,name`; a row is a division registration, not a global athlete. |
| `matches` | `id,division_id,round,slot,p1,p2,winner`; unique division/round/slot. Created but not used by the active fixed bracket routes. |
| `results` | `id,division_id,stage,round,slot,p1,p2,winner,bye`; older wave-based engine. |
| `placements` | `division_id,player_id,place`; composite primary key division/player; used by older engine. Fixed standings are computed. |
| `bracket_nodes` | `id,division_id,stage,round,slot,sort_order,p1,p2,winner,bye,inactive`; fixed graph state. |
| `bracket_edges` | `source_id,dest_id,dest_slot,kind`; unique source/destination/slot/kind; winner/loser routing. |
| `table_assignments` | `match_id` primary key, `table_number,assigned_at`; table-number uniqueness is only checked in code. |
| `app_settings` | Key/value strings, including table count and class-seed marker. |
| `win_events` | Incrementing ID, match/division/player and timestamp; created lazily, latest 30 returned to displays. Not an immutable audit log. |

The temporary database had **zero foreign-key definitions**, with SQLite FK enforcement disabled. No tenant IDs, users, organization memberships, registrations linked to accounts, payments, waivers, check-ins or weigh-ins exist. Match winner membership, graph topology, participant uniqueness and table exclusivity lack database constraints.

## Complete legacy feature inventory and migration obligations

| ID | What exists today | Evidence | Target disposition |
|---|---|---|---|
| L01 | Shared admin sign-in, persistent session, logout and protected administrative writes/pages. | `P/app.py:59–81`; `templates/login.html` | Preserve sign-in/logout UX; replace credentials with per-user authentication and permissions in Phase 2. |
| L02 | Create/save/open named events; name the initial event without discarding registrations; sanitized folder names and collision suffixes. | `P/app.py:16–113` | Preserve event creation/switching in Phase 3; selection becomes browser navigation with explicit tournament ID. |
| L03 | Each event keeps its own data; startup copies an old single-file database into an imported event. | `P/app.py:47–58` | Preserve import and data retention with a dry-run importer and source-ID mapping. |
| L04 | Default Kids; Men Amateur/Pro 155, 176, 190, 210, 231, 232+ lb; Masters 198, 199+ lb. Classes seed only once so deletions persist. | `P/app.py:141–165` | Preserve as a named legacy preset, not universal eligibility rules. |
| L05 | Add/edit/remove Men, Women and Masters weight/skill classes; women's classes created on demand; generic division CRUD API. | `P/app.py:459–545`; `templates/index.html:9–11,73–101` | Preserve structured and custom class management in Phase 3. |
| L06 | Name-only assisted registration into multiple classes; independent Right/Left checkbox per class; corresponding arm division created on demand; older registrations default Right. | `P/app.py:527–574`; `templates/index.html:5–8,61–72` | Preserve multi-entry registration and accountless walk-ins; use stable participant IDs. |
| L07 | Remove registrations before a bracket starts; prevent roster additions/removals and class-manager edits after results/bracket nodes exist. | `P/app.py:503–524,527–534,570,575–582` | Preserve roster locking with explicit controlled amendment commands. |
| L08 | Grouped roster, click a name to highlight all same-name registrations, automatic capitalization, registration confirmation. | `P/templates/index.html:28–45,71–72` | Preserve cross-division athlete highlighting by identity and clear confirmation; avoid forced capitalization. |
| L09 | Randomized fixed double-elimination draw, power-of-two padding, snake-distributed byes, winner/loser routing, odd field handling. | `P/app.py:244–338` | Preserve algorithm behavior subject to regression/rules review in Phase 4. |
| L10 | Record one winner, resolve dependent nodes/byes, conditional second grand final, compute final standings. | `P/app.py:256–283,342–379` | Preserve with transactions, version checks, explicit lifecycle and immutable result history. |
| L11 | Undo a recorded win and invalidate its descendants; rebuild slots and preserve unaffected compatible decisions. | `P/app.py:380–410` | Preserve correction capability and preview affected matches; add reasons/audit. |
| L12 | Cancel a bracket while keeping registrations; reset results while preserving the first-round draw. | `P/app.py:115–138`; `templates/fixed.html:8–12` | Preserve as distinct audited commands; retain superseded history. |
| L13 | Class selection, show/hide bracket, winners/losers sections, SVG progression links, athlete path highlighting, placements. | `P/templates/fixed.html:14–53` | Preserve interactive bracket views in Phase 4. |
| L14 | Configure 1–20 competition tables (default four); auto-assign ready fixed matches in division/sort order; avoid overlapping normalized names in automatic assignments. | `P/app.py:170–192,423–433` | Preserve table operations, replace name matching with athlete reservations and fair queue policy. |
| L15 | Assign/unassign a ready match to a table through API; reject an occupied table or reducing table count below occupied numbers. | `P/app.py:434–455` | Preserve and surface in staff UI; enforce athlete conflict checks on manual commands too. |
| L16 | Announcer screen: per-table current match, winner buttons, next-match previews, unassigned queue, bracket start buttons, completion indicators, brief winner flash. | `P/templates/announcer.html` | Preserve dedicated event-day screen in Phase 5; fix pending-reset completion indicator. |
| L17 | Public `/live` and `/display`: tables, current/on-deck athletes, small bracket following current match, colored zero/one/two-loss roster, five-second winner overlay, top-three completed cards, responsive/reduced-motion styles. | `P/app.py:412–422`; `templates/live.html` | Preserve public broadcast display in Phase 5 using a privacy-filtered event projection. |
| L18 | Registration / Bracket Management / Announcer tabs plus a separate Live View; iframe shell and same-origin tab messages. | `P/templates/shell.html` | Preserve navigation destinations using normal routes rather than iframe composition. |
| L19 | Polling: registration 15s; bracket 2.5s; announcer 3s; live 1.8s. | Template load timers | Preserve automatic refresh behavior; add revision-based reconnect/revalidation and optional Realtime. |
| L20 | Older wave engine remains exposed through `/api/generate` and `/api/winner`, including two-loss progression and final reset. | `P/app.py:207–242,584–605` | Import/read historical results; retire parallel write engine only after fixed-engine parity is demonstrated. |

README describes an older version and says connectors/table scheduling are absent; current source implements them. This inventory follows code, not those stale claims.

### Unsupported or limited capabilities

Kids and Masters are labels; no date of birth, age cutoff, measured weight, actual gender eligibility or federation rules are validated. Weight and skill are encoded in class names, in pounds; open-ended `+` values are labels. There is no account self-registration, persistent athlete identity, email/OAuth login, promoter organization, staff role, publication lifecycle, venue/date/time-zone configuration, pricing, payments, waitlist, waiver, guardian consent, structured forfeit/DQ/withdrawal, manual seeding UI, single elimination, round robin, calendar scheduling, protected export/backup facility, or full offline workflow. The table queue is an ordering heuristic, not a time schedule.

## Bracket behavior and correctness evidence

`build_fixed` shuffles roster IDs, creates a padded winners tree and alternating losers rounds, then routes winners and losers to predetermined slots. Winners dropping into the lower bracket are reversed to reduce immediate rematches. `resolve` repeatedly propagates decided paths and byes, marks empty nodes inactive and disables GF2 when the undefeated finalist wins GF1. A lower-bracket finalist winning GF1 activates GF2. The original draw is reconstructed for reset. `fixed_placements` derives first/second from the finals, then uses reversed lower-bracket elimination order for remaining places.

The characterization runner passed **132/132 scenarios** covering fields of **2 through 32, 64 and 128**, two seeds and both final outcomes. It verifies termination, complete unique placements, two losses for every eliminated athlete and the expected played-match count `2N−2` or `2N−1`. This tests internal invariants; it does not certify federation-approved lower placing/ties or every random path. Reset draw preservation, a simple undo and repeated-result rejection are also checked through HTTP routes. Complex correction replay and browser behavior require the Phase 4 suite.

## Findings and risks

| Priority | Verified finding | Consequence and treatment |
|---|---|---|
| Launch blocker | Global active event read repeatedly from one file; second authenticated test client changes events when the first creates/selects one (`app.py:21–30,57–58`). | Simultaneous independent promoters cannot use this process safely. Every target route, query and cache must carry event/organization scope. |
| Launch blocker | Shared password has a source/launcher default; no users, roles or login throttling. | No attribution, least privilege or safe public administration. Replace, never migrate this password. |
| Launch blocker | Public `/api/state` returns the entire active event and saved tournament list; `state()` also assigns tables and creates `win_events` (`app.py:194–206,457`). | Read requests mutate operations; no publication/privacy boundary. Split commands from public projections. |
| High | `with conn()` commits/rolls back but does not explicitly close SQLite connections; initial event rename raised Windows PermissionError, then succeeded after garbage collection. | File locks can block naming/moves and accumulate connections. New storage must use explicitly bounded connections. |
| High | No foreign keys, structural graph constraints, unique active table-number constraint or global athlete identity. | Orphan/cross-class references and conflicting assignments are not prevented by the database. |
| High | Manual table assignment checks table occupancy but not athlete overlap (`app.py:434–448`). Temporary fixture auto-assigned one shared-athlete match; manual assignment of the other returned 200. | A person can be called to two tables. Share reservations across all assignment paths. |
| High | Fixed start checks only fixed nodes, whereas old-engine generate checks both engines. Test: fixed after old results returned 200; reverse order returned 409. | Two incompatible graphs can coexist for one division. Use exactly one active bracket version and a one-way migration. |
| High | Read/check/update result path has no row lock, version token or durable idempotency record (`app.py:368–378`). Sequential duplicate returns 409, but no multi-writer guarantee was established. | Concurrent scoring may lock/error or conflict. Target command must atomically serialize graph advancement. |
| High | No CSRF token/origin validation, explicit secure-cookie configuration, HTTPS termination or rate limit. Foreign-Origin write accepted by test client. | Browser SameSite mitigates some attacks; this is not proof of an exploitable cross-site request. Add server request/session protections before hosting. |
| Medium | Reset/cancel delete nodes but do not clear or supersede `win_events`; reset fixture retained one event (`app.py:115–138`). SQLite node IDs may be reused. | Stale display events can refer to recreated matches; use immutable command events and bracket versions. |
| Medium | Athletes are inferred from normalized name for auto scheduling/highlighting. Duplicate registration is allowed; homonyms merge and spelling variants split. | Use event participants, optional account linkage and explicit claim verification. |
| Medium | Rank assignment serializes lower-bracket elimination order; no tied-place policy. Announcer considers a division completed after GF1 even if GF2 is pending (`announcer.html:17`). | Final standings/completion need explicit approved semantics; do not preserve incorrect labels. |
| Medium | Generic rename bypasses class-manager post-start guards; startup/data migrations and file selection have no cross-process coordination. | Centralize invariants in application services; freeze ruleset versions. |
| Operational | Development server, install-on-launch, mutable filesystem, full-state polling and repeated scans; no automated backup or audit trail. | Not suitable for elastic hosting; keep originals usable during migration and adopt managed durable storage. |

Values are mostly parameterized SQL and HTML renderers escape names; no verified SQL-injection or stored-XSS exploit was established. These useful protections do not resolve tenancy/authentication gaps.

## Separate reference application review

### Stack and organization

| Layer | Manifest range | Resolved local lockfile |
|---|---|---|
| React / React DOM | `^19.2.0` | 19.3.0 |
| TypeScript | `~5.9.3` | 5.9.3 |
| React Router | `^7.9.4` | 7.18.4 |
| Vite | `^7.1.9` | 7.3.7 |
| Tailwind / Vite adapter | `^4.3.3` | 4.3.3 |
| Express | `^5.1.0` | 5.2.1 |
| dotenv / googleapis | `^17.2.3` / `^164.1.0` | 17.4.2 / 164.1.0 |
| Vitest / Jest / Supertest | `^5.0.3` / `^30.2.0` / `^7.1.4` | 5.0.3 / 30.5.2 / 7.3.1 |
| Toolchain | Node >=24; `.nvmrc` 24; npm 11.21.1 | Not installed in this environment |

These are snapshot versions, not claims of current latest or vulnerability-free releases. Three lockfiles are present; direct root manifest entries match their lockfile root metadata. This is not a full lockfile regeneration or advisory check.

Frontend: strict TypeScript React SPA, `App.tsx` routes, `features/*`, `components/ui/*`, shared data context, typed API wrappers, URL-based filters and pure table helpers. Backend: CommonJS JavaScript Express with separated app factory/listener, routes/services/utils, read model, sync orchestration and tests. There is no Next.js, relational database, ORM, shadcn/ui or end-user auth/RBAC.

UI uses bespoke Tailwind components, Lucide icons, accessible status/error primitives and sortable tables. `Modal.tsx` has dialog semantics and Escape handling but no implemented focus trap, focus restoration or title association; clickable table rows lack keyboard interaction. Adopt patterns selectively after accessibility review, or use tested shadcn/Radix primitives.

### Persistence, auth and API

`R/server/services/stores.js` stores full JSON files with per-instance Promise write queues, temporary-file replacement and fsync. Startup enables AES-256-GCM; the store name is authenticated data. A key comes from environment, macOS Keychain or a home-directory file. Encryption module checks passed for roundtrip, wrong-store rejection and tag tampering; 100 updates through one store instance were serialized; keyless downgrade was rejected. Queues are not cross-process locks or cross-file transactions. POSIX mode bits do not establish Windows ACL protections.

`R/server/index.js` deliberately binds `127.0.0.1`; `middleware/localOnly.js` restricts Host, Origin/fetch-site and JSON writes. Module checks confirmed rejection of foreign Host/Origin and form writes without browser provenance. This is laptop/browser protection, not user authentication. Anyone reaching an allowed local endpoint has that manager's authority. Google OAuth connects one manager's Drive/Docs/Sheets integration (`routes/google.js`), stores one token set and uses process-memory one-time state; it is not a login/account/membership system.

The API is unversioned `/api/*`, with per-route validation, body cap, some consistent errors, ETags on a single cached snapshot, service injection and route tests. There is no OpenAPI contract or tenant scope. `services/readModel.js:381–401` has one process-wide cached snapshot. Page data reads stay separate from expensive connector sync: a useful boundary to adapt. Claude CLI/MCP, Snowflake/Salesforce, Slack/Gong and Google integrations are unrelated to tournament execution and should not be inherited.

### Build, deployment, dependencies and tests

Root scripts run Vite/Express in parallel; build runs TypeScript plus Vite; local production Express serves `client/dist`. `start` uses POSIX `NODE_ENV=production`; `prepare` invokes Git and `chmod`; Google setup and hooks use shell scripts. A ZIP without `.git` and native Windows shells need changes. Background in-process timers, encrypted local stores and CLI subprocesses are incompatible with a direct serverless lift-and-shift.

There are **11 frontend test files** (Vitest/jsdom/testing-library setup) and **14 backend test files** (Jest/Supertest), including API Host/Origin, storage, encryption, scheduling, connectors and task policy checks. Jest's 70% line threshold covers `services` and `utils`, excluding routes/middleware from that coverage gate. No Playwright suite is present. The CI defines lockfile regeneration, lint/tests/build, coverage, shellcheck and Snyk jobs; pins action commits; uses read-only repository permissions and Dependabot. Snyk requires a secret and installs its CLI at `latest`, creating an external availability/reproducibility dependency. Its configured presence does not prove scans pass.

### Adopt, adapt or reject

| Decision | Items |
|---|---|
| Adopt pattern | Feature-based React organization; typed API boundary; pure helpers; injected app/service dependencies; loading/errors/empty states; no connector work on read; read-only CI token; lockfiles; regression tests. |
| Adapt | Tables, badges, panels and filters to tournament domain/accessibility; snapshot/ETag to scoped projections; queue/checkpoint concepts to durable database jobs; CSV formula neutralization with expanded malicious-cell tests. Verify reuse/license rights before copying code. |
| Reject as SaaS foundations | Local-only security as authorization; one token store; JSON persistence; process-wide cache/scheduler; desktop CLI integration; shell-dependent setup; shipping the reference business domain. |

## Migration strategy

1. Freeze and retain both source snapshots. Record source hashes and keep production local data backed up independently. Complete review of the Phase 1 decisions before large implementation.
2. Establish a new `saas/` application, PostgreSQL schema, tested permissions/RLS and two-organization fixtures. Keep the local tournament app working throughout.
3. Capture seeded bracket/route fixtures and approved rules before porting the pure engine. Add expected graph fixtures and comparison tests; preserve L01–L20 through the mapped phases.
4. Build a read-only importer using SQLite read-only mode/backup snapshots. Namespace local IDs by source event; parse recognizable class labels, preserve unknown labels for review. Never merge names into global accounts automatically. Handle old `results` and fixed `bracket_nodes` explicitly; flag mixed-engine data.
5. Dry-run into staging with row counts, entrant/arm/class mappings, results and standings comparison. Import idempotently with source fingerprint mappings. Treat historic DOB/weight/waiver/payment as unknown, not fabricated. Require organizer confirmation of identity/rules ambiguities.
6. Pilot a new event, rehearse corrections/reconnects/restoration, then migrate selected events. In-progress cutover is deferred unless separately rehearsed; finished events can initially be imported read-only. Rollback returns operators to the untouched local application and reconciles any new results explicitly.

Implementation sequence, acceptance tests and the exact next milestone are in [the roadmap](08-implementation-roadmap.md). Product questions requiring organizer decisions are in [open decisions](11-open-decisions.md).
