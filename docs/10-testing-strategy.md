# Testing strategy

Phase 1 verification record and implementation quality plan. Current audit checks do not constitute a SaaS security or production-readiness test suite.

The new foundation separately passed lint/typecheck/build, four contract tests, nineteen real PostgreSQL runtime-role checks and five Chromium browser flows. Both requested local administrator credentials were verified without printing them. See [16](16-implementation-log.md) and [database evidence](evidence/foundation-security-results.json). Earlier audit results below remain historical and do not claim that future tournament or hosted tests passed.

## Actual checks completed

| Check | Outcome | Limits |
|---|---|---|
| Primary source availability and inventory | Readable; SHA-256 hashes recorded for both original source trees. | Local ZIP snapshots only; remote branch/history and real event data not checked. |
| Legacy bracket simulations | **132 passed, 0 failed**: 2–32, 64, 128 entrants; two seeds; reset/no-reset final outcomes. | Internal loss, placement uniqueness/completeness, match-count and termination invariants; not all graph paths or approved federation placements. |
| Primary HTTP characterization | Unauthenticated writes 401; public state 200; repeated result 409; simple undo 200/clears result; reset 200/preserves first-round draw. | Flask test client, no real browser/network. |
| Reproduced defects | Global event changed across sessions; Windows first rename failure; manual shared-athlete double booking accepted; fixed engine starts after old results; reset leaves winner event. | Reproduction in generated temporary data, not modified originals. |
| Reference module checks | AES-GCM roundtrip/name binding/tamper rejection, 100 one-instance serialized updates, encryption downgrade rejection, Host/Origin/JSON guard checks passed. | Dependency-free direct calls; not the existing Jest/Vitest suites or cloud behavior. |
| Original source preservation | Saved primary runner before/after snapshots identical. | Final integrity readback should also compare hashes before delivery. |
| Current dependency advisory lookup | Not completed: temporary-copy npm lookups failed DNS; automatic approval review rejected the network retry. | Sending dependency metadata to npm requires explicit approval; no vulnerability-free claim. [Status](evidence/dependency-results.json). |
| Updated visual preview | Local Chrome checks passed: navigation/demo result dialog, light/dark toggle, password mismatch/confirmation/discard, visible mobile navigation and 430px viewport with no horizontal overflow. No JavaScript exceptions or external HTTP requests. | Prototype only; does not validate application authentication or scoring. [Results](evidence/preview-results.json). |
| Dark-default/bracket revision | Fresh-load dark mode and exact promoter name passed. Four eight-entrant fixture states passed route, match-count and loss-count checks; trace, hand filters, graph/list, podium and mobile-contained bracket scrolling passed. | These are visual-fixture checks, not production engine or IFA certification. |
| Social buttons and registration sharing | Social options appear before the email form with three locally loaded colored icons. Independent QR decoding passed for default/custom URLs and PNG/SVG outputs. Copy/native sharing/fallback/download controls passed with stubs; desktop, 430px phone and print layouts were reviewed. | No messages were sent or real printer invoked. Example destination is not live; hosted registration, production permissions and real phone-camera/printed-paper scans remain to be tested. |

Reproduce from the project root:

```powershell
python docs/evidence/audit_checks.py
node docs/evidence/reference_checks.cjs
```

The first requires Flask installed and uses a temporary workspace copy. It captures the observed Windows rename failure, forces garbage collection to continue independent checks, and leaves original behavior/source intact. Direct simulation writes affect only the copy. Results live in [audit-results.json](evidence/audit-results.json) and [reference-results.json](evidence/reference-results.json). Source and test runtime versions are recorded separately.

The original reference's full frontend/backend suites, build/typecheck/lint/coverage remain unrun; that source tree was not installed or changed. The initial machine runtime was Node 21.5.0/npm 10.2.4; the new workspace uses isolated Node 24.22.1. Real social-provider callbacks, tournament correctness/load, full exports/PDF, restore drills and hosted checks remain unrun. Foundation PostgreSQL/browser checks have now run separately; broader test layers below remain future quality gates.

## Test layers

| Layer | Coverage | Execution |
|---|---|---|
| Pure domain Vitest | Permission matrix, eligibility bounds, state transitions, draw/topology/advancement/standings and correction plans. | Every change; fixtures and property tests; no DB mocks presented as integration tests. |
| PostgreSQL integration | Migrations, composite FKs/uniqueness, RLS/grants/helpers, runtime actor context, locks/rollback, idempotency, outbox and reservations. | Real disposable PostgreSQL/local Supabase in CI with owner and runtime roles tested separately. |
| API contract | Validation/unknown fields, auth/scoping, pagination, errors, revision/header semantics and output schemas. | Contract fixtures + HTTP handlers; verify no private fields in public responses. |
| Playwright | Public discovery; signup/recovery/profile; onboarding/invitations; scoped dashboards; assisted/athlete registration; scoring/correction/table/display flows. | Multi-user browser contexts, tablet viewport and keyboard paths; local Auth and staged provider smoke. |
| Operational/security | Dependency/secrets scan, media/file boundaries, CSRF/cache/realtime leakage, performance, restore and rollback. | PR gates where deterministic; rehearsals before release and on significant changes. |

## Two-promoter fixture

