# Runnable foundation implementation log

Current application evidence is [checkpoint 23](23-roadmap-and-samples.md): released v0.3.0, 14 applied migrations and disabled follow emails. Earlier candidate/setup sections below are chronological history, not instructions to repeat bootstrap, migrations or deployment. The latest agent-tooling increment is recorded at the end; setup and precedence are in [guide 24](24-agent-reliability-and-skills.md).

## Authorized scope

The user approved implementation, local execution and pushing to GitHub on 26 October 2026. Render is the application host. Production must deploy published version releases rather than every branch push. Two platform administrators are required. Generated source includes explanatory comments; JSON files remain valid JSON and are explained in adjacent documentation.

## Current checkpoint

- Branch: `feat/runnable-foundation`; original source trees stay untouched and ignored.
- Implementing Phase 2A: Next.js/TypeScript, Supabase Auth, PostgreSQL/Drizzle, tenant authorization and admin onboarding.
- Local Node 21 is unsupported for this project. A verified portable Node 24 toolchain will live in ignored `.tools/`.
- Docker Desktop is installed and is being started for the local Supabase stack.
- Admin identities have been requested. Passwords, local keys, database credentials and deploy credentials must never enter tracked files.
- Production tagging starts with a foundation version, not a claim of completed tournament parity.

## Implemented checkpoint

- Next.js 16.4.3/React 19.3.1, strict TypeScript, Tailwind, PostgreSQL driver and Drizzle projections created in `saas/`.
- Portable Node 24.22.1 checksum verified; Docker Linux engine is running.
- Local Supabase Auth, PostgreSQL and mail inbox running; migration applied; separate `app_runtime` login has no ownership/BYPASSRLS.
- Two requested local platform administrators created. Identity/password material is only in ignored `.local/`. Ben uses a reserved `.invalid` address locally until a real email is supplied; hosted bootstrap refuses reserved addresses.
- Local demo organizations created, including Ozark Mountain Arm Wrestling.
- Signup, confirmation, login/logout, recovery, profile, promoter applications, admin approval, organization suspension/restoration and audit UI implemented.
- Social choices are visible first but disabled until providers are actually configured. No MFA.
- Nineteen real PostgreSQL security checks pass. Production compilation passed; remaining type/build/browser checks are underway.
- Render blueprint and published-release deployment helper are written; existing Render service configuration and protected deploy-hook secret still require setup.

## Verified local result

- Lint: passed without warnings; strict TypeScript and production build: passed.
- Unit contracts: 4/4 passed.
- Real PostgreSQL runtime-role checks: 19/19 passed; safe summary in `evidence/foundation-security-results.json`.
- Chromium acceptance: 5/5 passed, including public startup/readiness, admin login/HttpOnly cookies/CSRF, athlete privilege denial, signup confirmation/private profile/promoter approval/password recovery, and 430px mobile layout.
- Passwords are generated randomly; two requested local admins are provisioned. Credentials are deliberately absent from Git and this log.
- Candidate-file credential scan: passed; ignored runtime/key/admin files are excluded.
- Database/Auth readiness is separate from liveness and is required by release verification.
- Local browser screenshots are ignored under `.local/`, not public repository evidence containing private account details.
- GitHub workflow permission was explicitly authorized through device sign-in. GitHub organization plan reports Free; protection/environment capabilities must be tested and any limitation reported rather than presumed enabled.
- Feature branch pushed and PR #1 opened: https://github.com/OR-Apps/arm-wrestling-hub/pull/1 . Linux and Windows checks passed on the initial feature commit; a formatting/check refinement is being validated before merge.
- Owner confirmed existing Render Auto-Deploy is Off. GitHub `production` environment is created and restricted to `v*` tags. Main branch protection was rejected by GitHub HTTP 403 because this private repository is on the Free plan; no plan upgrade or visibility change was made.
- Owner selected **local development first**; no hosted Supabase project exists. Hosted accounts and production deployment therefore remain a separate configuration step.
- Native local production server is running at http://127.0.0.1:3000 ; local inbox at http://127.0.0.1:54324 .
- Both requested local administrator passwords were actually verified against Auth and both active platform grants were checked, without logging the passwords or personal identities.
- All 196 supplied source-file hashes remain unchanged; Markdown links/fences were checked.
- The final follow-up CI run encountered a stalled browser download. CI now reuses maintained Chrome on the pinned Ubuntu 24.04 runner (matching local Chrome testing), with a bounded Chromium-install fallback. The browser acceptance gate remains mandatory.
- Root `AGENTS.md` records continuation rules, credential handling, runtime and release boundaries for future chats.

## Next actions

Push this branch, open a PR and inspect Linux/Windows CI. Keep the local production server running for the owner. Do not merge into the Render-linked branch until Auto-Deploy Off is confirmed. Record the PR/check outcome here. Hosted logins require separate Supabase configuration, a real email for the second admin, and protected Render deployment configuration. Publishing a production release remains a deliberate owner-controlled action after those prerequisites.

## Resume instructions

Read this file, `saas/README.md` and `docs/17-release-and-render.md` before continuing implementation. Inspect Git status before editing. Test with the project-pinned runtime. Update this log with completed work, exact checks, limitations and the next milestone. Never copy ignored credentials into this document.

## Product decisions retained

Dark appearance is default; first promoter is Ozark Mountain Arm Wrestling. Email/password login, private contact-only phone numbers, optional social providers shown first. MFA remains deferred. Full legacy parity, double-elimination brackets, event registration links, QR sharing and print flyers remain required later milestones.

## Promoter terminology revision

The user requested **Promoter / Promoters** for all customer-facing labels in place of Organizer / Organization / Organizations. Updated the working app's navigation, headings, application/admin forms, status messages and supporting copy, plus the design preview. Existing browser selectors use the revised labels. Internal database entities, request properties and routes retain their compatible organization identifiers; no migration is needed for this vocabulary change.

The foundation from PR #1 is merged on `main`, with immutable tag `v0.1.0` and a draft release. The copy revision uses `fix/promoter-terminology` and must follow the PR/check workflow. Do not move the existing tag or publish a deployment automatically for this edit.

Local verification for the vocabulary revision: formatting, lint, production build/type checking and all five existing browser acceptance flows passed. The local application was restarted with the new labels. No new tests or database migrations were added for this copy change.

## Hosted connection candidate v0.1.1

Promoter terminology merged in PR #9. Hosted work is on `feat/hosted-supabase-render`, PR #10. The owner authorized the existing Supabase/Render connection for online testing and completed both CLI sign-ins. Hosted migrations, restricted runtime login/TLS, Auth HTTPS callbacks, Render build/start/runtime settings, the first real administrator and Ozark Mountain Arm Wrestling are configured. Full current state and remaining deployment-hook/live checks are in [checkpoint 18](18-hosted-connection-checkpoint.md); credentials remain ignored locally or in provider secret settings.

Added public Supabase CA trust with explicit certificate/hostname verification and driver-parsing regression tests. Current local checks: 8 unit contracts, 19 real PostgreSQL security cases, lint, formatting, production build/type checking and 5 browser flows passed. An initially stale generated build cache caused compiler subprocess failure; a clean generated cache resolved it. Local services and fixture users remain separate from hosted data. The second hosted administrator awaits Ben's real email; social providers, external email sender validation and tournament operations remain follow-up work.

