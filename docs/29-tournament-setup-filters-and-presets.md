# Tournament setup, visible filters and registration review

Requested 28 October 2026. Branch `feat/tournament-setup-and-filters`, candidate v0.6.0. Production remains v0.5.1 with 18 migrations and the retained completed hosted DEMO in guide 28. No existing event/draw or applied migration may be edited to fit new defaults.

## Accepted request

- Replace user-facing Category terminology with Division. Default competitive groups: **Pro/Open, Masters, Woman, Youth, Amateur**, with Semi-Pro presets and custom groups/classes also available. Compatible internal legacy category fields retain their existing eligibility meanings; a new explicit competitive division label must separate group identity from sex/skill eligibility.
- Visible Arm / Division / Weight pill filters, followed by visible class/bracket choices; remove the Class and arm dropdown on staff and public bracket views. Use the same filter vocabulary on a flat, complete registration review list with name search, registration/waitlist and check-in states. No private contact, birth date or measured weight is exposed publicly.
- Presets selectable during creation and later class setup: 154/176/198/220/242/+;155/172/190/210/230/+; detailed Pro/Open and Amateur 154/165/176/187/198/220/242/+; Semi-Pro 165/176/198/242/+; Masters 198/+ or 165/198/+ with age 40+; Woman 143/+; Youth/custom weight/age rules configurable. Use real enforced numeric bounds, preview all resulting arms/classes and preserve custom editing. Do not seed defaults again on rename/open.
- Simplify creation into event details, divisions/presets, schedule/rules and review. Event-local time zone applies to prior-day weigh-ins, tournament-day registration/weigh-in, supermatches and tournament blocks. Editable descriptive tournament rules are separate from a legal waiver and do not silently change the double-elimination engine.
- First/second/third placement styling: gold/silver/bronze in bracket placements and summaries, retaining light/dark accessibility.
- Explicit reshuffle before the first match starts or is scored, with reason/revision/idempotency/audit safeguards. Preserve the previous draw/version; never silently randomize a scored bracket or reuse reset-original-draw semantics. Reject reshuffle after any immutable match-start/score history, including after undo.

## Design and implementation direction

Keep the approved slate canvas/surfaces and violet controls, current typography and dark default. Make the three filter rows the distinctive navigation element: labeled wrapping pill buttons, clear active/disabled states, no horizontal page overflow, keyboard focus and persistent URL state. A separate row selects actual matching weight classes and shows entry/bracket state. The registration review list uses one row per class entry so both arms are explicit, offers All filters and preserves stable profile links. Staff registration/add walk-in remains accessible beside that review flow.

Maintain restricted app_runtime queries, current actor/support checks, immutable original sources/migrations and private raw-data exclusions. The new CLI-generated migration is `20261028052604_tournament_setup_divisions_rules_agenda.sql`, moved into authoritative `saas/db/migrations/` before authoring and now applied locally. Additive columns/projections preserve private own-registration visibility. Existing clients omitting new rules/schedule/division fields do not erase configured values. The legacy 132 frozen graph cases and registration/concurrency protections remain unchanged.

## Owner clarification

The owner clarified that each class is named by its **upper limit**: 176 means 166–176 in whole-pound notation, followed by 177–187. Correct the supplied overlaps accordingly. Presets display those whole-pound ranges while preserving the existing exact-weight, exclusive-lower/inclusive-upper eligibility rule, with no rounding or fractional-weight gaps. Youth ages are explicitly **promoter-configured**. Masters 40+ is explicitly supplied. No unanswered product decision gates this implementation.

## Verification/release checkpoint

Implementation and tests are in progress. No hosted schema, app version, credential, role, retained DEMO or production deployment has changed. Record exact local tests, UI screenshots, security/credential checks, PR/release and hosted outcomes here before claiming v0.6.0 is live. Follow emails, MFA, signup verification, supermatch scoring/scheduling, real-event/restore/load gates remain outside this increment.

Local checkpoint: package 0.6.0 builds successfully. The generated additive migration is applied locally and immutable, bringing the local ledger to 19; hosted remains 18. It adds a competitive division label with compatible old-insert derivation, rules/schedule columns, permission-scoped setup/public-roster projection and an immutable-history competition-start guard. No existing private/public snapshot function, browser grant or old migration was rewritten. Existing clients omitting new metadata preserve it.

New setup database suite passes 14 scenarios, including real preset eligibility, metadata preservation/clearing, conflicting batch rollback, cross-promoter and forged-admin denial, old-import compatibility, consented confirmed public roster without waitlist/check-in/entry IDs, retained/different/idempotent reshuffles, irreversible table-start/score/undo guards, private own-entry scope and function grants/search paths. Combined database acceptance passes **119 checks plus historical imports**. Unit acceptance passes **199 cases**, including 132 frozen Flask graph scenarios and the generated implemented setup API drift check. All **19 browser flows** pass against the production build, including the full new setup/registration/reshuffle/results flow and retained support-session expiry/stale-tab/user-administration checks. Types, lint, formatting and local SQL lint pass. Desktop, light mode, 430px and 320px layouts were inspected; private screenshots remain ignored. Hosted rollout is pending.

## Owner walkthrough

1. Open Tournaments → Create tournament. Complete event details, then choose divisions, preset sets and arms. The preview lists every resulting class; deselect presets if building everything manually.
2. Add prior-day and tournament-day schedule blocks, enter tournament rules, review and create the draft. Sample times are an editable convenience, not an enforced event timetable.
3. Review Divisions & classes. Add custom groups/classes or edit eligibility, age limits, capacity and weights. Set Youth ages explicitly. Existing events retain their original classes and bounds; applying presets skips identical classes and rejects conflicting ones atomically.
4. Publish & open registration. Share the registration link, QR or print flyer. Add existing accounts or walk-ins from Registration; check confirmations versus waitlists.
5. Open Entrants for one row per class entry. Filter Arm, Division and Weight, search names and review check-in. Public viewers see only confirmed entrants who consented to public display. Staff can open entry management for corrections.
6. Open Bracket management, use the visible filters, then choose the class. Generate its draw with at least two confirmed entrants. Before any match starts or is scored, an authorized operator can review a reason and reshuffle; the prior draw stays in history. Starting any match locks reshuffling across the event, even after undo.
7. Run tables and both bracket sides as before. Finalized placements display gold, silver and bronze; the conditional reset final still applies. Review public results and Entrants on a phone.

## API and export compatibility

`saas/api/event-setup.openapi.json` is a generated OpenAPI 3.1 slice of implemented creation/configuration, class-preset and reshuffle commands, derived from runtime schemas by `saas/scripts/event-setup-openapi.ts`. JSON has no inline comments; this paragraph explains its purpose. Regenerate with pinned Node/tsx and retain the drift test. New fields are optional for older clients. Internal category identifiers remain compatibility fields, while customer-facing copy uses Division or the more precise eligibility declaration/restriction.

CSV exports now distinguish **Division, Arm, Weight class and Class**, alongside participant ID, competitor, status and checked-in/weighed-in flags. Measured weight and private contacts remain excluded, formula escaping is retained, and exports remain authorized/audited private downloads. Consumers of the earlier combined class column should use the new headings.
