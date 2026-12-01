# Tournament API and historical import

This documents implemented routes. Earlier architecture/OpenAPI proposals retain future capabilities and are not a promise that every proposed endpoint exists. Runtime input schemas in `saas/src/contracts/tournaments.ts` are authoritative. Domain services live outside route/page handlers; future features extend explicit permissions, schemas, migrations and versioned engine/ruleset snapshots.

The v0.6.0 setup additions are documented in [guide 29](29-tournament-setup-filters-and-presets.md). `saas/api/event-setup.openapi.json` derives the implemented creation/setup slice from runtime schemas, with a drift test. Optional rules/schedule/preset fields preserve older clients. `division.presets` applies an authorized atomic batch; `bracket.reshuffle` retains the prior version and rejects any tournament with immutable start/score history. Both use existing revision/idempotency/reason/receipt/audit boundaries. CSV now separates Division, Arm, Weight class and Class; measured weights and private contacts remain excluded.

The v0.5.0 registration additions and actual rollout evidence are in [guide 27](27-tournament-registration-workflow.md); the generated implemented slice is `saas/api/registration.openapi.json`. Earlier import/engine behavior below remains preserved.

## Request boundaries

Cookie-authenticated mutations require the configured `Origin`, JSON, and a body no larger than 32 KiB. Tournament creation, registration and commands require a UUID `Idempotency-Key`; retry exactly the same payload/key after uncertain delivery. Reusing a key with different input fails. Commands and self-registration include `expectedRevision`; a stale revision returns 412 and requires a fresh review. Clients never guess a successful result or retry a conflicting score automatically. Failed transactions do not leave receipts. Errors omit provider/database diagnostics.

The browser adds non-secret `X-Acting-User` and `X-Support-Session` intent headers. They detect a changed account/support context in stale tabs; they grant no authority. Server-verified Auth sessions, current account status, database permissions and row policies remain authoritative.

## Implemented routes

All paths below are relative to `/api/v1`.

| Method/path | Behavior and access |
|---|---|
| GET `/tournaments` | Current user's accessible staff/participant events; administrators see all. |
| POST `/tournaments` | Owner/admin creates for their promoter; platform admin creates for any promoter with a reason. Draft first. |
| GET `/tournaments/{id}` | Authorized staff snapshot; public participant fallback is public-safe plus own entries. Private entrants receive an own-registration-only summary, with no other competitors/staff/graphs. |
| POST `/tournaments/{id}/commands` | Closed command union, revision, idempotency, current permission, event/actor locks and audit. |
| POST `/tournaments/{id}/register` | Verified self-registration; atomic multi-class/arm input, consent/waiver version, configured eligibility/capacity/waitlist checks. |
| POST `/tournaments/{id}/registration-accounts/search` | Current event registration managers search eligible active names, including unlisted accounts. Bounded/paginated/throttled; no contact or Auth IDs, no-store, no raw query in audit. No idempotency key required. |
| GET `/public/tournaments` | Public discovery; excludes drafts, private and unlisted events. |
| GET `/public/tournaments/{id}/ready-matches` | Spectator TV feed for published public or unlisted events. Returns the tournament name and waiting match list with consent-filtered names, class, arm and match key. Checks publication before conditional 304 responses. |
| GET `/public/tournaments/{id}` | Published public/unlisted projection, including privacy-filtered committed updates. Staff/account/eligibility details excluded. |
| GET `/tournaments/{id}/participants/{participantId}` | Explicit private eligibility read, owned participant or registration manager; audited. |
| GET `/tournaments/{id}/registration-share` | Authorized official link/QR metadata; published public/unlisted event only. |
| GET `/tournaments/{id}/qr.svg` | Same authorized first-party QR download; encodes configured origin and immutable event UUID. |
| GET `/tournaments/{id}/correction?bracket={id}&match={node}` | Authorized descendant-impact preview; selected bracket/node must belong to event. |
| GET `/tournaments/{id}/export?format=csv` or `format=json` | Authorized, audited consistent export, private download; CSV formula escaping. |
| POST `/users/search` | Administrator-only paginated directory; search data stays out of URLs. |
| POST `/users/{id}` | Recent administrator sign-in, reason and `expectedVersion`; update name/activation/platform grant. Last active admin and last promoter owner protected. |
| POST `/user-lookup` | Exact email lookup within one authorized promoter/event scope; no ordinary global directory. |
| POST `/memberships` | Controlled promoter role changes; last-owner and support ownership guards. |
| POST `/support/start`, `/support/end` | Recent administrator sign-in/start reason, opaque hashed session-bound grant; explicit end restores real identity. |