## Verified online release v0.1.1

On 27 October 2026, the owner saved `RENDER_DEPLOY_HOOK` as a repository secret. Published immutable `v0.1.1` at `6290cb69872db152c40c551317840eeabc400d2a`; release workflow 40514556043 passed Linux, Windows and exact-commit deployment verification. Render deployment `dep-dbgamc0m7kps73btb6s0` is live. The public readiness endpoint confirms the expected version/commit and healthy Auth/restricted database access. Public-browser verification passed administrator login, Secure/HttpOnly/SameSite cookies, promoter visibility and logout. Auto-Deploy remains Off, and credentials remain outside Git. See [checkpoint 18](18-hosted-connection-checkpoint.md) and [the online walkthrough](19-online-testing.md). Documentation updates do not move or redeploy the released tag.

## Second administrator completed

On 27 October 2026 the owner supplied Ben's real email. Provisioned his hosted account and active full platform administrator grant with an audit record; the hosted database now has two active confirmed platform administrators. Generated password and bootstrap journal are ignored and private. Verified Ben's real public-site sign-in, administration, promoter visibility, secure cookies and logout. After separate owner approval, replaced Ben's local reserved email while preserving his user ID, password, administrator grant and memberships; existing-password sign-in passed. Updated private identity/credential records. No application code, migration, deployment or outgoing email was required.

## Tournament and access candidate 0.2.0

Implemented tournament creation/lifecycle, structured divisions and both arms, atomic self/assisted registration, capacity/waitlists/cancellation, official registration links/QR/flyers, fixed double elimination and corrections/finals/placements, table queues/live views, historical SQLite import, user access management and action-enabled support. The owner explicitly selected support actions with required reason, expiry, banner and real-administrator audit attribution. Nine additive local migrations retain restricted-runtime/RLS boundaries. All generated source includes explanatory comments; JSON behavior is documented in adjacent Markdown.

Local verification: 148 unit cases (132 original-Python graph scenarios), 19 foundation plus 22 tournament/security PostgreSQL cases, synthetic wave/fixed import reconciliation and 7 browser flows pass. Browser expiry, user deactivation/fresh-sign-in and stale support tabs are verified. Build/type/lint/format and credential scans pass; all 196 original source hashes remain unchanged. No real customer database or event-day/restore drill has been completed. Exact state, feature scope, limitations and next actions are maintained in [checkpoint 20](20-tournament-implementation.md) and [API/import guide 21](21-tournament-api-and-import.md). Candidate remains separate from live v0.1.1 until a deliberate tagged release.

## Verified tournament release v0.2.0

PR #13 merged after final Linux/Windows CI passed. Published v0.2.0 at `527f91f51f64faa5006846cdbbd12c4b5bc287b3`; release workflow40539457580 passed all checks/deployment. Nine additive tournament migrations were applied atomically to hosted Supabase with ledger/hash guards, then verified: both administrators active, all app tables have RLS, no browser-role app/private table grants, non-super/non-BYPASS runtime and no database/RLS/function advisor findings. Prior plan-dependent Auth warning remains unchanged.

Render deployment `dep-dbgcupom7kps73c2qqjg` is live; public readiness verifies exact version/commit and healthy services. Both real administrators passed online browser sign-in, private secure cookies, promoter/administration, tournament list/create screen, user directory/search, discovery and logout without recording secrets or modifying account roles/event data. Auto-Deploy remains Off. [Checkpoint20](20-tournament-implementation.md) records durable evidence; [guide19](19-online-testing.md) covers owner online testing. Real customer-data reconciliation and event-day/restore/load rehearsal remain required before live-event cutover.

## Promoter directory and local follow notifications candidate0.3.0

Owner supplied28 promoter records and25 logos from AERS and requested a richer Promoters page with Facebook/Instagram/YouTube links and follow emails for new tournaments/events/info. Owner explicitly chose **build and test local email first**. Implemented public directory/profile/editor screens, private saved follows, publication outbox, local inbox delivery worker, opt-out confirmation and audits. Raw external ownership flags create no accounts/grants. Two additive migrations run locally only; hosted v0.2.0 and release tags remain unchanged.

Local build/type/lint/format,151unit cases,55real PostgreSQL cases across foundation/tournament/promoter suites, historical imports and9browser flows pass; local Supabase security advisor reports no issues. Added mail tests use actual local capture and prove rollback/dedup/concurrency/retries/privacy/unsubscribe, with no external emails. Dark/light/mobile screenshots remain private under `.local`. [Checkpoint22](22-promoter-directory.md) records implementation/API/commands and the required hosted sender/worker configuration gate. Preserve the original CSV/logo/source trees.

## Roadmap, sample catalogs and email-backlog direction

Owner moved follow emails to Backlog and requested a Roadmap inspired by screenshots in `other_data/`. Owner supplied event/puller files and explicitly authorized clearly labeled local/Render samples, while both raw folders remain excluded from Git. Implemented a public milestone board, protected administrator tracking, separate read-only sample catalogs and an operator importer.293 source event rows normalize to292 distinct events;113 puller identities remain separate from Auth/registrations/results. No source relationships are invented.

New additive local migration provides default-off follow-email gates at UI/API/SQL/worker boundaries, cancels pending sends and preserves existing opt-ins/history. The hidden worker is stopped; old positive mail tests are archived outside default CI. Non-email promoter profiles and announcements remain active. Latest state, tests, deployment and source exclusions belong in [checkpoint23](23-roadmap-and-samples.md); it supersedes the earlier hosted-email release gate.


## Verified roadmap and sample release v0.3.0

PR16 passed Linux/Windows CI and merged at `fb7db24d4e9120db0f04dac106ed93ceb78e76aa`. Three additive hosted migrations applied atomically with the existing11-hash ledger guard; all14 now match. Published v0.3.0 passed release workflow40573728277 and is live as Render deployment `dep-dbgg6eo473hc73duo4h0`, with exact-commit readiness. Operator import published292/113/28 clearly labeled event/puller/promoter samples without creating Auth users, memberships or operational events/results. Follow emails remain disabled with0 pending deliveries.

Local155 unit,60 PostgreSQL cases, historical imports,11 browser flows, build/type/lint/format, dark/light/mobile review, credential/source/ignore checks pass. Anonymous hosted community checks and both real-admin sign-ins/access/logout pass. Both raw folders remain ignored/untracked;196 original source hashes and25 logos are unchanged. Checkpoint23 records counts, source hashes, permission checks, live links, current plan-dependent Auth advisor warning and remaining real-event acceptance gates.

## Agent reliability P0 and project skills

Authorized 27 October 2026, branch `codex/agent-reliability-skills`. Updated the owner-added engineering guidance without dropping its requirements; converted AGENTS.md's single Windows-1252 punctuation byte to strict UTF-8 and clarified current v0.3.0/14-migration/email-backlog state versus historical candidate notes. Root guidance now points at the installed Next.js 16.4.3 package documentation and records project-specific adaptations for TypeScript Playwright, readiness assertions, React context, permission-sensitive caching and the restricted SQL actor model. Release guide, docs index and application README link the current continuation/setup path.

