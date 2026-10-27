# Tournament engine design

Phase 1 design. Preserve the verified fixed double-elimination behavior before adding formats. The engine is a deterministic TypeScript domain module; PostgreSQL persists its graph and commands. No engine runs in React or uses a browser's current event as authority.

The user selected the IFA document in [14](14-bracket-rules-and-references.md) as the initial rules reference and AERS as a visual reference. Display separate winners and losers round lanes connected to finals, with conditional reset and persisted actual draw positions. IFA-specific rematch/placing constraints require dedicated acceptance tests; existing internal-invariant checks do not establish rules compliance. Other event rulesets remain configurable and versioned.

## Legacy behavior to retain

The existing engine randomizes roster order, pads to the next power of two, distributes byes with snake seed positions, constructs winners/losers paths, propagates outcomes and byes, supports GF2 when the undefeated athlete loses GF1, and derives standings. It also supports reset-with-original-draw, cancel-with-roster, descendant invalidation and compatible unaffected decision replay on undo. Interactive class selection, graph lines, athlete tracing, announcer and display behavior are preserved around this engine.

The audit's **132/132** simulations passed termination, match-count, unique/full-placement and elimination invariants for 2–32, 64 and 128 entrants, two seeds and both final outcomes. This is a useful baseline, not proof of every path or official competition rules. Lower placing/ties, rematch avoidance and all unusual elimination decisions require organizer-approved expectations.

## Domain interface

| Operation | Input | Output/invariant |
|---|---|---|
| `createDraw` | Frozen entrant IDs, approved ruleset, explicit seed/method | Persisted ordered seed/slot mapping; no ambient random source. |
| `generateGraph` | Draw, format/version | Nodes, typed winner/loser edges, seed provenance and expected finals behavior. |
| `applyOutcome` | Graph snapshot, ready match, typed result | New state plus domain events; only one effective result and legal advancement. |
| `previewCorrection` | Snapshot, target result, replacement/undo | Exact dependent decisions to invalidate and unaffected ones to retain. |
| `applyCorrection` | Same revision and approved preview, actor reason | New effective state and superseding events; no deletion of result history. |
| `deriveStandings` | Approved ruleset and completed graph | Champion/runner-up and supported tied places; provisional until required finals conclude. |
| `resetBracket` | Existing draw and reset reason | New bracket version with same draw and superseded results retained. |
| `cancelBracket` | Existing bracket and reason | Bracket cancelled; entries/registrations retained; new start is a new version. |

The pure module validates input and returns changes; application services authorize and commit. Store `engine_version`, immutable `ruleset_version`, draw, random seed/algorithm identifier and bracket version. Exported results identify these versions. Persisting the draw matters more than re-running a language-specific random generator with the same numeric seed.

## Match and bracket states

Match states: `pending` (unresolved inbound paths), `ready` (two eligible entrants), `called`, `in_progress`, `completed`, `bye` and `inactive`. A bye is explicit advancement with no opponent and no loss; an unresolved slot is not a bye. GF2 is conditional and becomes inactive only when GF1 resolves under the configured reset rule. Do not label the division complete while reset is pending.

Bracket states: `draft → generated → running → completed → finalized`; cancelled/superseded versions stay read-only. A generated bracket locks roster/draw; a director amendment before play regenerates with a visible revision. After play, entrants move/withdraw only through approved commands. Finalized results require explicit authorized reopen plus reason before a correction; ordinary scoring permission is insufficient.

Forfeits, no-shows, DQs, withdrawals and abandoned events require explicit outcome types and approved loss/standing semantics. Do not encode a DQ by arbitrarily clicking the opponent. If a policy is not approved/supported for a bracket version, reject the action and require a director decision recorded outside scoring until supported.

## Transactional command protocol

1. Verify actor, current organization status, permission and event/table scope. Parse validated input with `Idempotency-Key` and an expected bracket revision.
2. Begin a transaction; obtain the event operations lock, then bracket and match locks in stable order. Recheck permission/lifecycle after locking. Independent events lock different rows.
3. Look up/reserve the idempotency record in this same scope. Same key/hash returns the committed original result; different hash fails. Concurrent identical requests converge through uniqueness/locking.
4. Verify revision, match readiness, participant identity and allowed outcome. Reject unsupported format/version, stale revision, repeated non-idempotent outcome or a winner outside the match.
5. Run the deterministic transition. Write result, graph-slot propagation, standings projection and revision increment atomically. Release/allocate table and athlete reservations using the same command transaction, when applicable.
6. Append minimized audit and outbox events. Commit; only then acknowledge and publish invalidation. A rollback leaves no score, advancement or success event.

Expected revision mismatch returns HTTP 412; a result/lifecycle conflict returns 409. A client timeout retries with the same key/body, never a new draw or second advancement. No live UI success before committed acknowledgement. Serialize short commands first; optimize locking only after load evidence.

## Graph integrity

- Nodes/edges/entries must share bracket, event and organization; composite FKs enforce boundaries.
- Each graph destination slot has one defined source or one initial seed, never two. No cycles, same-athlete matches, dangling paths or multiple effective winners.
- Entrants receive at most one new loss per played result. Byes add no loss. Standard double elimination requires two losses for every eliminated athlete, including reset semantics.
- Completed graphs have no ready unresolved required matches; GF2 is resolved or explicitly inactive. Standings include every eligible entrant exactly once, with tied-place rules if configured.
- Automatic assignment cannot create a simultaneous event-local participant reservation. Manual assignment invokes the identical invariant checks. Identity uses participant linkage across hands/divisions, not names.
- Queue priority is deterministic. Preserve legacy division/sort-order ordering as a compatibility option; fairness, minimum rest and hand overlap policy remain configurable decisions.

PostgreSQL constraints enforce uniqueness/references; application validators and database triggers cover cross-row topology/state invariants. Do not rely on graph rendering or arbitrary loop limits as proof of a valid graph.

## Corrections and reset

Preview the transitive closure of target-result descendants, affected table calls, current bracket revision and resulting provisional standings. Applying requires the same revision and a reason. Invalidate dependent effective results, replay unaffected results only when their participants still match, recompute paths and release/reschedule impacted assignments in one transaction. Every old result remains attributable and superseded. Staff on an invalidated active table receive a clear interruption/status update.

Reset creates a new bracket version using the original first-round draw. Cancel keeps registrations but cancels that bracket version. Both clear active calls/reservations and supersede display projections through versioned events; neither reuses a historical match identity. These are distinct from athlete registration cancellation and event cancellation.

## Regression and rule validation plan

Phase 4 starts by freezing legacy graph fixtures with explicit draws. Compare node positions, routing, byes, both finals and completed placements against the Python reference; normalize IDs rather than expecting DB integers to match UUIDs. Review any intentional difference as a bug fix with an independent expected result.

Tests cover required 2, 3, 4, 5, 8, 16 and 32 plus 64/128 fields, odd sizes and zero/one entrants rejected; varied seeds; all-bye propagation; no duplicate entrants; no early GF2; GF1 upset/reset; repeat submissions; concurrent opposing scores; rollback injected after graph writes; correction of an early result after downstream play; retained unrelated results; correction after finalization; reset draw preservation; cancel/regen; no-shows/DQs/withdrawals under each supported policy; mixed-format rejection and complete standings.

Property tests complement hand-approved fixtures: match count, loss totals, graph acyclicity, no athlete in overlapping ready assignments and idempotent replay. They do not replace expected topology and approved placement rules. Single elimination, manual seeding and round robin remain evaluated additions; the MVP selectable format is verified double elimination until their own acceptance suites pass.
