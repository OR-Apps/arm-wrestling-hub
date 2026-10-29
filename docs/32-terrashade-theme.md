# TerraShade-inspired application theme

Requested 28 October 2026 from the owner’s [Antaeus](https://terrashade.onrender.com/antaeus) and [Quad](https://terrashade.onrender.com/quad) references. Released **v0.8.0** adapts their navy surfaces, cyan/violet accents, subtle panel borders, rounded controls and compact typography to Arm Wrestling Hub. The exact tagged commit is live on Render. This supersedes the initial purple palette in guide 12; the earlier reference preview remains historical.

## Shared visual system

The existing application shell, forms, public directories, Roadmap, tournament registration, visible filters, tabs and bracket controls share the updated tokens in `saas/src/app/globals.css`. Primary actions use a cyan-to-violet gradient with dark readable text; selected navigation and tournament tabs use a quieter tint and border. Visible text, pressed/current state and focus indicators accompany color. Cards retain their established layout with less visual weight. Gold/silver/bronze medals, winner tracing, success/warning/error colors and social provider identity remain distinct from the decorative accent.

| Role | Default dark | Optional light |
|---|---|---|
| Page | `#0b1220` | `#f3f6fb` |
| Panel | `#101827` | `#ffffff` |
| Secondary surface | `#0e1728` | `#edf2f8` |
| Text | `#e6edf6` | `#142238` |
| Secondary text | `#a0afc3` | `#4c5f78` |
| Accent | `#22d3ee` | `#08778b` |
| Violet | `#a78bfa` | `#7150b5` |
| Primary action | Cyan / blue / violet gradient, dark text | Pale cyan / blue / violet gradient, dark text |

Dark appearance remains the default. The existing saved light preference and theme toggle still work. Inter 4.1 is self-hosted through installed Next.js local-font handling, with preload, swap and a system fallback. No Google Fonts request is needed by either build or visitor. The unmodified official font is pinned to source commit `e3a3d4c57d5ecc01453a575621882a384c1995a3`; the full SIL Open Font License and SHA-256 provenance remain in [the font directory](../saas/src/app/fonts/README.md). No package dependency or new framework was added; package/lock JSON changed only for the application version and cannot contain code comments.

## Navigation and interaction

The server still chooses which links an actor may receive. A small Client Component adds only current-destination presentation with `usePathname`, native links and `aria-current`. Public tournament URLs highlight Tournaments; public promoter URLs highlight Promoters. It receives only a destination and rendered children, not an account or authorization object. Current styling never grants access.

Phone navigation scrolls horizontally within its own fixed bar so all destinations remain reachable at 320px, including administrator tools. Direct links keep the current destination in view with an immediate scroll; focus is not moved. Existing native links preserve keyboard access, back/forward and open-in-new-tab behavior. Forms use 16px text on phones to avoid forced input zoom, with existing readiness/POST handling intact. Primary buttons, tabs and filter pills keep 44px touch targets. Compact bracket geometry and operational rules remain unchanged.

No Auth, API, database, migration, account, tournament, registration, score, permission or notification behavior was changed. The ledger remains 22 immutable migrations. Follow emails/MFA/signup confirmation remain deferred, and pending signup plus retained hosted DEMO records are outside this visual task.

## Verification and rollout

Checks pass production build, types, lint/format, 206 unit cases including 132 frozen Flask graphs, 134 existing database checks plus historical imports and all 21 browser flows. The new browser journey verifies first-party font requests, dark default, saved light appearance, active navigation through real links, direct phone links, reduced-motion operation and no page overflow at 430/320px. Sampled main/secondary text and every primary-gradient stop exceed 4.5:1 in both themes: dark body 15.88, secondary 8.39, action minimum 6.54; light body 14.73, secondary 6.03, action minimum 8.78. These are measured sampled checks, not a claim of complete accessibility certification.

Desktop, 430px and 320px visual reviews cover landing, signup, promoters, pullers, Roadmap, discovery, staff dashboard, brackets and unsaved setup; screenshots stay ignored under `.local/`. Both dark and light bracket views were inspected. Publication, both-arm registration/brackets/results, recoverable cleanup, private profiles, administrator support and all earlier browser flows pass. Linux/Windows PR and published-tag release checks pass. [Generated accessibility evidence](evidence/theme-accessibility-results.json) contains only numeric checks and flags; JSON cannot contain explanatory comments.

PR 36 passed Linux/Windows workflow `40809728472` at head `ab246a76ce67a676061d9d1e6c9a2018cb31d2c8` and merged at `6837be9788d197c09ce6cd9b9b995bd78c8aa1c5`. The separately merged architecture-map documentation from PR 35 is preserved. Published immutable **v0.8.0** passed release workflow `40810400863` and became live as Render deployment `dep-dbhbjr08v5cc73819gg0` at **03:15:10 UTC on 29 October 2026**. Both local and hosted readiness report version 0.8.0 and the exact release SHA. Auto-Deploy is verified Off. No hosted schema operation, environment/credential change or migration edit was needed; the 22 existing migrations remain.

Both existing administrators passed dark default, current navigation, public browse, tournament status/bracket filters, saved light appearance, unsaved setup and 1440/430/320px layouts. The app delivered its bundled font from the first-party origin. Anonymous landing/directories/Roadmap/signup and the optional US-default phone controls pass. Existing read-only session/admin/privacy smokes passed sequentially for both administrators. An earlier overlapping smoke failed its administrator-authority assertion while another same-account script was running; unchanged checks passed after finishing the overlap and rerunning sequentially. No Auth setting, account or role was changed to resolve it. Run online administrator browser checks sequentially.

A fresh pre-release baseline read through normal signed-in app APIs still matches current hosted tournament statuses, revisions, classes, entry counts and bracket hashes. Current owner activity is preserved; earlier checkpoint draft/count snapshots are history. No hosted tournament, registration, score, profile, private contact, pending signup or permission was mutated for this visual release. Follow emails/MFA/signup confirmation remain deferred. Private scripts/screenshots stay ignored.

[Credential-free release evidence](evidence/terrashade-theme-release-results.json) records exact IDs and aggregate checks; sampled contrast is recorded separately in the existing accessibility JSON. A documentation-only follow-up records this verified checkpoint without moving the release tag. Real-event cutover, complete Flask reconciliation and physical/load/restore rehearsals remain separate gates.