Created `armwrestling-tenant-security`, `armwrestling-tournament-operations` and `armwrestling-tournament-ux`. Independent read-only evaluation exercised shared-device caching/support, uncertain score delivery with subsequent corrections, and mobile registration/public-live simplification. Incorporated its two concrete improvements: preserve permission-aware conditional responses, and distinguish a historical idempotency receipt from current tournament state. The skills confer no hosted-operation/deployment authority.

Versioned the seven originally installed skill packages plus the three custom entrypoints under `tooling/agent-skills/catalog/`. Original root `skills-lock.json` is preserved unchanged as provenance; the new manifest pins all 139 text resources by LF-normalized SHA-256. The offline Node installer checks the complete inventory before copying, preserves unrelated skills and edited files by default, rejects links/unsafe targets and never deletes files or executes bundled scripts. `.agents/` and all existing sensitive/source exclusions remain ignored. Vendor whitespace is preserved through narrowly scoped attributes; project-authored files retain normal whitespace checks. CI adds Linux/Windows agent-tooling validation without deployment credentials or app dependency installation. Full workflow jobs remain applicable to the PR.

Local verification: 13/13 isolated installer checks pass, including fresh/no-external-command installation, idempotency, CRLF equivalence, edited/extra-file refusal, missing/tampered resources, explicit replacement, reviewed lock updates, alternate working directories, destination rejection, Windows junction rejection and invalid UTF-8/frontmatter. The skill-creator validator passed all 10 entrypoints. Its missing PyYAML dependency was installed only into ignored `.local/agent-reliability-validation/python-deps`; it is not an application dependency. A restricted first test run could not create a junction; rerunning with that local filesystem permission passed the complete suite with no skips.

Installed the three new local entrypoints (only 3 files written); catalog and installed verification pass for 10 skills / 139 files. Tooling/CI formatting and Node syntax checks pass. Credential scanning passes 402 candidate files and 21 pre-existing generated browser bundles without logging matches. All 177 tracked `saas/` files were hash-compared to the pre-edit baseline: only README.md changed, leaving the other 176 unchanged. Application unit/integration/build/browser suites were not rerun locally for this documentation/tooling-only increment; prior application evidence remains checkpoint 23's historical result. No database operation, email worker, dependency version, release tag or production deployment changed.

See [guide 24](24-agent-reliability-and-skills.md) for installation, update review and verification. PR/hosted CI status is recorded in the completion response; local results do not imply remote checks have passed. Next milestone remains operational acceptance (real backup reconciliation and event-day/load/restore rehearsal), followed by implemented API contract coverage and measured incremental UI work. Follow emails and MFA remain deferred.


## Puller profiles, supermatch requests and full synthetic event acceptance

Owner requested improved clickable puller profiles, social/location/nickname/photo fields, user/promoter association, reviewed promoter creation and a complete Flask-compatible tournament test. Owner explicitly chose **challenges and acceptance only** for supermatches. Candidate0.4.0 adds private-by-default public identities, safe media, scoped participant resolution, two-party requests and non-staff affiliation approval. Three generated additive migrations are local-only, bringing the ledger to17. Follow emails/MFA stay deferred; samples/raw source exclusions remain intact.

Local176 unit cases and79 real PostgreSQL checks pass, with independent historical-import reconciliation and the original132 Flask graph cases unchanged. Browser acceptance exposed and fixed the existing public bracket draw-shape failure, a profile/photo revision race and sidebar sign-out reachability. Full both-arm tournament completion and public results/profile navigation now pass. Checkpoint25 records exact current validation and release state; do not infer hosted migration/deployment from this candidate entry.

## Verified puller profile release v0.4.0

PR #19 passed final workflow `40596730891` and merged at `bfdaa3d909d80c2516c37068ac346d32be9cadce`. All 17 immutable migration fingerprints match locally, committed LF source and hosted Supabase. The migration runner now canonicalizes CRLF before hashing; only two newly created local ledger fingerprints were normalized after exact-source verification and audit, without replaying SQL or changing application data.

Published v0.4.0 passed release workflow `40597453957`; Render deployment `dep-dbgilm1srm7s73el24hg` is live with exact-version/commit readiness. Auto-Deploy remains Off. Both real administrator sign-ins and anonymous community/mobile checks pass. Hosted account counts, administrator grants, promoter membership and operational tournament data are preserved. Both new puller profiles remain private; no hosted synthetic user, challenge, affiliation or scored tournament was introduced. Roadmap now includes the four completed features and future scheduling/scoring, with attributed updates. Follow emails remain disabled with no pending deliveries.

Final acceptance passes 179 unit cases (including 132 frozen Flask graph cases), 86 real PostgreSQL checks, separate historical fixed/wave import reconciliation and 14 browser flows. Full event acceptance covers both arms, winners/losers rounds, a reset final, finalized placements, lifecycle completion and anonymous result/profile navigation. Build/types/lint/format/OpenAPI/security/credential/source checks pass. Original sources and raw-data exclusions are intact. [Checkpoint 25](25-puller-profiles-and-tournament-acceptance.md) is the authoritative release/handoff record; [guide 19](19-online-testing.md) explains testing. Real backup/event-day/load/restore gates remain outstanding; no federation certification is claimed.

## Optional signup phone and deferred email verification

Owner requested a phone-country dropdown defaulting to United States, optional cell contact and account creation without email validation for now. Candidate v0.4.1 adds native phone controls backed by pinned `libphonenumber-js` 1.13.15 minimum metadata, national/E.164 normalization, optional-contact contracts and immediate signup redirects only from a verified active provider session. Duplicate signup cannot collect/overwrite another account's contact. Public profile country is also a labeled dropdown; existing contacts stay private. Added future Roadmap verification work with an explicit plan for previously auto-confirmed accounts.

Local Auth now auto-confirms signup, while identity/session/activation/RBAC checks, password recovery and email-change protections remain. All 17 migrations are untouched. The narrowly declared hosted Auth overlay was previewed: only signup confirmation changes; remote URL/redirect/MFA/pooler/storage settings stay undeclared. Local backup-preserving services restart, production build, 183 unit cases, 86 PostgreSQL checks, historical imports and 15 browser flows pass; mobile screenshot review passed. [Checkpoint 26](26-signup-phone-and-email-deferral.md) records actual release state. Follow emails/MFA/supermatch scheduling stay deferred and no worker was started.

Verified v0.4.1: PR #21 passed workflow `40606095141`, merged at `1acc51fed3057822c2176bc65bb7962712ae774c`, and published release workflow `40606619469` succeeded. Render deployment `dep-dbgjqtqfngtc73frog30` is live with matching version/SHA readiness; Auto-Deploy remains Off. The declaration-only hosted confirmation change converged, preserving all nine remote-only setting values. Read-only online signup checks passed at desktop/430/320px with auto-confirmation enabled and no fake hosted account creation. Future email verification was seeded with an operator audit and no existing Roadmap edit overwritten. An existing pending signup's confirmation change and identifying lookup were rejected by automatic approval review; neither executed, and a separate approval question remains pending. Do not bypass that boundary.

