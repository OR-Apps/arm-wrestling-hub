# Tournament, registration and access implementation checkpoint

Requested 27 October 2026. Working branch: `feat/tournaments-registration-access`. Preserve the original Flask/reference trees and their hashes. Existing production remains immutable v0.1.1 until a separately tested version release. Earlier documentation PR #12 is merged.

## Authorized increment

- Platform administrators create tournaments for any promoter and manage all promoter tournaments through audited permissions. Promoter owners/admins manage their own events; assigned directors and scorekeepers have bounded event/table access.
- Tournament setup, defaults/custom/women's classes, independent Left/Right entry, self-registration and accountless assisted multi-entry, stable participant identity, roster changes with bracket locks.
- Canonical public registration links, copy/native phone sharing, first-party QR SVG/PNG and printable flyer; publication/lifecycle checks remain authoritative.
- Preserve fixed double elimination, conditional reset final, standings, descendant-aware undo, reset with original draw, cancel retaining roster, table count/assignment/conflict checks, announcer/live views and automatic refresh. Legacy wave data remains historical compatibility, not a second writable engine.
- User directory, activation/deactivation, protected platform roles, promoter memberships and event staff roles. Preserve at least one active platform admin and never elevate through signup metadata.
- Owner explicitly selected **impersonation with actions**. Use separate server-stored, expiring, session-bound support grants, required reason, persistent banner/exit, real/effective actor attribution and current target permissions. Deny nested/admin targets and account-security/platform-role changes during impersonation. No target passwords or Auth-token exchange.

## Implementation sequence and evidence

1. Additive migration and seeded permission matrix; restricted runtime/RLS and tested support-session helpers.
2. Pure versioned competition engine and legacy graph fixtures; transactional tournament/registration/operation services with optimistic revisions and idempotency.
3. Real screens, public-safe projections, share/QR/export tools and bounded API contracts.
4. Local migration, unit/real PostgreSQL/concurrency/browser/QR tests, legacy parity evidence and credential/source-hash checks.
5. Feature PR and checks. Record actual outcomes/limits here before any hosted migration or published release. No claim of IFA certification, payment processing, unconfigured OAuth/email delivery, or untested real-data restore.

The detailed acceptance register remains in [13](13-feature-coverage.md). This checkpoint separates implemented/local-tested behavior from live-event and hosted release evidence.

## Working checkpoint, 27 October

- Candidate version 0.2.0 (no tag or deployment). Feature branch contains nine additive locally applied migrations, ending `20261027155507_self_cancellation_event_policy.sql`. Never edit their applied contents; local migrator checks hashes.
- New domain bracket module matches 132 independently frozen legacy Python scenarios. QR independently decodes correctly. Current unit suite: 148 passed. Legacy fixture generation reads only selected AST functions into in-memory SQLite; original sources remain untouched.
- Real local tournament service suite: **22 passed**, including tenant denial, simultaneous scoring, stable homonyms/cross-arm identity, waitlists and self-cancellation promotion, failed-receipt rollback, roster locks, corrections/reset, global-directory denial and session-bound support attribution/expiry/admin-target denial. Foundation's existing **19 SQL cases** also pass. `npm run test:integration` runs foundation, tournament and import suites sequentially. Services use framework-independent actor/error modules so test runners do not import Next navigation.
- Real screens/routes exist for tournament list/create/workspace, public discovery/registration/live/results, class editing, assisted/self registration, graph/list brackets and loss rosters, automatic/manual table queue, sharing/QR/flyer, user directory/roles and support banner. **All 7 browser flows pass**, including actual downloaded SVG/PNG independent decoding, print/mobile layout, anonymous registration returning after login, multi-arm assisted entries, GF2/placements/finalization, administrator creation across promoters, support creation/audit attribution/stale-tab rejection, and user deactivation/restoration with forced fresh sign-in. Added expiry assertions also pass. Browser artifacts are ignored/private.
- Support allows effective-user actions, uses a hashed opaque cookie bound to a real Auth session, expires after 15 minutes, blocks admin targets and security/ownership changes, audits both identities, and retains an expired cookie until explicit exit to avoid silently regaining administrator authority. Client intent headers also reject stale support forms.
- Staff permission split follows the prior matrix: owner/admin create and publish/change event identity; assigned directors manage divisions/registration/brackets/tables/staff; table-scoped scorekeepers record assigned-table outcomes. Table setup has a separate director-permitted command; snapshots and mutations recheck permissions. Audit feed displays real/effective names for support actions.
- Historical importer and read-only history UI are implemented. Synthetic wave and fixed/reset-final imports pass dry-run, counts, source-map/replay, apply/idempotency and unchanged-source checks. No old passwords/settings secrets or active table calls are imported. See [operator/API guide 21](21-tournament-api-and-import.md). No actual customer event database was supplied.
- Pinned Node24 production build, type checking, lint, formatting, **148 unit tests**, integration and browser checks pass locally. Credential scan passes **186 candidate files and 17 generated browser bundles** (counts may increase with documentation). **196 original source hashes remain unchanged**. CI repeats the actual suites on isolated Linux services and performs a native Windows build/unit check.
- Remaining before real tournament cutover: real backup reconciliation/restore and event-day/load rehearsal, approved federation-specific outcome policies, and provider/email operational validation. Optional OAuth, invitation delivery, accountless account claims, alternate formats, billing and full generated OpenAPI remain future scope, not legacy omissions. No IFA certification claim.
- Next: commit/push feature PR, inspect Linux/Windows CI, then record any hosted migration/release decision. No hosted tournament migrations have run; production remains v0.1.1. Ordinary pushes do not deploy.
