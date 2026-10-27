# Project continuation guide

Read `docs/16-implementation-log.md`, `docs/17-release-and-render.md` and `saas/README.md` before continuing. Inspect Git status and recent commits first; these records preserve requirements across chats.

- The working application is in `saas/`; original Flask and reference source directories must stay unchanged and ignored.
- Use pinned Node 24.22.1. The original Windows workspace has a checksum-verified portable runtime in ignored `.tools/node-v24.22.1-win-x64/`.
- Add explanatory purpose/security comments to new code. JSON cannot contain comments; explain it in the relevant Markdown documentation.
- Never stage `.local/`, `.env.local`, credentials, runtime databases, browser profiles or `.tools/`. Run `node saas/scripts/scan-secrets.mjs` from the root before committing. Never print credential file contents.
- Use feature/fix branches, PRs and applicable checks. Production deployment happens only when a matching versioned GitHub Release is published, not from ordinary branch pushes. Existing Render Auto-Deploy is confirmed Off.
- GitHub's Free plan rejected private main-branch protection. The `production` environment is restricted to `v*` tags; do not claim required branch reviews are enforced.
- Hosted Supabase project `damxnimmxoamakghmazm` is connected to the existing Render service. Published `v0.1.1` is verified live with exact-commit readiness and hosted administrator browser checks. Read `docs/18-hosted-connection-checkpoint.md` and `docs/19-online-testing.md` for actual state/limits. Never deploy local keys or assume hosted credentials; a draft release is not a completed deployment.
- Both requested administrators are provisioned locally and on the hosted project using owner-supplied real email addresses. Ben's former local placeholder was replaced with explicit approval; his local password and grants were preserved. Credentials remain only in ignored files. Never infer identity or email from a social profile.
- Apply additive migrations as an operator. Never edit an applied migration or use owner/service credentials for ordinary app queries. Integration tests refuse remote data services.
- Keep dark mode as default, the Ozark Mountain Arm Wrestling demo name, email/password login, private contact-only phone numbers and optional social buttons first. MFA is deferred.
- Product copy uses **Promoter / Promoters**, including navigation, headings, form labels and messages. Internal organization identifiers remain compatible.
- Released v0.2.0 is verified live at exact commit `527f91f51f64faa5006846cdbbd12c4b5bc287b3`, adding tournament/registration/bracket/table/share/QR/user-management/support modules. Nine tournament migrations are applied locally/hosted; do not reapply or edit them. Read `docs/20-tournament-implementation.md` and `docs/21-tournament-api-and-import.md` for exact validation and remaining real-data/event-day acceptance gates. Never claim IFA certification or a tested live-data cutover.
- Update the implementation log with material changes, exact validation, limits and the next milestone. Keep secrets out of those records.