## Verified signup readiness patch v0.4.2

Final-handoff CI first timed out on signup navigation; a response-aware check then proved no POST was being emitted. Local diagnostics found four differing server/browser country labels and controls enabled before handlers attached. Committed generated country metadata now renders identically on both sides; shared forms disable their fieldset until ready and explicitly declare POST. A forced browser-locale mismatch and no-script flow are covered. Repeat local challenge history now uses unique synthetic messages; production challenge behavior is unchanged.

PR #22 passed workflow `40609850917` and merged at `3425eda83df87b16ff7d48d1647fde4d4cd42185`. Published v0.4.2 passed release workflow `40610457466`; Render deployment `dep-dbgkc4utlv9c7389fm20` is live with exact readiness. Final evidence: 183 unit cases, 86 PostgreSQL checks, historical imports, 16 browser flows, Windows build/checks, types/lint/format and credential/source checks. Hosted signup passes 1440/430/320px locale/readiness/optional-phone/auto-confirm checks, and both administrator smokes pass. No new migration, hosted setting or account mutation was required. Follow emails remain off; the older pending signup approval remains unanswered. Checkpoint 26 is authoritative for continuation.

## Tournament registration workflow candidate v0.5.0

Owner requested a connected create/open/share/register workflow and explicitly approved searching all active eligible account names. Implemented atomic publish/open with class/deadline guards, an event-scoped private-contact-free account picker, stable account-linked entry across arms, My registrations and private own-entry summaries. Registration desk connects settings/classes/sharing/entrants while preserving walk-ins, eligibility/waivers, waitlists, bracket locks, scoring and results. No same-name walk-in claim or staff grant occurs.

Local validation: 188 unit cases including 132 frozen Flask scenarios, 104 real PostgreSQL checks plus historical imports, 18 browser flows, production build/types/lint/format, local SQL lint and credential scanning pass. One generated additive migration is locally applied (18 total); hosted remains 17 / v0.4.2 until release verification. The new implemented OpenAPI slice has a schema drift check. Roadmap adds a missing-only in-progress/local item; follow emails/MFA remain deferred and the pending signup account is unchanged. Guide 27 records the owner walkthrough and next release checkpoint.

## Tournament-list privacy patch candidate v0.5.1

Published v0.5.0 passed workflow 40619463598 and deployed exact commit fe62e5955c036e0ee6dca8724a23003f6f74f5d0 as dep-dbglluugekts7389h350. All 18 migration hashes match hosted/local; no role or browser grant was widened. Final handoff review found a pre-existing all-column tournament-list projection exposing its creator account UUID to entrants. This is an internal identifier, not a credential. A new real-database check reproduced the field, then passed after enumerating only display fields. Dedicated registration checks increase to 19; 188 units, types/lint/format pass. No further SQL or account changes are needed. Patch PR/tag/online verification is pending; guide 27 remains authoritative. The original release tag stays immutable.

## Verified registration workflow release v0.5.1

PR 24 passed workflow 40618900259 and shipped v0.5.0 after the guarded additive migration; all 18 migration fingerprints now match locally and hosted. PR 25 passed workflow 40620447609 and merged at 9b6f67913d731919aa085e1d5d5f69a8c12bb699, restricting tournament lists to declared display fields. Published v0.5.1 passed release workflow 40621026169; deployment dep-dbglt0142hec73df9h5g became live at 02:32:59 UTC on 28 October 2026 with exact version/commit readiness. All earlier tags remain immutable and Auto-Deploy remains Off.

Final release acceptance: 188 units (including 132 frozen Flask graph cases), 105 PostgreSQL checks plus historical imports, 18 browser flows and Linux/Windows production checks. The patched local production build, 19 dedicated database checks and both affected browser flows also pass. Both real administrators passed online verification; registration desk, eligible own-name privacy, creator-field omission, anonymous denial and 430/320px fit pass. Signup passes 1440/430/320px optional phone, no-script/locale/readiness and Auth auto-confirm checks without creating accounts.

Roadmap has 31 seed items and registration-workflow is complete/live through an attributed administrator API update, mirrored only into the untouched local seed. Hosted accounts/roles and the single tournament are preserved, with no hosted participants/entries/brackets. No pending-signup identifying lookup or confirmation change occurred. Follow emails/MFA stay deferred. Guide 27 and machine-readable registration-release-results.json preserve the walkthrough, release proof, existing advisor follow-ups and real-data/event-day/load/restore gates.

## Full hosted tournament rehearsal on Render

Owner explicitly requested a complete hosted test after v0.5.1 release acceptance. On 27 October 2026 at 10:26 PM America/Chicago, the retained unlisted DEMO event e0e40343-a5b7-44c8-bf1e-2a38fc713f67 completed at revision 45. Browser creation, class setup/opening, two existing-account selections under DEMO aliases, three walk-ins, both arms/ten entries, both account registration lists, QR/print, simulated check-in, table operation, all 17 UI scores, finalization and lifecycle completion passed. Right played nine matches including its reset final; Left played eight with no reset required. Independently checked all five placements/loss counts per arm.

Anonymous results match the committed staff snapshot and exclude private fields. Further scoring was denied 409 without a revision change; exports, independent QR decoding and 430/320px results layout pass. Eighteen table snapshots had no cross-arm competitor or table conflict. The prior tournament revision was unchanged. Tournament writes were limited to the explicitly authorized DEMO and its normal audit/receipt/history records; sign-ins used existing accounts. No new Auth account, password/profile/role/schema/config/deployment change or pending-signup identifying lookup occurred. Follow emails stay deferred. A browser-runner creation-response redirect artifact was reconciled read-only without duplicate creation; no application bug/fix or new release was needed.

Guide 28 and hosted-tournament-rehearsal-results.json record retained result links, test aliases, match decisions, timestamps and evidence limits. Harness/checkpoints/private exports/screenshots remain ignored under .local. No default integration suite was pointed at hosted services or stripped of loopback guards. Physical event-day, real backup/import reconciliation, restore/load/concurrency rehearsal and federation-specific outcome policies remain separate acceptance gates.

## Tournament setup and event-day filters candidate v0.6.0

Owner clarified upper-limit class names (176 denotes 166-176, next177-187) and promoter-configured Youth ages. Implemented staged creation, both-arm preset groups/custom eligibility, visible Arm/Division/Weight navigation, flat consent-scoped entrant review, editable prior-day/day-of schedule and separate rules, gold/silver/bronze placements and pre-start version-preserving reshuffles. Starting or scoring any match permanently blocks reshuffling even after undo. Old classes/results/frozen graphs stay compatible.

Generated additive migration19 is locally applied and immutable; hosted remains18 on v0.5.1. Restricted runtime and public/owned/staff projections retain tenant/privacy boundaries. New implemented OpenAPI slice derives from schemas. CSV separates Division/Arm/Weight class/Class without measured weights or contacts. All 199 unit cases, 119 real database checks plus historical imports, 19 browser flows, production build/types/lint/format and SQL lint pass. Desktop/light/430/320px layouts were reviewed. Credential scanning passes469 candidate files and25 browser bundles. Optional promoter reason and stale support-tab behavior remain covered. Guide29 records the walkthrough and pending tagged rollout; retained hosted DEMO, credentials/roles and pending signup are untouched. Follow emails remain deferred.

