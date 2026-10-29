# Full hosted tournament rehearsal

Owner requested an actual Render workflow test on 27 October 2026, superseding the earlier restriction to read-only hosted smoke checks for this explicitly identified DEMO. Completed on the existing v0.5.1 service at exact commit `9b6f67913d731919aa085e1d5d5f69a8c12bb699`; no application change or deployment was needed.

The retained event is **DEMO — Render Full Tournament — 90a1af57**, ID `e0e40343-a5b7-44c8-bf1e-2a38fc713f67`, under Ozark Mountain Arm Wrestling. It is **unlisted**, has an explicit simulated-results description and online DEMO venue, and is excluded from public tournament discovery. Anyone with its link can review the results. Account entries use DEMO aliases; scores, check-in and weigh-in flags are simulated. No real weights, birth dates, guardian data or sporting waiver were collected or fabricated.

- [Review final results](https://arm-wrestling-hub.onrender.com/t/e0e40343-a5b7-44c8-bf1e-2a38fc713f67/results).
- [Administrator workspace](https://arm-wrestling-hub.onrender.com/tournaments/e0e40343-a5b7-44c8-bf1e-2a38fc713f67).
- [Original registration link](https://arm-wrestling-hub.onrender.com/t/e0e40343-a5b7-44c8-bf1e-2a38fc713f67/register), now closed because the tournament is completed.

## What passed online

1. Signed in through the actual browser with the two existing, owner-provided administrator accounts; created one unlisted draft through the normal tournament form. Kept the credentials only in ignored private storage. A browser-runner response-body error during immediate creation navigation was reconciled by a read-only exact-name/visibility lookup; no duplicate event or second creation was issued. This was an automation artifact, not an application failure.
2. Created one Open class for each arm through the Classes screen, then used **Publish & open registration**. Verified both persisted arms and the registration-open state.
3. Used the private-contact-free account picker to select the two known eligible accounts by their opaque profile selections, entered DEMO aliases, and registered both arms. Added three synthetic walk-ins through **Walk-in / guest**, also in both arms. Confirmed five distinct event identities, two account links and ten registered class entries; both accounts show two entries in **My registrations**. No new Auth account, inferred identity claim or role grant was created.
4. Generated the official registration link, downloaded its QR PNG and rendered the printable flyer. Independently decoded the saved PNG back to the exact registration URL.
5. Closed registration through its UI action, entered check-in, set all ten DEMO check-in/weigh-in flags through ordinary authorized commands, and moved the event to running. These flags exercise the workflow without representing a physical weigh-in.
6. Started both double-elimination draws through the UI. Each five-person field is padded to eight positions; winners/losers lanes and byes render correctly. Automatic scheduling used two tables; eighteen committed table snapshots had no duplicate competitor or table assignment. Exercised the **Start match** table button twice.
7. Scored every one of the seventeen matches through the bracket **Match list** buttons. Right had nine matches: its losers-side finalist won the first grand final, requiring and playing the reset final. Left had eight matches: its unbeaten finalist won the first final, leaving its reset final inactive.
8. Independently counted losses from recorded decisions: every non-champion has two; the Right champion has one and Left champion zero. Verified five distinct placements numbered 1–5 per arm, finalized both arms through the UI, and completed the tournament through the lifecycle form. Final revision is 45, and all table calls are clear.
9. Loaded both arms' results anonymously and compared their placement payloads/cards against the authorized committed snapshot. Public responses contain no contact, private eligibility, global account or creator-ID fields. A further scoring attempt on the completed/finalized event returned 409 without changing its revision. Downloaded valid private JSON/CSV exports and checked both finalized brackets/all competitor names.
10. Checked public results at 430px and 320px with no horizontal page overflow. The existing unrelated tournament's revision remained unchanged. The service stayed at the same version/commit throughout; no build/start/environment, schema, user activation, password, role, promoter membership or pending-signup account change was made.

## Simulated placements

| Place | Right arm | Left arm |
|---|---|---|
|1|DEMO Walk-in3|DEMO Account A|
|2|DEMO Account A|DEMO Walk-in1|
|3|DEMO Walk-in2|DEMO Walk-in3|
|4|DEMO Walk-in1|DEMO Walk-in2|
|5|DEMO Account B|DEMO Account B|

The DEMO remains completed and unlisted for owner review, with its account-linked entries and history intact. Its title/description identify every placement as a test result. Nothing was deleted or silently reset. Do not mistake these records for real rankings or genuine competition. No follow-email worker or external message delivery was enabled.

## Evidence and remaining gates

Machine-readable, credential-free evidence: `docs/evidence/hosted-tournament-rehearsal-results.json`. It includes the exact release, event ID, timestamps, 17 simulated match decisions, final placements/losses, checks and private-export fingerprints. Use its explicitly converted America/Chicago timestamp for the local rehearsal time; UTC timestamps retain audit precision.

The resumable operator harness, exact request intents/idempotency keys, private exports and screenshots stay under ignored `.local/`. They must not enter Git. Ordinary application actions used its cookie-authenticated API and restricted runtime; the default integration/browser suites retain their loopback guards. No owner/service database credentials or direct SQL were used to construct results or bypass a denial. No token/cookie trace, HAR or video was captured.

This completes an actual hosted simulated workflow, extending [guide 27](27-tournament-registration-workflow.md)'s earlier read-only release evidence. It does not replace physical event-day operator acceptance, real customer backup/import reconciliation, restore/load/concurrency drills, approved federation-specific forfeit/DQ policies or IFA certification. The app version and published tags remain unchanged.


## Later owner-authorized cleanup

On 28 October 2026 the owner explicitly chose to move this completed DEMO to recoverable Trash. The normal administrator API command preserved completed status, 10 entries and two brackets; revision 45 advanced to46. It no longer appears in active lists and its normal snapshot is hidden. This supersedes earlier instructions to retain it as an active unlisted event; the historical rehearsal evidence above remains unchanged. See [guide 33](33-button-edges-pullers-and-sample-retirement.md). No permanent deletion or change to other tournaments occurred.
