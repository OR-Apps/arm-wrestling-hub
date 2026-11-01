# Private editable profile birth date — v0.9.0 candidate

The owner clarified that a skipped registration birth date must be addable and editable from My profile. This supersedes the earlier profile-scope question in the implementation log. The implementation is on `codex/numeric-birth-date-fields`, PR 41. Production remains v0.8.1 until the checked release and online verification are recorded below.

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

## Release continuation

Migration 24 is applied locally and immutable. Hosted metadata confirms 23 existing migrations and no proposed table before rollout. Use an isolated native-CLI wrapper checking all 23 SHA-256 fingerprints before atomically applying the unchanged canonical migration, ledger entry and operator audit. Never use owner SQL for ordinary hosted application reads.

Capture a fresh normal-app administrator baseline of existing event status/revisions/divisions/entries/bracket hashes and recoverable Trash. After checked PR merge and guarded migration, publish immutable v0.9.0 at the exact merge commit with Auto-Deploy Off. Verify the release workflow, Render exact live commit/readiness, all 24 fingerprints, sequential administrator access and read-only profile/signup/privacy/mobile behavior. Never save real administrator dates or submit synthetic profile edits online. Append exact release evidence when complete.

Follow emails, MFA, signup confirmation and supermatch scheduling/scoring remain deferred. The older pending signup, credentials, roles, mail worker and retained tournament records remain outside this change.