## Verified tournament setup release v0.6.0

PR28 passed workflow40644668965 and merged at1ece808d9fe558d00be14a88c32d120c27ad2c2b. Supabase migration MCP twice returned invalid_request_state without changing the ledger. A saved CLI operator session applied only the isolated dry-run-verified rollout20261028164106 with skip-vault, an exact18-hash baseline guard, transaction and audit. All19 application fingerprints match; no browser grants/RLS weakening, Auth setting, credentials or role changes occurred. Independent digests preserve both events,32 divisions,5 people,10 entries,2 brackets,45 competition events and0 table assignments. The DEMO remains completed revision 45, the prior draft revision2.

Published v0.6.0 passed release workflow40728647317 and became live asdep-dbh2e3ui0phs73ckfbd0 at16:48:40 UTC on28 October2026 with exact version/SHA/readiness and Auto-Deploy Off. Both real administrators, all three unsaved wizard stages, public entrant filters/reload, both-arm medals/results, registration privacy/anonymous denial and signup1440/430/320 checks pass. Initial parallel admin-navigation smokes stopped; the unchanged app passed safe-stage sequential reruns. No hosted event/registration/score or account was created to pass release checks. The public competition SHA256 and all seven database digests remain unchanged after acceptance.

Four missing-only Roadmap items bring the total to35; attributed administrator updates marked them complete/live after acceptance, with only untouched local seeds mirrored. Follow emails stay Backlog. Guide29 and event-setup-release-results.json contain exact identifiers, owner walkthrough, export compatibility, advisor follow-ups and unchanged real-event/restore/load gates. Application acceptance remains199 units including 132 frozen Flask scenarios,119 database checks plus imports and19 browser flows. Final bookkeeping uses a separate checked PR without moving the release tag.

## Public puller profiles candidate v0.6.1

Owner directed that all user/puller profiles be public, with account email and cell number hidden, and removed the choice from signup and profiles. Implemented automatic public eligibility for active, confirmed, unbanned accounts including previously private profiles, an explicit signup/profile disclosure, and public directory/photo/linked-profile behavior without rewriting existing stored preferences. A profile may still decline challenges; event-level visibility and entrant display consent remain separate. New locally applied immutable migration 20261028171746_public_puller_profiles.sql retains restricted runtime grants/fixed search paths, excludes unconfirmed/inactive/banned accounts, ignores old private signup metadata and preserves legacy API request compatibility. Formerly private profile content and stored photo become publicly visible for eligible users as requested; account contacts and private eligibility remain outside public projections. Pending hosted signup was not identified or changed.

Local acceptance: 200 unit cases including 132 frozen Flask graphs; 120 real database checks plus historical imports; 19 browser flows including anonymous new-profile HTML/JSON contact checks; build/types/lint/format and SQL lint. A standalone repeat of the profile suite encountered its expected synthetic daily challenge rate limit; the complete runner passed with fresh isolated fixtures. Follow emails/MFA/signup verification and supermatch scheduling/scoring remain deferred. Guide 30 records candidate and release state; hosted deployment remains pending PR checks, additive migration, tagged release and online verification.

## Verified public puller profile releases v0.6.1 and v0.6.2

PR 30 passed workflow 40735650318 and merged at cad1fb78f93a6a0cbf8391ade6a301f47b3c68db. The isolated Supabase CLI rollout 20261028172732_public_profiles_v061 applied only the reviewed SQL after a dry run, exact 19-hash guard, transaction and operator audit. All 20 migration hashes match; restricted function privileges/search paths and zero browser table grants remain. Three existing profile rows retain identical digests; both eligible confirmed active profiles are now public. An aggregate privacy check found no account email or phone in their profile content. The separate pending signup was neither identified nor changed; the retained DEMO remains at revision 45.

Published v0.6.1 passed release workflow 40736816951 and deployed as dep-dbh36autlv9c73dt1ah0. Both existing administrators and anonymous public-profile/privacy checks passed. PR 31 passed workflow 40737543342 and removed three remaining publication prompts, then published v0.6.2 at 145ba6cccd06dd1eaacc9ca8fa6f62db088f41d0. Release workflow 40738502092 passed and Render deployment dep-dbh3atrl550s73er8am0 went live at 17:50:08 UTC on 28 October 2026 with exact readiness; Auto-Deploy stays Off. Both administrators, public profile/directory contact privacy and signup 1440/430/320 controls passed again. One private helper initially expected the old signup sentence; its test-only expectation was corrected, and the unchanged site passed. No hosted account, profile, contact, password, role or tournament mutation was used for acceptance.

The attributed Roadmap description was updated only when it matched the old text; an untouched matching local seed was mirrored. Guide 30 and public-puller-profiles-release-results.json preserve policy, compatibility, validations and exact release evidence. Local and GitHub acceptance passes 200 unit cases, 120 PostgreSQL checks plus historical imports and 19 browser flows. Email verification, MFA, follow emails and supermatch scheduling/scoring remain deferred. A separate documentation PR records the verification without moving published tags.

## Tournament publication and recoverable Trash candidate v0.7.0

Signed-in application inspection found both Backyard Brawl records still draft/unpublished, explaining the empty public list. Added atomic Create & open registration alongside Save draft, explicit lifecycle/publication/entry indicators, lifecycle buttons, default public browsing with separate personal/staff lists and an open-registration filter. Promoter owner/admin and platform administrator cleanup moves events to scoped recoverable Trash. Exact-name confirmation, reason, revision and idempotency are required; entrants/brackets/results/audit remain, active table calls are released and restored open/running events return closed. Directors/scorekeepers/athletes/foreign promoters are denied.

The new migration and its additive defined-capability correction are locally applied and immutable (22 total). A local regression caught an omitted existing capability whitelist; the correction passes without weakening the test. Both migrations will be a single guarded hosted transaction, so the intermediate definition is never exposed online. Raw hosted application-table SQL was automatically rejected and did not execute; diagnosis used the normal signed-in app APIs. No existing hosted tournament, pending signup, credential or account was changed.

Local acceptance passes 206 unit cases including 132 frozen Flask graphs; 134 real database checks plus historical imports; SQL lint; production build, types, lint and format. The new browser journey passes create/open, second-account discovery and both-arm registration, status buttons, deletion denial/confirmation, hidden entries and closed restoration with retained entries at 1440/430/320px. Final complete browser/PR/release evidence remains pending. Retained fixture dates were moved into the existing bounded discovery page; no owner data was deleted to make tests pass. Docker startup was recovered by preserving its inaccessible runtime-socket folder; container/database storage was unchanged. Guide31 records the operator/owner walkthrough and current limits. Follow emails/MFA/signup verification remain deferred.


## Verified tournament publication/Trash release v0.7.0