Missouri organization has an owner, admin, director, scorekeeper and two events. Texas organization has an independent owner and concurrent event. At least one person is an owner in Missouri but only a table-scoped scorekeeper in Texas. One athlete enters both organizations through a global profile; each registration has different private snapshots and history. Include accountless homonyms, a spelling variant, same athlete across left/right divisions, unpublished event, suspended membership/org, deactivated user, expired invitation and a platform administrator.

Seed visibly different private values in each org so leaked objects are detectable. Fixtures must not rely on “nothing exists in the other tenant.” Add an event under the same organization to test event-only staff limits; cross-org checks alone cannot catch director access to another event in their own organization.

## Mandatory security cases

For every tenant resource and permission boundary, test list/get/create/update/delete or command/export/download/channel operations as relevant. Substitute organization/event/child IDs independently; assert 404/denial, no data mutation and no foreign names/PII in response. Tests include:

- An athlete cannot grant membership, alter a role, approve a promoter or claim a same-name participant without proof.
- An org admin cannot invite Owner/platform or edit billing/ownership. A director/table operator cannot mutate another event/table. Last-owner removal races preserve an owner.
- RLS denies cross-tenant SELECT/INSERT/UPDATE/DELETE under runtime role; owner-role test passes do not count. Cross-parent FK inserts fail even if a query omits a filter.
- Transaction-local actor context disappears after rollback/commit and cannot survive connection reuse. Missing actor denies private rows. Helpers do not recurse or bypass the intended scope.
- Suspension, deactivation and invitation revocation affect current commands, exports and realtime refresh paths; stale JWT role metadata cannot preserve access.
- Private cache/object/export keys and signed links cannot be substituted across tenants. Public schema excludes DOB/contact/measurement/consent/private notes at every nesting level.
- CSRF, unexpected origins, unsafe redirects, token logging, uploaded file type/size spoofing and stored unsafe URLs are rejected. Ordinary authorized sessions work without MFA; no initial route/policy requires `aal2`.
- Nonsocial signup collects and validates email/private cell/password, requires email confirmation and supports email/password login/recovery. Cell is absent from public schemas, logs and token metadata. Shared family contact numbers do not create an identity collision, and entering another number cannot grant login/recovery authority. Social onboarding collects missing contact details without creating a second identity.
- Registration sharing allows only scoped Owner/Admin/assigned Director tooling. Substitute event and organization IDs to verify denial. Public links and QR assets contain no private fields or staff tokens; scans still enforce publication, dates, capacity and eligibility. Test stable links through title changes, cancellation and registration closure. See [sharing acceptance criteria](15-registration-sharing.md#acceptance-criteria).
- Privileged reads and corrections create reasoned attributable audit records; ordinary runtime cannot edit/delete audit records.

## Tournament correctness and concurrency

Freeze legacy graph fixtures before porting. Test 2, 3, 4, 5, 8, 16, 32 plus larger and odd fields, deterministic recorded draws, byes, both final outcomes, complete standings and every supported typed elimination policy. Explicitly test that GF1 upset does not complete the division. Confirm imported legacy rules are marked unknown rather than invented.

Use separate database connections and barriers to submit opposite winners with one starting revision. Exactly one commits; the loser receives a conflict/precondition result. Parallel identical idempotency keys return one effective result; changed payload under the same key fails. Inject rollback after recording the result but before propagation and verify all state/audit/outbox changes roll back together. Parallel different events must progress independently.

Correct an early result after dependent results exist, verify exact invalidation closure, keep unrelated compatible decisions and clear impacted table/athlete reservations. Reset preserves draw but creates new version/history; cancel preserves registrations; finalized brackets reject normal scoring/correction until authorized reopening. Deleting a started registration/division must fail.

Capacity tests: two athletes race for last seat, repeated registration retries create one active entry, simultaneous multi-division signup is all-or-nothing according to the approved policy, waitlist promotion cannot oversell, and approved measured-weight moves revalidate eligibility/capacity. No-show/rest rules only enter tests after their expected behavior is decided independently.

## Live and browser scenarios

Exercise all legacy inventory items L01–L20 with a parity checklist. Announcer and table staff receive committed winner feedback; public overlays show the correct event/match even after reset. Duplicate/out-of-order realtime events, missed updates, tab sleep, stale browser revision and network reconnect converge by refetching the authoritative revision. Disconnect disables unsafe scoring and shows stale status. Never infer offline correctness from PWA installation.

Check keyboard navigation, dialog focus/return, screen-reader names/status, readable contrast, errors beyond color, reduced motion and desktop/tablet layouts. Display brackets must remain legible at large fields; layout success requires visual review, not only a DOM assertion. No accessibility guarantee is claimed for the legacy screens.

## Release and performance gates

Provisional load fixture: ten simultaneous events, eight tables each and fifty spectator displays per event, with synthetic registered fields up to 128. Derive command rate from realistic staff cadence plus a burst factor, not an arbitrary requests-per-second boast. Targets for staging approval: score-command p95 <=1 second under the agreed workload, public refresh/invalidation convergence <=3 seconds normally, no lost/duplicate results or cross-tenant leakage. Measure DB pool limits, locks, reconnect fanout and costs; revise targets before making service promises.

Require passing build/lint/typecheck, domain/API/PostgreSQL tests, core E2E, dependency/secret gates and a documented restore drill. Skip/unavailable infrastructure is a failed readiness gate, not a pass. Coverage focuses on permissions, state/graph branches and transaction behavior; publish gaps rather than using one global line percentage as proof of safety. Each milestone reports exact commands/outcomes and unperformed checks.
