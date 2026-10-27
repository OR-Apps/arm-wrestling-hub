---
name: armwrestling-tournament-ux
description: Design or revise Arm Wrestling Hub mobile registration, bracket and table displays, promoter workspaces, correction reviews or shared-device flows with clear competition state and reliable event-day interaction.
---

# Arm Wrestling tournament UX

Design for an athlete on a phone and a promoter operating an event under time pressure. Use `frontend-design` for visual changes, `web-design-guidelines` for an accessibility review, and the React/composition skills when changing components. These skills supplement the current product decisions; they do not require a redesign for a small task.

## Ground the change

Read `AGENTS.md`, `docs/19-online-testing.md` and the relevant current checkpoints 20, 21 and 23. `docs/12-ui-and-design-system.md` and `docs/design-preview/` are references, not proof of implemented behavior. Inspect the affected screen and component before proposing a replacement.

Keep dark mode as the default and light mode usable. Preserve Promoter terminology, Ozark Mountain Arm Wrestling demo naming, email/password access and private contact-only phone numbers. Optional social providers stay honestly disabled until configured. Follow emails and MFA remain deferred; a UX change must not activate their controls or worker.

## Make competition state understandable

- Mobile registration retains the selected tournament through sign-in and lets athletes distinguish class, arm, eligibility and confirmed versus waitlisted outcomes. Equal names are not interchangeable identities. Show actionable field/server errors and a clear submitted/pending state; avoid duplicate submission and false confirmation after uncertain delivery.
- Staff views distinguish registration, bracket management, announcer/tables and public live/results tasks. Keep table number, current/on-deck athletes, arm/class and command outcome legible under event-day conditions. Display the pending reset final accurately rather than declaring completion early.
- A correction preview identifies affected descendants, reason and consequences before the command. Keep undo, reset and cancel distinct; rely on server permission/revision checks even when buttons are hidden or disabled.
- Lost connectivity retains the last committed display with a visible stale/offline state and disabled writes. Reconnection refreshes state; stale revisions require review. Never queue or silently replay scores in the browser.
- Shared-device and support views expose the effective identity, persistent support banner and explicit exit. Test stale tabs and expiry for changes to these flows. Do not store credentials/session tokens in localStorage or display private contact details on public screens.
- Reference events/pullers/promoters keep clear sample labels and remain separate from operational registration/results. QR links and print flyers contain public event information only; preserve first-party QR encoding and independent decoding checks.

## Verify the experience

Use the existing TypeScript Playwright configuration and synthetic local fixtures. Wait for visible state or specific responses, not global `networkidle`; polling screens may continue requesting data. Keep traces, HAR and video off; browser screenshots remain ignored/private.

For the changed flow inspect desktop, a 430px phone layout and a narrower phone where the layout warrants it. Check touch targets, visible focus, keyboard access, labels/error association, contrast, reduced motion and status communication beyond color. Include applicable loading, empty, failure and reconnect states; use print/QR checks when changing sharing.

Report actual browser/visual checks and unresolved usability limits. An automated pass alone does not prove event-day acceptance or accessibility conformance.