PR 33 passed workflow 40780046230 and merged at 044210f9143ccbde389082dd9331ff0222dec5ba. Promoter management links explicitly retain the staff list so drafts remain discoverable after the general page defaults to public browsing. The final focused navigation/publication checks passed after regenerating fresh isolated fixtures; repeated local logins had reached the existing rate limit, which was not disabled. Full local and release acceptance passes 206 units including 132 frozen Flask graphs, 134 real PostgreSQL checks plus historical imports and 20 browser flows.

The isolated operator rollout20261028221817 passed a dry run and applied both reviewed immutable additions together with an exact 20-hash baseline guard, transaction and audit. All 22 application hashes match locally/hosted; new helpers retain fixed search paths, restricted runtime execution and both defined-capability/deleted-event guards. No existing event, account, membership or credential was rewritten. Publication diagnosis/preservation used signed-in app APIs after the rejected raw-table query; no bypass occurred.

Published v0.7.0 passed release workflow 40780731741 and became live as dep-dbh7i4cipgvc73d3skhg at 22:38:40 UTC on 28 October 2026, with exact version/SHA/readiness and Auto-Deploy Off. Both administrators passed current draft/open/delete/status controls, default public browse, scoped Trash, unsaved three-stage creation and 1440/430/320px layouts. Anonymous drafts remain hidden; all prior event counts/statuses/classes/revisions/bracket hashes are preserved, including the retained completed DEMO revision 45. Full create/register/delete/restore mutations were local; no owner event was published or deleted online. Guide 31 and tournament-publication-trash-release-results.json record walkthrough, validation and the bounded discovery/real-event limits. Follow emails/MFA/signup verification remain deferred; pending signup stays untouched. Final bookkeeping uses a separate PR without moving the published tag.

## TerraShade-inspired theme candidate v0.8.0

Reviewed the owner's public Antaeus/Quad references visually and through computed styles. Applied navy surfaces, cyan/violet primary gradients, quieter current navigation/tabs, rounded filters, stronger input borders and dark/light semantic tokens in the existing shared stylesheet. Existing competition state, medal colors, private contact handling, saved appearance and all server authority stay separate from decorative color. A small pathname-only Client Component highlights server-selected links and keeps the current phone destination visible inside a horizontally scrolling bar; it never receives identity or grants authority.

Vendored the unmodified official Inter 4.1 variable WOFF2 plus its full SIL OFL 1.1, pinned source commit and SHA-256 provenance. Next local-font handling preloads/swaps the first-party font without a Google Fonts build/visitor dependency. No framework or npm dependency was added. API/Auth/SQL/permissions were not changed; the migration ledger stays 22. Raw reference screenshots, local synthetic browser images and private operator data remain ignored.

Acceptance passes 206 units including 132 frozen Flask graphs, 134 real PostgreSQL checks plus historical imports, all 21 browser flows, production build/types/lint/format and credential scanning. The new browser flow covers first-party font delivery, appearance persistence, active links, direct phone navigation, reduced motion and 430/320px overflow. Sampled dark/light text and gradient-stop contrast exceeds4.5:1; desktop/phone public, signup, directory, staff, bracket and unsaved setup screenshots were reviewed. Guide 32 records the palette, font license/provenance, measured checks and release state. Production remains v0.7.0 until the checked tagged release; no hosted event, account or signup was mutated for theme work. Follow emails/MFA/signup confirmation remain deferred.


## Verified TerraShade-inspired theme release v0.8.0

PR 36 passed workflow 40809728472 and merged at 6837be9788d197c09ce6cd9b9b995bd78c8aa1c5, preserving the separately merged PR 35 architecture documentation. Published immutable v0.8.0 passed release workflow 40810400863 and became live asdep-dbhbjr08v5cc73819gg0 at 03:15:10 UTC on 29 October 2026. Local and hosted readiness report the exact version/SHA; Render Auto-Deploy remains Off. No migration, backend/Auth/API, credential, role or notification setting changed; 22 existing migrations remain.

Acceptance passes 206 units including 132 frozen Flask graphs, 134 real database checks plus historical imports, 21 browser flows, production build/types/lint/format and credential scans. First-party font delivery, sampled dark/light contrast, saved appearance, current/direct phone navigation and 1440/430/320px layouts pass. Both administrators, public pages, signup controls and sequential read-only session/admin/privacy smokes pass online. One overlapping same-account smoke failed its authority assertion; the theme check and both unchanged sequential smokes passed without any account/Auth/role change. Future online administrator browser checks should be sequential.

The fresh app/RLS-authorized baseline preserves existing hosted event statuses/revisions/classes/entries/bracket hashes; no earlier frozen draft snapshot was restored. No hosted event, registration, score, profile, private contact or pending signup was changed for this visual task. Guide 32 and terrashade-theme-release-results.json record the palette, pinned Inter font and full license, contrast evidence, actual deployment and scope limits. Follow emails/MFA/signup confirmation remain deferred. Final checkpoint documentation uses a separate checked PR and leaves all release tags immutable.


## Button edges, Pullers and sample retirement candidate v0.8.1

Proved the transparent-border gradient repetition with actual edge pixels and fixed every shared gradient to use a non-repeating border-box origin. Browser assertions compare neighboring edge pixels at rest/hover in both themes. Tournament-facing tabs and review copy now say Pullers while compatible internal identifiers/URLs remain. The old catalog link/query/card paths are removed, /events redirects to real discovery and retired detail links return 404. Puller sample reads/imports remain; old --events imports are rejected. New immutable migration 23 deletes only independent sample-event rows with a dependency guard, audit count, false read policy for old-app rollout compatibility and a fixed-search-path write-rejection trigger. The isolated hosted dry run proposes only its exact 22-hash guarded wrapper; public baseline is 292 events/113 pullers. Original ignored sources are unchanged.

Owner explicitly chose recoverable Trash for the separate retained DEMO. The normal confirmed/idempotent administrator command preserved completed status, 10 entries and two brackets while advancing revision 45 to 46. Active-list/snapshot hiding and unchanged other-event status/revision/division/entry/bracket hashes pass; no permanent operational deletion occurred. Guide 28 historical rehearsal evidence is preserved. Local production build/types/lint/format/SQL lint, 206 unit cases including 132 frozen Flask graphs, 134 database checks plus historical imports and all 21 browser flows pass. Hosted catalog cleanup, checked PR/tag release and post-deploy checks remain pending. Follow emails/MFA/signup confirmation and the blocked pending signup are untouched.


## Verified button/Pullers/sample-retirement release v0.8.1

PR 38 passed workflow 40817948438 and merged at c1aad5d9591c490a1fb8c22705e7713c6be951d4. Isolated dry run proposed only wrapper 20261029042552; its exact 22-hash guard, dependency check, audit and atomic transaction applied migration 23 and removed exactly 292 independent sample-event rows. All 23 fingerprints and retirement metadata match. The old app safely read an empty catalog until release. Published immutable v0.8.1 passed workflow 40818650172 and became live as dep-dbhcspon74is73d1ifj0 at 2026-10-29T04:42:41.755883Z, with exact local/hosted readiness and Auto-Deploy Off.

