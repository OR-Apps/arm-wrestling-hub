# Online account foundation testing

Application: https://arm-wrestling-hub.onrender.com . Release: [v0.1.1](https://github.com/OR-Apps/arm-wrestling-hub/releases/tag/v0.1.1). Deployment evidence is recorded in [the connection checkpoint](18-hosted-connection-checkpoint.md).

## Administrator access

Use the hosted administrator email and generated password saved only in ignored `.local/admin-logins-hosted.md` on the original development computer. Local passwords in `admin-logins-local.md` belong to the separate local database. Never copy either password file into GitHub, screenshots, issues or this guide.

Both requested hosted administrators are provisioned with owner-supplied real emails and full platform access. Both hosted sign-ins have passed browser verification. The first administrator owns Ozark Mountain Arm Wrestling. Ben's former local placeholder email has also been replaced with explicit approval, preserving his local password and grants. Local and hosted passwords remain separate.

## First walkthrough

1. Open the public site and confirm the dark appearance and Promoter terminology.
2. Sign in with the hosted administrator account. Open the dashboard and Administration; confirm Ozark Mountain Arm Wrestling appears.
3. Review the profile and promoter screens. Promoter approvals and suspension/restoration require a reason and create audit history. Use deliberate test data when exercising changes.
4. Sign out and confirm private pages require sign-in again.
5. For normal account onboarding, configure and validate a real Supabase email sender before relying on signup confirmation or recovery delivery to external users. Registration collects email, password and private contact phone; sign-in uses email and password. Social providers remain disabled until their actual provider setup is completed.

## What this version covers

Accounts, private profiles, promoter applications, platform review, promoter suspension/restoration and audit history. This is the account/admin foundation; event registration, sharing links/QR, double-elimination brackets, scoring and full legacy parity are subsequent milestones. MFA remains deferred.

## Release operation

Changes go through feature branches, PRs and checks. A published matching versioned GitHub Release reruns checks, deploys the exact tag commit, and verifies database/Auth readiness plus version/commit at `/api/ready`. Render Auto-Deploy stays Off. The hook is a GitHub repository secret named `RENDER_DEPLOY_HOOK`; the public service URL is a variable on the `production` environment. Branch pushes and documentation merges do not update production. Keep existing version tags immutable.
