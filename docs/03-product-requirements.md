# Product requirements

Phase 1 proposed product baseline. The complete [user request](../initial-request-to-review-code.md) governs scope. Legacy inventory L01–L20 in [the audit](01-existing-project-audit.md) is a mandatory parity checklist for migration; this document distinguishes existing behavior from new work.

## Product and personas

Independent promoter organizations run simultaneous events. Athletes maintain one account across organizations; organizer-assisted accountless entry remains supported. Organization ownership and staff permissions never arise from athlete registration or an unapproved promoter application. The public sees only deliberately published event information.

| Area | Required navigation and work |
|---|---|
| Public | Event discovery/list, event detail and rules, promoter profile, published brackets/schedules/results, full-screen live display. |
| Athlete | Profile and privacy, eligible events, registration with multiple division/arm entries, waivers/consent, optional checkout, confirmation, my events/check-in, results history. |
| Promoter | Organization switcher/settings, application status, staff invitations, event list/wizard, divisions, registration/roster, check-in/weigh-in, brackets, announcer/tables, results, exports. |
| Platform | Approval/suspension/restoration, user/organization oversight, audited privilege operations, configuration and operational health. |

Promoter routes retain explicit organization and event identifiers. The selected organization is navigation context, not an authorization claim. A user who is an owner in Missouri and a scorekeeper in Texas sees distinct capabilities in each.

## Requirements and acceptance behavior

| ID | Requirement | Observable acceptance |
|---|---|---|
| PR01 | Accounts | Nonsocial signup with email, private cell number and password; email/password sign-in and email recovery; Google/Facebook/Microsoft alternatives; profile changes/deactivation; stable cross-organization identity. MFA deferred. Cell is contact-only. |
| PR02 | Controlled onboarding | Capture name/contact/description/location/IANA zone/branding; pending application yields no promoter permissions; approval provisions membership transactionally; suspension denies new commands. |
| PR03 | Scoped staff | Owner/admin invites a permitted role and scope; single-use expiring invitation; one user's memberships differ by organization; last owner cannot be removed accidentally. |
| PR04 | Athlete privacy | Public display name/photo/team separate from legal name/contact/DOB; private by default; promoter sees only authorized event-specific information. |
| PR05 | Assisted entries and claims | Staff can register a person without an account; claiming requires evidence and audited approval, never only a matching name. |
| PR06 | Event setup | Name, venue/location, IANA time zone, UTC instants/schedules, deadlines, description, cover, capacities, policies, visibility, pricing and staff assignments. |
| PR07 | Divisions | Hand, event-defined gender/age/weight/skill/open/custom dimensions; legacy default preset; no assumed federation age/gender/weight rule. |
| PR08 | Registration | One or more eligible division/arm entries; atomic duplicate/capacity checks; explicit confirmation, permitted cancellation, optional waitlist/payment, waiver/guardian workflow where configured. |
| PR09 | Check-in | Clear registered/checked-in/weighed/eligible states, private weight records and audited reassignment with organizer permission. |
| PR10 | Competition | Double-elimination parity: recorded randomized draw, byes, lower bracket, conditional reset, standings and immutable results/corrections. Evaluate single elimination/manual seeding separately; optional round robin deferred. |
| PR11 | Live operations | Ready/pending/completed matches, call next, table-specific scorekeeping, table count/assignment/unassignment, no athlete double booking, no-show actions under approved rules. |
| PR12 | Legacy operator views | Registration roster grouping/highlight, bracket selection/show-hide/trace/connectors, announcer current/upcoming queues and winner feedback, live tables/roster/bracket/top-three overlays. |
| PR13 | Corrections | High-risk changes preview impact, require permission and reason, check expected revision and record superseding audit events. Reset preserves draw; cancel preserves registrations. |
| PR14 | Live synchronization | Reconnect recovers current revision; duplicate result cannot advance twice; stale staff sees conflict; public display excludes all private profile/registration fields. |
| PR15 | Portability/recovery | Authorized CSV/JSON exports, evaluated PDF bracket reports; backups separate from exports; restore rehearsal and event operations runbook. |
| PR16 | Accessibility | Keyboard-operable core flows, meaningful focus, labeled dialogs, adequate touch targets, readable contrast, status beyond color, tablet layout and reduced motion. |
| PR17 | Share registration | Owner/Admin/assigned Director can prepare a tournament registration link, copy/native-share it, show/download a matching QR and print a flyer. Public access/eligibility/capacity rules still apply; see 15. |

## State models

