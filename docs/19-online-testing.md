# Online tournament and account testing

Application: [Arm Wrestling Hub](https://arm-wrestling-hub.onrender.com). Release: [v0.5.1](https://github.com/OR-Apps/arm-wrestling-hub/releases/tag/v0.5.1). Current registration/release evidence and the detailed walkthrough are in [checkpoint 27](27-tournament-registration-workflow.md); signup policy remains in [26](26-signup-phone-and-email-deferral.md), and full synthetic tournament evidence in [25](25-puller-profiles-and-tournament-acceptance.md). Sample provenance remains in [23](23-roadmap-and-samples.md), tournament operations in [20](20-tournament-implementation.md), and initial connection history in [18](18-hosted-connection-checkpoint.md).

## Administrator access

Use the hosted administrator email and generated password saved only in ignored `.local/admin-logins-hosted.md` on the original development computer. Local passwords in `admin-logins-local.md` belong to the separate local database. Never copy either password file into GitHub, screenshots, issues or this guide.

Both requested hosted administrators are provisioned with owner-supplied real emails and full platform access. Both hosted sign-ins have passed browser verification. The first administrator owns Ozark Mountain Arm Wrestling. Ben's former local placeholder email has also been replaced with explicit approval, preserving his local password and grants. Local and hosted passwords remain separate.

## First walkthrough

1. Open the public site and confirm the dark appearance and Promoter terminology.
2. Sign in with the hosted administrator account. Open the dashboard and Administration; confirm Ozark Mountain Arm Wrestling appears.
3. Open **Tournaments → Create tournament**. Choose the promoter, name/date/time zone/venue and visibility. Administrators can select any promoter; owners/admins create for their own promoter. Administrative changes require a reason. Starter classes are optional and created once for both arms; review explicit age/weight/category rules and add Women's/custom classes as needed.
4. Use the **Registration desk** to review settings/classes, enter a change reason and choose **Publish & open registration**. At least one active class and an unexpired configured deadline are required. Private events use **Open staff registration** and stay private. For a published public/unlisted event, choose **Share registration link & QR**: copy/share the link, download PNG/SVG, or print the flyer. Draft/private events do not expose a flyer.
5. Open the shared link in another browser or phone. Sign in to register; the selected event is retained. Choose classes/arms, provide configured eligibility/guardian/waiver information and review confirmed versus waitlist status. For staff entry, use **Manage entrants → Existing account**, search an eligible active account name and explicitly select it; contacts remain private. Use **Walk-in / guest** for someone without an account. Stable account-linked entries appear under **My registrations**; a private event shows only that entrant's summary. Equal names never merge or claim accounts. Closing/reopening requires a reviewed reason; see [guide 27](27-tournament-registration-workflow.md).
6. Enter at least two competitors in the same class/arm. In **Bracket management**, select that class and start its draw. Review separate winners/losers lanes, use the match list/path highlight and follow placements/loss counts. A losers-side grand-final win requires the reset final before completion. Active draws freeze roster edits; cancel/reset/correction are distinct audited actions.
7. Use **Announcer & tables** to configure 1–20 tables, review current/upcoming matches, start/score, or assign manually. The server prevents calling one person to multiple tables across arms/classes. Open the public live/results views in another browser to see committed updates. Connectivity loss disables writes until reconnected; stale updates require review rather than automatic resubmission.
8. Open **Users & roles** to manage account activation, platform access and promoter memberships. Assign event directors/scorekeepers in tournament staff settings. Recent sign-in is required for sensitive administrator changes. Preserve another active administrator and transfer sole promoter ownership before deactivating an owner.
9. To test support, choose an active **non-administrator** in Users & roles, enter a reason and start support. The banner identifies the selected user and real administrator; actions use that user's permissions and expire after 15 minutes. Use **End support session** to return. Admin targets (including the other full administrator), nested sessions and account-security/platform-role edits are intentionally unavailable. Both actors appear in audit history. Expired/revoked support must be explicitly ended.
10. Sign out and confirm private pages require sign-in again. Deactivation permanently invalidates older application sessions; restoration requires fresh sign-in.

Registration requires email and password; private contact phone is optional with a phone-country selector defaulting to United States (+1). Signup email confirmation is deferred, so new accounts sign in immediately without inbox validation. Configure and validate a real Supabase email sender before relying on recovery delivery or restoring verification. Social providers remain disabled until their actual provider setup is completed. Use deliberate test data; actions are real and audited. [Checkpoint 26](26-signup-phone-and-email-deferral.md) records current rollout evidence.

## What this version covers

Accounts and promoter administration plus tournaments, structured divisions, self/assisted registration, waitlists/cancellation, links/QR/flyers, fixed double elimination, corrections/history, tables/live views, CSV/JSON exports and action-enabled support. The operator importer preserves synthetic-tested fixed/wave SQLite history; see [21](21-tournament-api-and-import.md). Local regression matches 132 frozen Python graph scenarios, with real SQL/concurrency/privacy and browser checks. MFA remains deferred.

Before using this for a live tournament, complete a real customer backup reconciliation and event-day/restore/load rehearsal. Optional provider sign-in, invitation delivery/accountless claims, other formats, typed federation-specific forfeit/DQ policies and billing remain tracked expansion work. No IFA certification or unconfigured email/provider delivery is claimed.

## Release operation

Changes go through feature branches, PRs and checks. A published matching versioned GitHub Release reruns checks, deploys the exact tag commit, and verifies database/Auth readiness plus version/commit at `/api/ready`. Render Auto-Deploy stays Off. The hook is a GitHub repository secret named `RENDER_DEPLOY_HOOK`; the public service URL is a variable on the `production` environment. Branch pushes and documentation merges do not update production. Keep existing version tags immutable.


## Roadmap and reference samples

Open **Roadmap** to browse milestones, filter statuses and see deferred features. Administrators can choose **Manage roadmap** to add/edit tracking items and control their public visibility; changes require a reason. Private items stay hidden from ordinary visitors.

Open **Tournaments → Browse sample events** for 292 read-only sample event summaries, or **Pullers → Reference samples** for 113 sample pullers. Promoters includes 28 clearly labeled sample profiles plus Ozark. These samples create no login accounts, rosters or results. Follow emails remain in Backlog; no new opt-ins or delivery run. Both raw source folders remain excluded from Git.

## Puller profiles, challenges and promoters

1. Open **My profile**. Set your public name, nickname, state/country, biography, portrait and social links. Your private account contact details stay separate. New profiles are private until you explicitly publish them; the administrator profiles have not been published for you.
2. Open **Pullers** for published community profiles. Select a name in the directory, a tournament roster, bracket, table display or results to view its profile. Walk-ins have event-only summaries; reference samples have separate labeled summaries and cannot receive challenges. Equal names never claim accounts automatically.
3. Publish two confirmed test accounts and allow challenges on each profile. From one profile choose **Request supermatch**, select Left or Right and send a message. The recipient uses **Challenges → Received** to accept or decline. The sender can cancel a pending request; either party can withdraw an accepted request. Messages stay private to the parties. Accepted challenges are not played results; scheduling/scoring are future work.
4. From **My profile**, request affiliation with a public promoter. Its owner/admin or a platform administrator reviews it in the promoter workspace. Approved affiliations appear publicly only while both profiles are public. Affiliation grants no tournament-management or staff permissions. You can withdraw it.
5. To create a promoter, use the existing promoter application flow. Administrator approval creates an owner membership and a private draft promoter profile for its owner to complete and publish. Public athlete affiliation and promoter staff membership remain separate.

The release end-to-end walkthrough exercised event creation, self/walk-in registration, both arms, winners/losers rounds, a reset final, finalized placements, completed lifecycle and anonymous results/profile navigation against synthetic local/CI data. Its online release smokes were read-only. The owner subsequently authorized a full hosted DEMO, which now has five competitors, ten entries, seventeen played matches and finalized results in both arms. [Guide 28](28-render-tournament-rehearsal.md) links the retained unlisted event and evidence; no new Auth accounts were created. Physical event-day, backup/restore and load rehearsals remain outstanding.
