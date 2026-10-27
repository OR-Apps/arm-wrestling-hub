---
name: armwrestling-tournament-operations
description: Change or review Arm Wrestling Hub registration, bracket commands, scoring, corrections, table scheduling or historical imports while preserving deterministic competition rules and concurrent live-event safety.
---

# Arm Wrestling tournament operations

Use this skill for competition behavior. It does not establish federation certification or authorize a real-event data cutover.

## Locate rules and evidence

Read `AGENTS.md`, `docs/20-tournament-implementation.md` and the relevant sections of `docs/21-tournament-api-and-import.md`. Consult `docs/13-feature-coverage.md` and `docs/14-bracket-rules-and-references.md` for retained requirements and unresolved policies; older candidate counts are historical.

Trace the affected closed command in `saas/src/contracts/tournaments.ts`, the pure engine in `saas/src/domain/bracket.ts`, and the service in `saas/src/server/tournament-commands.ts`, `registration.ts`, `tournament-store.ts` or `tournaments.ts`. SQL constraints and guards in `saas/db/migrations/` remain authoritative. Keep engine rules independent of rendering and HTTP.

## Protect event operation

- Preserve the implemented lifecycle and visibility checks. Starting a draw locks its roster; roster changes, publication and finalization must use the intended authorized commands rather than direct graph/database edits.
- Keep stable competitor identity across arms/classes and assisted entries. Names alone cannot merge people or claim accounts. Registration must retain duplicate prevention, eligibility, independent Left/Right entries, capacity, waitlists and cancellation/promotion consistency.
- Preserve fixed double elimination, padded byes, winner/loser advancement and placements. A losers-side grand-final victory requires the conditional reset final. Do not add alternate formats or invented forfeit/DQ rules without an explicit product decision and versioned rule/engine compatibility.
- Undo reviews the exact currently affected descendants and preserves unrelated decisions. Reset retains the original draw in a new version; cancel retains the roster. These are separate audited operations, not interchangeable UI labels.
- Table calls are constrained by stable participant identity across arms/classes, table capacity and assigned staff scope. Manual assignment must honor the same conflicts as automatic scheduling; preserve the existing 1–20 table bounds unless requirements change.
- Keep command revision checks, UUID idempotency keys, required reasons, receipts and state updates inside the consistency transaction. An identical uncertain-delivery retry reuses its key/payload. A stale revision or conflicting score requires a fresh review; never auto-resubmit it as a new score. Failed work must roll back receipts and effects together.
- An identical retry can return a previously committed receipt before revision validation without applying the command again. That receipt acknowledges historical delivery, not current tournament state: refresh the committed snapshot so later corrections remain visible. A previously uncommitted command with a now-stale revision must fail. Preserve this distinction and test both cases rather than changing established receipt/revision ordering.
- Public/live displays show committed revisions. Polling is the current transport; losing connectivity keeps the last display visible and disables mutations. Do not invent an offline scoring queue or claim Realtime subscriptions already exist.

## Select meaningful acceptance checks

Use `saas/tests/unit/bracket.test.ts` and the independently frozen legacy fixtures for engine changes. Cover the relevant odd/small fields, byes, reset final and correction paths; update fixtures only with an independently justified rules change. Use local `tests/integration/tournaments.ts` for atomic registration, simultaneous scoring, stale commands, table conflicts and rollback. Use the established browser suite for changed operator flows.

For imports, follow the read-only consistent-backup, dry-run, source-hash and explicit-identity mapping procedure in guide 21. Synthetic import reconciliation is not evidence of a real customer backup restore. Do not modify original Flask/reference trees or copy raw owner data into fixtures.

Report which invariants changed, exact validation and operational acceptance still outstanding. Real backup reconciliation, restore/load rehearsal and event-day acceptance remain separate gates until actually completed.