Snapshot requests support ETags and recheck access before returning 304. Pages poll committed revisions every 2.5 seconds while visible and refresh on focus. Offline displays keep the last snapshot and disable writes. This is polling, not an implemented Realtime subscription or offline scoring queue.

Command families: event configure/status; division create/update/delete; assisted registration/cancel/move/check-in/weigh-in; participant rename; bracket start/reset/cancel/finalize/reopen; match score/undo; table configure/assign/unassign/start/resume; event staff. Closed enums and required fields are in the contracts. Undo requires the exact current affected descendant list plus a reason; it preserves unrelated decisions. Reset creates a new bracket version using the original draw. Cancel retains registrations. Directors manage classes/operations/staff, while owner/admin permissions control event identity/publication. Scorekeepers are bounded to assigned tables.

## Historical SQLite import

Use an operator-controlled consistent SQLite backup. Close the original application or create a proper SQLite backup first; a nonempty sidecar WAL is rejected. Do not copy a running database alone. The importer opens read-only, whitelists competition tables, hashes before/after, rejects oversized/malformed inputs, never reads old shared-password settings, and never modifies the original database.

From `saas`, with pinned Node 24 and the private operator `.env.local`:

```powershell
node --env-file=.env.local --import tsx scripts/import-legacy.ts --source "D:\Backups\event.sqlite"
```

Dry-run prints only hash/counts and unresolved identity counts. To apply, add `--apply --promoter <UUID> --actor <active-admin-UUID> --name "Historical tournament" --starts-at "2026-10-24T10:00" --time-zone "America/Chicago"`. Remote apply additionally requires `CONFIRM_HOSTED_IMPORT=yes` and its separate private operator connection. The deployed web runtime has no migration/owner key.

Import defaults to **private and archived**, with no active table calls. Fixed graphs reconcile decisions/topology/placements to the canonical engine; old wave results remain readable historical records. Source-to-new-ID maps and source hash are retained; repeating the same promoter/hash reuses the existing import. Equal names never auto-merge: optional `--identity-map` explicitly maps original player identifiers to common operator-chosen identity keys after review. Never use names alone to claim an account. Imported archives are not a tested live mid-event cutover.

Local evidence uses independently generated synthetic wave and fixed/reset-final files, verifying dry-run, apply, counts, mappings, replay, idempotency and unchanged sources. No actual customer event database was supplied, so a real backup reconciliation and restore rehearsal remain required before migrating a live event. CSV/JSON exports are not disaster-recovery backups.

## Private/public data

Public views contain permitted display names, event/class details, graph/placements, tables and a whitelisted update payload. Email, phone, birth date, measured weight, guardian details, global account IDs, memberships, administrator flags and support tokens stay out. Staff eligibility reads and exports are scoped/audited. Print flyers contain only public event details, the canonical URL and QR. No third-party QR service receives event URLs.

Support never acquires the target's password or Auth tokens. A grant is bound to the actual administrator's verified Auth session and stored only as a hash. Current roles, target/administrator activation and expiry are rechecked for actions. Both identities appear in the administrator audit feed. Expired grants retain the cookie boundary until explicit exit, preventing automatic return to administrator privileges in stale tabs.
