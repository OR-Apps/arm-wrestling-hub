# Bracket rules and reference review

Updated 26 October 2026. The user requested an AERS-like bracket view, double elimination and the supplied IFA rulebook as the initial rules reference. This updates the design plan and preview; it does not replace the legacy engine or certify a competition ruleset.

## Source identity and verified rule points

The [supplied IFA PDF](https://img1.wsimg.com/blobby/go/cc001070-f441-44c1-983b-b84d3b1e5591/International%20Federation%20of%20Armwrestling%20rules.pdf) is marked **Revision: October 2023**. Its ten physical PDF pages retain inconsistent eleven-page printed labels. The exact [downloaded source](evidence/references/ifa-user-rules.pdf) is preserved; no claim is made that it is the latest federation revision.

Section 3.1.1 specifies randomized double elimination and two losses for elimination. Section 3.2.7 limits repeat opponents to placement situations. Section 3.2.2 gives 60 seconds to report after a call, with a match loss for lateness. Section 3.2.10 defines a protest window before the next match. Section 3.3.9 retains injured entrants in the two-loss structure. Section 6 describes two warnings becoming a foul and two fouls a loss; other rule-specific exceptions still matter. These are source summaries, not referee or medical advice.

The federation-hosted [older rulebook](https://armsportfederation.com/wp-content/uploads/2022/02/ifa-rules-february-2022.pdf) was also found, but it has different revision labeling. It is not silently substituted for the user's selected document. A production ruleset needs an exact source/version, organizer confirmation and documented deviations.

## Visual references

The rendered [AERS Arizona State Fair event](https://www.aersarm.com/tournament/2026-10-24-2026-arizona-state-fair-armwrestling-championship) has arm/division/weight filters, top finishers, bracket/list views and separate winners/losers bands by round leading to finals. Its large chart supports horizontal inspection/full screen. The page explicitly identifies reconstruction from match records and warns that some slots are inferred; this is a useful distinction between its historical results presentation and a draw managed live by our app.

The [US Armwrestling results landing page](https://usarmwrestling.com/tournament-results) directs visitors to AERS. The retrieved page did not provide a separate structured bracket to adopt. It remains a discovery reference, not a second verified source of tournament rules.

The design reuses the broad information hierarchy, not AERS source code, branding, athlete records or inferred seed ordering. The preview's athletes are synthetic. Browser reference inspection used public viewing filters only; no login or result submission occurred.

### User-supplied screenshot references

Three images in the project `bracket-screenshots/` directory were visually inspected:

| File | Design detail adopted |
|---|---|
| `Screenshot 2026-10-26 212032.png` | Compact dark winners/losers lanes, gold winning-athlete bars, subdued opponents and narrow right-angle routing. |
| `Screenshot 2026-10-26 212130.png` | Top finishers with win–loss records, a separate champion strip and chart/list presentation. |
| `Screenshot 2026-10-26 212226.png` | A paper draw with match identifiers, staggered losers-round entry and a placement summary. |

The updated preview uses these visual details with synthetic athletes. Match history, two-loss behavior and conditional reset remain unchanged. Source match labels and placement policies are not inferred as universal rules from a screenshot. The reference files themselves are unmodified.

## Adopted application decisions

- **Default to dark appearance**, with the existing purple palette and an explicit light toggle. The first demo organization is **Ozark Mountain Arm Wrestling**; organization and tournament names remain distinct.
- Show separate **Winners Bracket** and **Losers Bracket** lanes. Round columns lead to a shared grand final and a conditional reset node, matching the broad upper/lower organization of the AERS chart.
- Keep hand/division context visible. Use stable match IDs, readable athlete names, completed/next/conditional states and route highlighting. First-loss paths can be shown explicitly without overwhelming the default chart.
- Offer a match-list alternative, keyboard-accessible horizontal scroll and full screen. Large fields must not widen the entire mobile page.
- Show final standings only after the required final path resolves. A pending reset is not a completed division; a reset not required is not an unplayed outstanding obligation.
- Use the saved draw and graph as truth. Historical imports lacking full slots carry explicit provenance/uncertainty; do not reconstruct a confident live draw by sorting result timestamps or guessing seeds.

Conditional final reset is the application's existing behavior and the proposed way to maintain the undefeated finalist's two-loss protection. This is a design inference from the elimination structure, not a claim that the supplied text prescribes our particular graph numbering or screen layout.

## Preview fixture and behavior

The [interactive bracket](design-preview/index.html#brackets) uses eight entrants with seven winners-side matches, six losers-side matches, a grand final and a conditional reset. It can display a pending final, a required reset, completion without reset and completion after reset. The fixture's route references, played-match counts and elimination losses are checked for all four scenarios.

This verifies the visual example's internal consistency only. The production engine, seeded draw persistence, byes, scoring transactions, complex corrections, eligibility and federation-wide rule compliance remain implementation work. Existing 132 legacy simulations retain their original scope and are not relabeled as IFA certification.

## Engineering requirements before an IFA-compatible release

1. Capture a named ruleset version with source hash/reference and explicit event overrides. Preserve other promoter-defined rulesets; choosing this reference does not globally hard-code all events to one federation.
2. Add independently approved graph fixtures and a rematch/placement validator. The legacy algorithm's comment about reducing rematches is not a proof that every IFA placing restriction is met. Resolve the definition of placement matches with the organizer before accepting topology.
3. Keep tournament losses separate from within-match warnings/fouls. Referee-recorded administrative outcomes must preserve both athlete identities, graph history, attribution and correction rights. Do not infer every possible outcome from a single counter rule.
4. Treat table calling, no-show review, protests and injury-related withdrawal as distinct permission-checked workflows. A queue preview is not an official call and must not silently start a penalty timer. Do not delete entrants to resolve a no-show or withdrawal.
5. Test both final paths, finalization, byes/odd fields, stale/concurrent commands, corrections after downstream play and forfeits/withdrawals under the selected rules. Tests must cover rematches under each approved placing policy, not just two-loss counts.
6. Retain full legacy parity: class/arm registration, byes, undo with descendant invalidation, cancel/reset, athlete tracing, tables/announcer and public display. New visual layout must not remove operator controls.

The exact no-show, protest handling, placing definitions and exceptional outcome policies need organizer confirmation before their production commands are enabled. This does not block the current UI change or the identity/organization foundation milestone.
