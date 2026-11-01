# Private editable profile birth date — verified v0.9.0

The owner clarified that a skipped registration birth date must be addable and editable from My profile. This supersedes the earlier profile-scope question in the implementation log. PR 41 merged and immutable v0.9.0 is live at exact commit `f99e185e63a94ad5635024bb3d84c603a8a3872b`. The verified checkpoint below supersedes the candidate continuation instructions.

## User behavior

Create account and My profile now have an optional, private birth date. The owner can add, change or clear it at any time. Signup still works without a date or phone number. Public puller profiles, account-name search and generic identity responses never include the date, email or private phone number.

Signup, profile and tournament registration share a numeric text control: eight digits in `MMDDYYYY` order, for example `07041990` for July 4, 1990. It requests a numeric mobile keyboard, removes letters/separators, limits length, normalizes formatted US-date paste and rejects incomplete or impossible calendar dates. Profile/signup APIs additionally reject future dates. API/storage dates remain ISO `YYYY-MM-DD`; optional blanks remain blank. No timezone-dependent conversion is used.

A new self-registration prefills the saved profile date. If a successful self-registration supplies a date while the profile date is empty, its transaction saves it to the profile. Existing nonempty profile dates are never overwritten by registration. Promoter-assisted, walk-in and support actions cannot populate another user's profile date. Editing an existing participant uses the event's own private date rather than the current profile value.

Changing or clearing My profile does not change previous tournament dates, eligibility snapshots, event revisions, brackets or results. No historic registration dates were backfilled into profiles; users can enter their own date when ready.

## Data, authorization and API

Immutable migration `20261101175602_private_profile_birth_dates.sql` adds `app.user_birth_dates`, separate from the existing required-phone contact table. No contact constraint or existing row changes. RLS permits only an active account's own verified actor, excludes support sessions and denies browser database roles. Administrators have no cross-account grant. Runtime privileges are select/insert/update only. PostgreSQL enforces finite, nonfuture dates.

`GET /api/v1/profile` returns only the signed-in user's date with private/no-store caching; anonymous requests return 401 and support sessions 403. Profile POST accepts optional `birthDate`: omission preserves it, an empty string clears it and a valid ISO date updates it in the existing transaction. Signup collection requires a real provider session and matching active identity, so an anonymous duplicate signup cannot overwrite a date. Auth user metadata never receives birth dates. Audit attribution records the action without copying the date.

The implemented API contract slice is `saas/api/profile.openapi.json`, generated from the actual input schemas by `saas/scripts/profile-openapi.ts` and checked by a unit test. Shared control/conversion code lives in `saas/src/components/birth-date-input.tsx` and `saas/src/domain/birth-date.ts`; restricted persistence lives in `saas/src/server/private-profile.ts`.

## Local acceptance

- Production build, type check, ESLint, format and SQL lint pass.
- All 230 unit cases pass, including 132 frozen Flask bracket graphs, 18 numeric/calendar cases, five private profile/signup schema cases and the OpenAPI comparison.
- All 145 local database checks plus historical imports pass. Eleven new checks cover self-only access, optional phone, anonymous/browser/admin/support denial, deactivation, future dates, concurrent collection and public privacy. Credential-free evidence: `docs/evidence/private-birth-date-security-results.json`.
- All 22 browser flows pass, covering optional signup, later add/change/clear/reload, future dates, duplicate signup, numeric/length/calendar/paste behavior, self-registration prefill/collection, assisted isolation and unchanged existing event date/revision after a profile edit. Phone layouts at 430 and 320 pixels fit.
- Reviewed skills verify ten packages and 139 files. Integration fixtures refuse remote services; hosted synthetic accounts, real profile edits and tournament mutations are outside this acceptance.

## Rollout procedure used

Migration 24 was applied locally first and remains immutable. Hosted metadata confirmed 23 existing migrations and no proposed table before rollout. The isolated native-CLI wrapper checked all 23 SHA-256 fingerprints before atomically applying the unchanged canonical migration, ledger entry and operator audit. Owner SQL was not used for ordinary hosted application reads.

A fresh normal-app administrator baseline captured existing event status/revisions/divisions/entries/bracket hashes and recoverable Trash. After checked PR merge and guarded migration, immutable v0.9.0 was published at the exact merge commit with Auto-Deploy Off. The release workflow, Render exact live commit/readiness, all 24 fingerprints, sequential administrator access and read-only profile/signup/privacy/mobile behavior were verified. Real administrator dates were not saved and synthetic profile edits were not submitted online.

Follow emails, MFA, signup confirmation and supermatch scheduling/scoring remain deferred. The older pending signup, credentials, roles, mail worker and retained tournament records remain outside this change.

## Verified release

PR 41 passed workflow 41336254245 and merged at `f99e185e63a94ad5635024bb3d84c603a8a3872b`. The isolated native CLI applied wrapper 20261101181349 after its exact-23-fingerprint guard. All 24 canonical hashes match locally and hosted (metadata aggregate MD5 `5fa02c58593e149c063047a2acaeb321`); self-only RLS, support exclusion and runtime-only select/insert/update grants are verified. No existing row or historical date was backfilled.

Published v0.9.0 passed workflow 41336829208 and became live as `dep-dbjoca6tlv9c73dr7960` at 2026-11-01T18:35:49.779001Z. Local and online readiness report the exact version/commit; Render Auto-Deploy remains Off. Both real administrators passed sequential read-only profile/signup/privacy/numeric/calendar checks and 1440/430/320px profile layouts. Unsaved input was discarded by reload, with no hosted profile or tournament writes. Fresh app-authorized event and recoverable-Trash baselines are unchanged. Credential-free release evidence is `docs/evidence/private-birth-date-release-results.json`.

An initial read-only numeric assertion combined letters and an overlong date in Playwright's native fill operation, which truncates to maxLength before React sanitization. Separating the letter and digit-limit checks, matching the passing local suite, passed online without an application change. Validation assertions wait for React's validity update. No failed check submitted profile data.

All 230 units, 145 database checks plus imports, 22 browser flows and Linux/Windows release checks pass. Public birth dates remain absent and anonymous own-profile access returns 401. The application API and SQL tests separately verify support/cross-user/admin restrictions without creating hosted support sessions. Existing accounts/contacts/roles, pending signup, mail worker and deferred features remain untouched. Documentation is recorded in a separate checked PR without moving the tag. Rollback requires a compatible earlier application release; leave additive migration 24 and its ledger immutable.

Runtime log review found ten refresh-token-not-found messages immediately following verification sign-outs. Both administrators passed a fresh sequential read-only run without sign-out; its bounded runtime-log interval contains no application errors. No account, Auth configuration or application change was made for these stale-session messages. Early CPU/memory data was available; HTTP latency had no samples, so no load/performance claim is made.
