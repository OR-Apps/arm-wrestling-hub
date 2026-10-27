# Promoter directory and follow notifications checkpoint

**Latest direction:** Follow emails moved to Backlog after this increment. The worker is stopped and delivery/opt-in guards default off. [Checkpoint23](23-roadmap-and-samples.md) supersedes the activation/release instructions below; the non-email site update can release independently. The rest of this document records the earlier implementation/test history.

Requested 27 October 2026. Branch `feat/promoter-directory-following`; candidate 0.3.0. Existing online version remains v0.2.0. Owner explicitly selected **build and test local email first**; no hosted sender, subscription service, cloud worker or external mail campaign is authorized/configured by this increment.

Source and review history: [pull request15](https://github.com/OR-Apps/arm-wrestling-hub/pull/15); cross-platform validation is tracked in its Checks tab. Production release control remains unchanged; there is no v0.3.0 tag or hosted migration in this pass.

## Scope and decisions

- Improve the actual Promoters destination `/organizations` with the established dark/purple theme, public searchable/filterable logo cards, colored Facebook/Instagram/YouTube/website links, saved follows and profile pages at `/promoters/{slug}`.
- Owner-supplied `additional_AW_data/promoters.csv` contains 28 public sample profiles; 25 supplied logos match by slug. Curated public JSON/assets are under `saas/data` and `public/promoter-logos`; raw files stay ignored/unchanged. External IDs/owned/requestPending fields never create user accounts, memberships, verification or access grants. All samples remain labeled and the seeder refuses hosted databases.
- Profile editing belongs to promoter owners/admins and platform administrators, uses explicit revisions/reasons/audit and preserves stable profile addresses. Public contact name is optional; account email/phone and follower identities remain private. Existing promoter applications and private workspaces remain accessible.
- Following requires a verified active account and opts into new public tournaments, community events and announcements. Unfollowing stops future/pending delivery; re-following uses a new subscription generation so old queued mail cannot be replayed into a new opt-in.
- Publications and private recipient outbox entries are atomic in PostgreSQL. Public tournament first-publication alerts are deduplicated, exclude drafts/private/unlisted events and routine status changes, and check current visibility again before sending. No historical mail is backfilled on following.
- A local operator worker captures mail through the existing Supabase Mailpit HTTP API at port54324. It refuses remote database/app/mailbox addresses. No migration connection belongs to the web server. Mail templates escape public fields, include plain/HTML versions and a confirm-before-unsubscribe capability stored only as a hash. GET/scanner visits never unsubscribe. Per-delivery locking, bounded retries and current account/follow/publication checks precede sending; an externally accepted message cannot be recalled, and crash-after-acceptance may duplicate delivery. Hosted sender/retry/bounce/scheduling/operations remain a later configuration gate.

## Implementation state

Two additive migrations are applied **locally only**, ending `20261027181326_promoter_publication_notification_guard.sql`; never edit applied files. Public profile/follow/update APIs, directory/detail/editor screens and local mail worker are implemented. Sample seed ran successfully. No new feature tag or hosted migration has run; production remains v0.2.0.

Local validation: **151 unit cases**, **19 foundation +22 tournament +14 promoter/mail PostgreSQL cases**, synthetic historical import checks, and **9 browser flows** pass. Promoter coverage includes public search/location/social/logo rendering, dark/light and430px layout, login return path, persistent follows, owner profile editing/stable address, publishing, actual mailbox delivery and confirmation-only unsubscribe. PostgreSQL covers first-save concurrency, cross-promoter denial, private follower/contact data, atomic publication/rollback, deduplication, opt-out/re-follow generations, concurrent delivery, retries and current activation/visibility checks. Local Supabase security advisor reports no issues. Build/type/lint/format pass. Safe machine-readable evidence is [promoter-security-results.json](evidence/promoter-security-results.json).

Credential scan passes234 candidate files and20 generated browser bundles. All196 original source hashes and25 supplied logo copies match their originals. Private final screenshots: `.local/promoters-final-dark.png`, `promoters-final-light.png`, `promoters-final-mobile.png`; final local directory shows28 labeled samples plus the existing Ozark demo. Generated SQL/browser profiles are retained but unlisted after acceptance so owner preview stays clean.

One early browser attempt overlapped a fixture reset and lacked a completed-sign-in assertion; setup and browser suites now run sequentially, with explicit navigation assertions. The corrected complete suite passes. Visual review reduced the introduction on mobile to make room for profile cards. Original source snapshots and provided data/assets remain unchanged; only curated copies ship in the candidate.

## Local walkthrough and API

Open http://127.0.0.1:3000/organizations . Browse/search/filter, open a profile and follow while signed in. Owners/admins use their workspace's **Create/Edit public profile**; profile tools publish announcements/community events. First public tournament publication queues a tournament alert once. Profiles keep permanent addresses after first save so existing email/shared links survive later content edits. Social links are scheme/host validated and open with noreferrer/noopener. Unlisted profiles stay in private management tools, outside directory cards.

`npm run db:seed:promoters` explicitly seeds local samples; `npm run notifications:local` drains a bounded batch to the local inbox; add `-- --watch` to continue checking every5seconds. The original workspace leaves this worker running hidden for local testing. Local inbox: http://127.0.0.1:54324 . The worker is separate from the web process and refuses remote endpoints. Generated fixture profiles may be unlisted after tests for a clean owner preview; rerunning integration creates fresh browser fixtures.

Implemented API (all under `/api/v1`, existing Origin/JSON/intent checks apply): GET `promoters` returns scoped public/profile data; POST `promoters/{id}/profile` takes strict fields, `expectedRevision` and UUID idempotency key; POST `promoters/{id}/follow` sets the current user's boolean preference; POST `promoters/{id}/updates` publishes a typed announcement/event with a UUID key; POST `promoters/unsubscribe` confirms an opaque opt-out token. No endpoint accepts a recipient email/list, external ownership claim or caller-supplied actor. `/email-preferences/{token}` is a read-only confirmation view and has no-referrer headers.

## Hosted delivery gate

Owner chose local email first. Before a hosted v0.3.0 release, configure/verify a real sending domain/provider, implement its authenticated delivery adapter and restricted worker role, approve scheduling/operations/bounce/abuse/retention behavior, apply the two reviewed migrations with hash-ledger checks, select intentional hosted profile data and verify actual opt-in/out and delivered mail. The sample seeder and current worker deliberately reject hosted services; this does not claim online email delivery. No paid service, external mailing, hosted sample import or published release was created for this pass.

## References

[AERS promoter directory](https://www.aersarm.com/promoters) (browser-reviewed as a design reference), [Mailpit HTTP API](https://mailpit.axllent.org/docs/api-v1/), [Supabase Cron](https://supabase.com/docs/guides/cron), [PostgreSQL locking](https://www.postgresql.org/docs/current/sql-select.html). A database outbox uses existing Postgres; no queue extension or paid worker is introduced. Changelog reviewed: current minor-release extension/cipher notices do not change these non-extension, parameterized tables/functions.