Acceptance passes 206 unit cases including 132 frozen Flask graphs, 134 database checks plus imports, SQL lint, all 21 browser flows and Linux/Windows release checks. Both existing online administrators and sequential privacy smokes pass. Actual button edge pixels are continuous at rest/hover in dark/light modes; public/mobile pages and Pullers review pass. Old sample routes redirect/404, 113 puller samples remain, promoter references/raw sources are preserved, and stale event imports are blocked. The explicitly authorized DEMO remains completed in recoverable Trash at revision 46 with 10 entries/two brackets. The other real event's fresh status/revision/division/entry/bracket hashes remain unchanged. Exact-match Roadmap wording is updated through its attributed administrator API, preserving other fields. Guide 33 and credential-free JSON record the verified checkpoint; follow emails/MFA/signup confirmation and the pending signup remain untouched. Final documentation uses a separate checked PR without retagging.

## Shared contributor and Grok Bot handoff

Added guide 34 with the repository/environment access a contributor needs, a current-checkout reading order, independent clone/worktree and branch coordination, task ownership, local validation and an evidence-based handoff format. The initial Grok Bot assignment is discovery only; later implementation and external actions depend on the owner's actual task authorization. No bot was installed, connected or messaged. Root AGENTS.md and the application README link the guide. Stale current-state pointers now lead to checkpoint 33 and 23 migrations; historical release evidence is preserved.

Validation: clean current main was confirmed against origin before branching; twelve documentation path references resolve; existing offline skill installation/verification passes for ten packages and 139 files with zero installed writes. Twelve installer cases passed in the restricted run; its junction case hit Windows EPERM, then passed unchanged in a focused run with the needed filesystem permission. Credential scanning and diff whitespace checks pass. No application tests were manually rerun for this documentation-only change; ordinary PR checks remain applicable. No app, dependency, schema, hosted record, credential, worker, release tag or deployment changed. Production remains the recorded v0.8.1. The next step is an assigned collaborator onboarding report, then a bounded implementation issue with explicit acceptance criteria.

## Numeric birth-date entry candidate — profile scope pending

On codex/numeric-birth-date-fields, replaced the tournament birth-date picker with an eight-digit MMDDYYYY text control. Added shared calendar conversion, numeric keyboard/length/pattern constraints, linked example text, normalized formatted paste and real-date validation. Existing ISO API values, optionality, private participant storage, server age rules and guardian/access behavior remain unchanged. Current signup and profile forms have no birth-date field; an asynchronous scope question asks whether the owner wants an optional private account/profile date added or only the existing control replaced. No profile schema/API/signup change was inferred, and no version bump, hosted mutation or release was made while that remains undecided. Guide 35 records the candidate and continuation point.

Actual local validation passes production build/types/lint/format, 224 unit cases (18 new date cases and 132 unchanged frozen Flask graphs), 134 database checks plus historical imports, two focused registration flows and all 21 browser flows. The UI regression proves numeric/length/calendar constraints, formatted paste, real ISO persistence, self/staff reload and private/public projection safety. Reviewed skill install/verify remains ten packages/139 files with zero installed writes. Credentials, pending signup, roles, worker and deferred features remain untouched. Complete the profile-scope decision before claiming the owner's complete request or a deployment is finished.

## Private editable birth date candidate v0.9.0 — scope clarified

The owner confirmed optional signup/profile collection and editing at any time. Added a self-only date table independent of required-phone contacts, active-actor/support guards, a private/no-store own-profile GET and transactional profile update/clear. Signup collection requires a verified real session; duplicate signup cannot overwrite an account. Own new tournament entries prefill the saved date and can fill an empty profile, while assisted/support actions cannot. Existing participant dates/revisions/results are retained when My profile changes; there is no historical backfill or public/Auth-metadata exposure. The shared numeric control remains eight MMDDYYYY digits with real calendar validation. Additive migration 24 is applied locally and immutable; hosted metadata still shows 23 and no proposed table.

Actual acceptance passes 230 units including 132 frozen Flask graphs, 145 database checks plus historical imports, all 22 browser flows, production build/types/lint/format/SQL lint and phone layouts. Eleven added security checks cover cross-user/admin/support/browser-role denial, optional phone, concurrent collection, future dates and public privacy. The schema-derived OpenAPI slice is checked. Guide 35 and credential-free evidence record the behavior; checked PR/tagged rollout and read-only hosted verification remain to complete. No real account date, existing hosted event, credential, role, pending signup, worker or deferred feature changed during local acceptance.

## Verified private editable birth date release v0.9.0

PR 41 passed workflow 41336254245 and merged at f99e185e63a94ad5635024bb3d84c603a8a3872b. Native isolated wrapper 20261101181349 applied the unchanged additive migration 24 inside an exact-23-hash guarded transaction. All 24 local/hosted fingerprints and self-only/support-excluding RLS/runtime grants match. Published immutable v0.9.0 passed release workflow 41336829208 and became live as dep-dbjoca6tlv9c73dr7960 at 2026-11-01T18:35:49.779001Z; exact local/online readiness and Auto-Deploy Off are verified.

Acceptance passes 230 units including 132 frozen Flask graphs, 145 database checks plus historical imports, all 22 browser flows, SQL lint, production build/types/lint/format/credential scan and Linux/Windows release checks. Both real administrators pass sequential read-only private-profile checks. Signup remains optional; unsaved numeric/calendar input, mobile widths, anonymous/public privacy and unchanged fresh event/Trash baselines pass online. No hosted profile date or tournament was written by verification, and no historical date backfill, credential/role/Auth-setting change or pending-signup lookup occurred. Guide 35 and credential-free security/release JSON preserve the evidence. Follow emails, MFA and signup confirmation remain deferred. The next milestone is an owner test of the profile and registration flow; broader event-day/load/restore gates remain separate. Final docs use a checked PR without retagging.

## Tournament day mode

From a tournament staff workspace, switch on **Tournament day mode** beside the connection indicator. The current event URL preserves the choice across refresh. The switch is per operator view, so one staff member can run a table while another uses the full setup workspace. Day mode keeps Overview, authorized registration, Pullers, bracket management/results, announcer/tables and authorized sharing. The operator name, event status, connectivity warnings, and support-session controls stay visible. Turn the same switch off to return to setup or other site areas.

The UI uses the existing staff permission projection and commands. The public event route always renders the spectator view. There is no migration or provider dependency. The event browser regression covers an administrator, a scorekeeper, the public route, refresh, and both mobile navigation widths. The feature branch is based on main so it can be reviewed independently of the unreleased Clubs work. Validate with the Foundation checks workflow before tagged release.

Local verification passed the production build and the targeted Chromium flow for administrator/scorekeeper access, spectator exclusion, tab preservation, refresh, and 430px/320px navigation. The browser test caught a URL synchronization issue on the first click. The switch now waits for hydration and uses the Next.js native history integration. The pinned Next.js build emitted a security advisory and succeeded on retry.

Prepared the tournament day mode release as v0.9.1. The hosted workflow requires matching package and tag versions. PR 44 passed all four checks on 703fe35 and the version commit must pass before merging. The release uses the existing schema.

## Workspace navigation and tournament manager mode

Administration → Workspace navigation controls the Pullers, Promoters and Challenges links independently for the whole site. Each switch saves immediately. All three default to shown. A change affects desktop and mobile menus on the next page load. Direct URLs, tournament rosters, profile links and permission checks continue to work. Administration stays reachable when all alpha links are hidden.