Tournament operational phase follows `draft → published → registration_open → registration_closed → check_in → in_progress → completed → archived`. Publication is also an independent access flag so closing registration does not hide an event. Transitions record actor/reason/timestamp and validate prerequisites: at least configured divisions to open, roster freeze/eligible entrants to start, all required brackets resolved to complete. Smaller walk-in events may traverse stages through an explicit validated setup command; no silent arbitrary state edits.

Cancellation is a terminal disposition with registration/refund handling; postponement pauses registration/start and records a schedule amendment. Original schedules and published revisions remain in history. Completed results are locked; authorized reopen/correction generates a new revision and republishes visibly. Archive changes editing availability, not retention by itself.

Registration header: `draft → pending → confirmed → cancelled`; optional `waitlisted` and `expired` branches. Entry-level state tracks each division separately: `pending, confirmed, withdrawn, disqualified`. Payment has its own state machine, never encoded as the registration status alone. Check-in/weigh-in are operational records, not proof of payment. Registration eligibility is revalidated at confirmation and weigh-in where required.

## Rules that require explicit configuration

Freeze a ruleset version on every division/bracket: hand; age calculation date and ranges; gender category/eligibility policy; weight unit, precision, interval boundaries and allowance; experience levels; max entries; no-show/rest/forfeit/DQ rules; double-final reset; seeding; tied places. Preserve legacy class names when imported but label eligibility unknown until reviewed.

Do not permit a new bracket while a ruleset choice affecting correctness is unresolved. Single elimination and round robin must be separately approved and tested before they are selectable. An athlete withdrawal after scoring is a command that preserves prior results; deleting the athlete is not an acceptable implementation.

## Important workflows

1. Athlete discovers a published event, signs in, checks eligibility, selects arm/classes, accepts versioned waivers, confirms a server-priced registration or proceeds to optional payment, then sees confirmation and check-in instructions.
2. Staff selects an explicit event, assists walk-in entry, records private weigh-in, resolves eligibility, freezes/draws the division, calls matches to tables and records winners with visible persistence/conflict feedback.
3. Director previews a correction's affected matches, provides a reason, submits against a revision and reviews the new graph. Unaffected results remain. Public output updates only after commit.
4. Broadcaster opens event-specific Live View without private staff credentials; it shows current tables, on-deck preview, small active brackets, loss indicators, winner overlays and completed top-three cards.

Use explicit confirmation for cancellation, reset, event deletion/archive with side effects and dependent-result correction. Normal live winner entry should remain quick, with clearly separated athlete buttons and a constrained correction path. A success indicator means persisted state, not an optimistic local prediction.

## MVP boundary

The user's updated priority is complete legacy functionality plus the previously requested SaaS features, delivered through incremental milestones. The pilot scope below is a sequencing choice, not deletion of later requirements. [Feature coverage](13-feature-coverage.md) tracks legacy and new scope; additions get an explicit module, acceptance criteria and migration/API impact before development.

The fastest safe MVP is free or manually paid registration, approved promoter onboarding, the agreed identity/security foundations without MFA, published events and multi-arm entries, verified double elimination, corrections, table/announcer/live-display parity and scoped exports. Paid checkout, subscriptions, broad automated notifications, additional formats and PDF reports follow defined gates. Email/password plus Google/Facebook/Microsoft remain required product scope; missing provider credentials/app approval must be reported as a staging/release gap, not shown as a working sign-in button.

## Visual direction and signup experience

Adopt the reference application's purple brand colors, rounded panels, compact tabular views, persistent sidebar and clear page headers. Dark appearance is the default; light neutral canvas/white panels remain available as a user-selected alternative. Use the same tokens for public, athlete and promoter areas. The first demo promoter is Ozark Mountain Arm Wrestling. The design system and preview are in [12](12-ui-and-design-system.md). The live display keeps the legacy table/athlete/bracket/on-deck/winner information with larger typography and motion controls.

Signup displays Google, Facebook and Microsoft first, with recognizable colored icons and clear sign-in labels, followed by an **Or register with email** divider. Nonsocial signup collects email, cell number with country selector, password and password confirmation; display name is collected for the profile. Explain that cell number is private contact information and not used for sign-in. Provide email/password sign-in and email recovery. Social signup remains optional and prompts for missing private contact/profile fields during onboarding without changing the provider-linked identity. No authenticator setup or SMS challenge is part of the initial flow.

Complete offline operation is **not** an MVP promise. During disconnection, retain read-only last-known display with a visible stale indicator and disable scoring; use a rehearsed operational fallback. A PWA install or service worker does not provide conflict-safe offline tournament administration. See [open decisions](11-open-decisions.md) for adoption blockers and [the roadmap](08-implementation-roadmap.md) for feature sequencing.
