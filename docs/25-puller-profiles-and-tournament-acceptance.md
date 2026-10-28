# Puller profiles, challenges and tournament acceptance

The owner's public-profile policy in [checkpoint 30](30-public-puller-profiles.md) supersedes this historical document's opt-in/private-puller publication behavior. Contact information and private tournament entries remain protected.

Requested 27 October 2026. **v0.4.0 is live and verified locally and on Render.** PR [19](https://github.com/OR-Apps/arm-wrestling-hub/pull/19) merged at `bfdaa3d909d80c2516c37068ac346d32be9cadce`; the [published release](https://github.com/OR-Apps/arm-wrestling-hub/releases/tag/v0.4.0) points to that immutable commit. All 17 migrations are applied locally and hosted. Earlier candidate/progress sections below preserve implementation history; the final verified release section is authoritative.

## Decisions

- Build user-configured puller profiles with a separate public identifier, public name, nickname, state/country, biography, profile photograph and validated major social links. Keep phone/email/birth dates/eligibility measurements private. Signup collects starter profile fields; existing and social accounts complete their profile in the app. Publication is an explicit user choice.
- Make directory, registration, table, bracket and results names navigable. Resolve tournament participant identities explicitly. Walk-ins receive event-scoped summaries; imported reference samples stay separate and labeled. Never merge people by name or claim a sample account automatically.
- Owner selected **challenges and acceptance only** for supermatches. Include request, accept, decline and cancellation, separate received/sent tracking, revisions, idempotency and audit. An accepted challenge is not a played/scored result. Scheduling, scoring and best-of formats stay future work. Follow emails remain disabled; use in-app requests.
- Preserve existing promoter applications, approval and owner memberships. Add athlete-to-promoter affiliation requests with promoter approval and withdrawal, without granting staff permissions. Public affiliations require both sides' consent and currently public/active profiles. Approval of a new promoter should leave its owner a ready-to-edit draft promoter profile.
- Run complete synthetic local tournaments through creation, self/walk-in registration, both arms, winners/losers brackets, reset final, finalization and results. Extend real browser coverage and retain independent Flask graph comparisons; distinguish automated acceptance from an actual live-event rehearsal or real customer-backup reconciliation.

## Design direction

Retain the existing dark slate/purple identity: canvas `#101827`, surface `#202e3c`, border `#344557`, violet `#7866df`, light text `#f3f5fa`, muted text `#aab9cf`. Use the installed application typography. Put a large portrait and puller name/nickname at the top, with location, focused social actions and a clear challenge button. The main column is a readable activity timeline and promoter affiliations; a quieter sidebar holds profile context. Avoid invented Elo, achievements, records or stock portraits. On phones stack identity, actions and activity in that order. Keep sample and event-only identities visually distinct.

## State

Skills verified against the offline catalog. Existing application is clean at main commit `785b0f7`. New migration was generated using the installed Supabase CLI before editing. No hosted mutations or release have occurred for this increment yet.


## Local implementation checkpoint

Candidate package version is0.4.0. Additive migration `20261027214717_puller_profiles_challenges_affiliations.sql` is applied **locally only**, bringing the local ledger to15; never edit it. Hosted remains14 migrations/v0.3.0. New tables/functions separate opt-in puller identities, private sanitized photographs, two-party supermatch challenges and approved non-staff affiliations. New promoter owners receive a draft profile; no existing public promoter URL changes.

Local build/type checking pass.175 unit cases pass, including the original132 frozen Python graph cases and new closed-profile/challenge contracts. New real-PostgreSQL profile/challenge/affiliation suite passed14 checks against synthetic fixtures. Existing foundation19, tournament22, promoter/backlog8, roadmap11 and historical-import suites pass after adapting promoter acceptance to its newly pre-created draft profile. Browser and visual review are in progress, including full both-arm completion and final public result/profile navigation. No new hosted user, profile publication, challenge or affiliation has been created in this increment.

Photographs use explicitly pinned `sharp`0.35.5, already present as Next's dependency. The browser crops a bounded JPEG; the server independently verifies format, bounds decompression, re-encodes192px JPEGs and strips metadata. Binary records live in a private table behind current profile visibility, with same-origin no-store responses. This avoids arbitrary remote-image fetches and preserves Render's ephemeral-filesystem deployment model. A future object-storage adapter can replace this bounded photo store without changing public profile IDs.

Current Next.js16.4.3 bundled Server/Client Component and Route Handler documentation was reviewed, along with the current Supabase changelog/RLS guidance and Sharp output behavior. Current cipher deprecations do not change this Node24 TLS setup or non-extension SQL migration. Skills remain read-only local installations; source snapshots and raw-data exclusions remain intact.


## Validation progress and fixes

The full browser tournament test found a pre-existing public-bracket rendering failure: the public SQL projection carries the frozen draw inside its graph but omits the duplicate top-level field consumed by the loss-roster UI. The service now normalizes that safe public projection from the already-public graph; the new PostgreSQL and browser regressions exercise it. No applied migration or bracket result was rewritten. The test completes both arms, deliberately exercises a Right-arm reset final, finalizes both brackets, closes registration and completes the event, then follows anonymous results to walk-in and account-linked profiles.

Fixed a profile/photo acknowledgement race by retaining the confirmed revision while refreshed server components arrive. Also made the longer fixed sidebar scroll so Sign out remains accessible. A repeat-run profile-search assertion now identifies the intended profile by ID rather than assuming names are unique. Profile screenshots reviewed in dark/light desktop and430px phone layouts; snapshots remain ignored/private.

Two additional local additive migrations check affiliation authority before exposing revision feedback and index cross-event activity/affiliation history. All17 local migration hashes are immutable; hosted remains14 until rollout. Local PostgreSQL checks now total79: foundation19, tournament23, promoter/backlog8, roadmap11, puller18, plus separate historical-import reconciliation. Puller checks cover opt-in publication/private data, photo metadata stripping/raster restrictions, cross-user writes, stale/concurrent/idempotent saves, challenge opt-out/self/pending-pair/rate/response/cancellation rules, affiliation approval/withdrawal races without staff grants, deactivation and real/forged support audit contexts. Unit tests total176, with132 frozen original-Python bracket scenarios unchanged and a generated OpenAPI drift check.


## Final local acceptance

All14 browser flows pass in a single complete run, including signup-to-confirmed-profile preferences, photo save/removal/privacy, registered/sample identity separation, two-account challenge request/acceptance/withdrawal, promoter affiliation approval without a membership grant, and both-arm tournament completion/public results. Build/type/lint/format and generated OpenAPI checks pass. Local SQL lint and security advisor report no issues. Credential scanning covers candidate files and24 browser bundles; all196 original Flask/reference hashes remain unchanged. Both raw-data folders have zero tracked files.

Seven additional legacy-service control checks pass:30 once-seeded default divisions and independent events; deleted defaults do not reappear after rename/read; Women's/custom classes and both-arm edits; name-only assisted eligibility/multi-arm identity; rename/check-in/weigh-in/move/cancel;1–20 tables/manual conflict/unassignment/resume; and bracket cancel/reset retaining entries/draw. A move correctly retires its old registration entry and creates a new one while keeping the same participant identity. These checks supplement the complete scoring/browser flow, not a second competition engine.

The Roadmap seed now includes public profiles, challenge acceptance, promoter affiliations, the automated tournament walkthrough and future supermatch scheduling/scoring. Seeds preserve administrator edits. Actual real-event rehearsal, real backup reconciliation/restore and load tests remain distinct outstanding gates. This is not federation certification.

Complete database runner after the legacy-control addition passed86 checks (19+23+7+8+11+18), plus historical import reconciliation. The extra service-level checks add coverage without changing competition behavior. Hosted rollout remains pending PR/release checks.


## Windows/Linux migration fingerprint reliability

Release preparation caught two new Windows CRLF migration fingerprints differing from their committed LF source, even though SQL content was identical. The runner now canonicalizes CRLF to Git LF before hashing/execution. An operator verified both exact raw hashes and normalized equality to committed SQL, then normalized only those two local ledger entries and recorded an audit event. Applied SQL files and application records were not edited or replayed. The17-file committed-source ledger now agrees cross-platform, and179 unit cases include LF/CRLF equivalence while retaining detection of actual SQL/whitespace changes. Hosted mutations have not yet occurred for this feature.

PR19 first Linux run passed all new profile/challenge/affiliation tests and backend checks, but the expanded tournament test assumed the public results page initially selected Right. Its self-registered competitor had entered Right only, while the page selected Left. The test now explicitly selects Right before following that profile link. No scoring/publication behavior was changed to accommodate the test; final CI results are recorded below when available.


## Hosted migration and release preparation history

PR #19 merged at `bfdaa3d909d80c2516c37068ac346d32be9cadce` after final Linux/Windows/project-guidance checks passed in workflow `40596730891`. Published v0.4.0 points to that immutable commit. All three new migrations were applied atomically to hosted Supabase after guarding the existing 14 committed hashes. All 17 hosted hashes now match committed LF source. Existing 2 Auth users, 2 administrators, 1 membership, 1 tournament and 29 promoter profiles remain unchanged. Both generated puller profiles are private; no public profile, photo, challenge, affiliation, fake identity or scored hosted event was created by migration. New app tables have RLS; the runtime has no direct photo-table read grant. Follow emails remain disabled. Hosted security advisor has no database/RLS/function findings; the previously recorded plan-dependent Auth leaked-password-protection warning remains ([remediation](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection)).

## Verified release and owner handoff

Published [v0.4.0](https://github.com/OR-Apps/arm-wrestling-hub/releases/tag/v0.4.0) passed release workflow `40597453957`, including all Linux/Windows checks and deployment. Render deployment `dep-dbgilm1srm7s73el24hg` reached **live** on 27 October 2026 at 22:52:43 UTC. Public `/api/ready` reports ready/configured, version `0.4.0` and exact commit `bfdaa3d909d80c2516c37068ac346d32be9cadce`. Render service settings were rechecked: root `saas`, expected build/start commands, Auto-Deploy **Off**. A later documentation-only merge does not deploy or move this release tag.

Both real administrators passed read-only online browser verification: sign-in, secure HttpOnly/SameSite cookies, administration, Ozark, tournaments/create screen, users/search, Roadmap, samples, own private profile editor/API, challenge inbox and logout. Anonymous access to each private profile returns 404. Anonymous community/mobile checks pass, including the separate reference-sample tab and unauthenticated challenge inbox denial. No hosted administrator password, role, profile publication or tournament result was changed by these smokes.

Five missing-only Roadmap seeds were inserted without overwriting existing administrator edits. The four delivered items were marked complete/live using the attributed administrator API with reasons; scheduling/scoring stays future. Verified hosted totals are 29 Roadmap items, 17 complete, 0 published puller profiles, 0 challenges and 0 affiliations. Follow emails are disabled with 0 pending deliveries. The empty community directory is expected until users publish their profiles. Local Roadmap delivery markers were also synchronized to the verified release without altering user-edited items.

Final automated evidence: **179 unit cases**, including the original **132 frozen Python graphs**; **86 PostgreSQL checks** (19 foundation, 23 tournaments, 7 extra legacy controls, 8 promoters/backlog, 11 Roadmap, 18 pullers); separate fixed/wave historical-import reconciliation; and **14 browser flows**. Build, types, lint, format, OpenAPI drift, SQL/security advisor, credential scan and source/ignore checks pass. All 196 original Flask/reference hashes and 25 logos remain unchanged. These are synthetic local/CI acceptance results, not a production event or federation certification.

Start testing at [My profile](https://arm-wrestling-hub.onrender.com/profile), then [Pullers](https://arm-wrestling-hub.onrender.com/pullers) and [Challenges](https://arm-wrestling-hub.onrender.com/challenges). The original development machine also runs the rebuilt local app at `http://127.0.0.1:3000`, against its separate local database and credentials. [Online testing guide](19-online-testing.md) covers the owner walkthrough.

Remaining operational gates are real customer-backup reconciliation and event-day/load/restore rehearsals. Invitations/accountless claims, complete API contract coverage and configured provider/email delivery remain tracked follow-up work. Supermatch scheduling/scoring, follow emails and MFA stay deferred. Never restart the follow worker, edit applied migrations, move tags or infer profile ownership from names/sample data.