Signed-in operators can also switch on Tournament manager mode above the page heading. It opens Staff workspaces, keeps event creation and editing available to authorized staff, and retains the choice across refresh for the same signed-in browser session. The existing event-level Tournament day mode continues to control the panels within a single event.

The additive migration 20261201041000_workspace_navigation.sql seeds three public presentation settings. Only an active, non-impersonating administrator can save updates through the app, and the setting and audit entry commit together. Apply this migration before releasing the new UI to Render. It is independent of the Clubs migration on its separate branch.

Local validation passed 230 units, the 12-check roadmap/navigation database suite, lint, a production build and both targeted Chromium workflows. The browser checks cover saving and restoring each switch, public mobile navigation, the dashboard manager switch, refresh and event-day controls. The pinned Next.js build reported a security advisory during validation. Production remains on v0.9.1.
Prepared v0.9.2 for the owner-requested navigation rollout. The release requires all 24 production migration fingerprints to match before adding the independent navigation migration.

## Administrator password resets in Users & roles

Platform administrators can open Users & roles, search for a user, select Manage and use the Password reset panel. Email a reset link opens the existing password-choice flow in the recipient’s browser. Set a new password applies immediately, requires matching entries and uses the existing 12–128 character policy. Both actions require a recent verified administrator sign-in, an active confirmed target, the displayed authority version and an audit reason. Support sessions cannot reset credentials.

The web service keeps its publishable Auth key and restricted database role. The admin-password-reset Supabase Edge Function holds Auth admin authority and accepts a short-lived one-use ticket for one server-selected user. The email path sends through Supabase Auth using server-held PKCE state, so the recipient needs only their own browser. Audit events record the administrator, subject, method and reason. The API contract is in saas/api/admin-password-reset.openapi.json.

Local checks used synthetic users and the local inbox. Browser verification covered both reset paths, rejection of the previous passwords, invalidation of the recipient’s prior session after direct reset, and denial for a standard user, stale tab and stale target version. Database tests covered credential-table isolation, restricted worker RPC access, expiry and one-time redemption.

For a future hosted rollout, apply 20261201060000_admin_password_resets.sql as an operator, then deploy admin-password-reset from saas/supabase/functions with the project config (verify_jwt=false; the handler consumes its server-issued ticket). The worker uses its Supabase-provided service-role key. Keep this key off Render. Keep the project’s HTTPS /auth/callback in the Auth redirect allowlist and verify external Auth mail delivery with an approved test identity. The browser and database tests run locally or in isolated CI. This change does not configure production SMTP or reset real accounts.

The requested release is v0.9.3. Its database prerequisite is the exact 25-migration v0.9.2 ledger plus the single password-reset migration. Deploy the reviewed Edge Function before publishing the matching GitHub Release. A production test that sends mail or changes a password needs a designated recipient.

## Dashboard overview

Removed the Open promoters shortcut, Your promoters count and Pending applications card for every signed-in role. Overview now renders without querying promoter records. Navigation visibility and promoter management are still configured in Administration.

Prepared v0.9.4 for the tagged Render release. The local signed-in Chromium test confirmed the three removals and the tournament and profile destinations. It ran against a Webpack preview after the local Turbopack CSS worker exited. The release workflow validates the standard production build. The rollout uses the existing database schema.

Share & QR now retrieves the existing registration URL automatically on every visit, including a direct link to the Share tab. The URL uses the immutable tournament ID, so previously printed flyers and saved links continue to work. Each visit checks current sharing permission and tournament visibility. The browser regression checks return navigation, retry after a failed read, refresh and decoded PNG/SVG downloads. This fix joins the dashboard change in v0.9.4.

## Spectator ready-match display

In Announcer & tables or public Live tables, choose **Open display in new window** beside Upcoming & ready matches. The link opens `/t/{id}/ready-matches` for published public and unlisted tournaments. The display reads the public projection even when a manager launches it. It checks committed revisions every 2.5 seconds while visible and on focus. Network interruption keeps the last list with a connection warning. Loss of publication clears the list.

Both screens derive waiting matches from ready bracket nodes and exclude assigned and held bouts. Migration `20261201185922_public_queue_holds.sql` exposes only the bracket and match keys of held bouts through a publication-checked function granted to the restricted app runtime. The published-event check, public name consent and table/scoring commands use their existing rules. The full tournament browser test covers the new window, anonymous viewing, score advancement, assignment and holds. The requested release is v0.9.5.

## Additional tournament weight presets

In tournament setup and **Classes → Add default weight sets**, the fourth Pro/Open and Amateur option adds the men's classes 0–155, 156–176, 177–190, 191–210, 211–231 and 232+ lb. A third Masters option adds 0–198 and 199+ lb with a minimum age of 45 on the event date. Choose each division and the desired arms. The catalog uses the existing exclusive lower and inclusive upper cutoffs for fractional weigh-ins. Earlier presets stay available and the new choices require no data migration.

Prepared v0.9.6 for the tagged Render release. All 14 tournament setup unit tests passed. Chromium checked the exact option order and ranges in the local wizard and saved a synthetic draft with 28 arm-specific classes: six men’s Pro/Open, six men’s Amateur and two Masters per arm.

## Administrator password reset field spacing

The password reset form in Users & roles uses the standard stacked field layout. In a local Chromium check of the rendered component at 320, 390 and 1280 px, both password labels sat 7 px above their inputs and clicking each label focused the corresponding field. TypeScript and targeted ESLint checks passed.

## Registration divisions and Youth eligibility

Self-registration and the registration desk now ask for the eligibility declaration, birth date, weight and unit before class selection. Each offered division starts collapsed. Opening it shows weight classes with independently selectable arms. Its heading shows how many arms are selected even when folded. Custom divisions, entry status, capacity and draw locks use the event's existing class records.

Youth is a private registration declaration. It requires a birth date so the existing event-date age and minor guardian checks can run. Promoters continue to set their own division age limits. Apply `20261202190000_youth_registration_declaration.sql` before releasing this version to Render.

Local verification passed the production build, 233 unit tests and four Chromium flows covering walk-ins, existing accounts, public Youth registration and a tournament through both arms. The Youth flow saved both arms, reloaded the declaration and checked keyboard operation at 320, 430 and 1280 px. The walk-in flow checked that selections survive switching and collapsing divisions.

Prepared v0.9.7 to release the password reset spacing and registration picker together.

## Password controls in My profile

Signed-in users can open Change password or request a recovery link to their own account email from My profile. The email action uses the verified session, takes no recipient input, honors the recovery rate limit and is blocked during impersonation. Open the emailed link in the requesting browser to complete PKCE recovery.

New passwords require 8–128 characters across signup, self-service changes, recovery and administrator resets. Existing passwords keep working. For production rollout, align the hosted Supabase Auth minimum with the checked-in value of 8, deploy the updated admin-password-reset Edge Function, then publish the matching tagged web release. No database migration is needed.

The browser acceptance covers seven-character rejection, eight-character signup, change and email recovery, old and new password sign-in, eight-character administrator resets, and rejection of recipient overrides and impersonated requests.
