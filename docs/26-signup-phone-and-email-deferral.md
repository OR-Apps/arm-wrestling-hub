# Signup phone controls and deferred email verification

Requested 27 October 2026. Work branch `fix/signup-contact-and-confirmation`, candidate v0.4.1. Latest verified production remains v0.4.0 until a published tagged release and terminal deployment verification are recorded here.

## Owner decisions and implementation

The signup phone is optional. Its native country-code dropdown defaults to United States (+1), separate from the public profile country. Users can enter a national number or paste a complete international number. A pinned `libphonenumber-js` 1.13.15 dependency supplies maintained country codes and prefix handling; no new framework or infrastructure is introduced. The minimum metadata build checks possible length and normalizes E.164; it does not prove ownership or that a number is active/mobile. The server still bounds/validates any supplied international contact. An empty/omitted phone creates no contact row and never blocks account creation. A new phone-free account can save its private profile; blank edits preserve an existing saved contact.

Email/password signup now returns the signed-in destination when Supabase supplies a real session. Only that authenticated active user's optional contact is collected. Duplicate-account responses cannot overwrite contacts, issue an application redirect or grant authority. Origin checks, throttling, strong passwords, HttpOnly cookies, support restrictions, current activation/session checks and RBAC remain enforced. Phone numbers stay private contact details, never login identifiers or public profile data.

Owner explicitly deferred signup email verification. Local `auth.email.enable_confirmations=false`; hosted Auth requires its own reviewed setting change. Supabase implicitly marks new emails confirmed when its Confirm Email option is disabled; that flag is not evidence of inbox ownership during this period. Application identity checks remain intact. Existing passwords/roles are preserved. Recovery emails and confirmation of email-address changes remain separate. No follow-email worker is started.

Added a future Roadmap item **Signup email verification** covering delivery, resend/recovery and a policy for accounts created during deferral. Restoring the toggle later cannot establish ownership of those older addresses automatically. Follow emails, MFA and supermatch scheduling/scoring stay deferred.

## Configuration scope and validation

The installed Supabase CLI supports a declaration-only `config diff/push` overlay. An ignored operator overlay declares only `[auth.email] enable_confirmations=false`. Its read-only hosted diff confirms exactly one declared update: confirmation true → false. Remote-only URL, redirect, MFA, pooler and storage settings are not declared and must stay unchanged. Never push the full local configuration into hosted Supabase. No database migration is required; all 17 applied migrations remain immutable.

Local validation passes **183 unit cases**, **86 PostgreSQL checks** plus historical import reconciliation, and **15 browser flows**. New coverage exercises no-phone immediate signup with no confirmation message, optional-contact profile saving, national-prefix conversion, international signup/return destination, sign-out/password sign-in and duplicate-account contact protection. Existing recovery, role/support, challenge, affiliation and full both-arm tournament flows pass. Build/types/lint/format pass; dark mobile signup was visually reviewed. An initially failing test exposed shared calling codes for UK territories; the parser now uses maintained possible-country metadata without losing the pasted international prefix. An unreadable/unknown-country number keeps its full input rather than silently dropping its code.

Local services were restarted using the normal backup-preserving stop/start flow; the rebuilt app runs on port 3000. No applied migration, role/grant, real administrator password or raw source was changed. Final hosted setting/release evidence will be recorded below. Use synthetic local signup data for mutation tests; do not create fake hosted users or reset real administrator credentials just to repeat setup.

References: [Supabase Confirm Email behavior](https://supabase.com/docs/guides/auth/general-configuration), [phone parsing and metadata](https://github.com/catamphetamine/libphonenumber-js#readme). Installed Next.js 16.4.3 Route Handler/cookies documentation and the current Supabase changelog were reviewed before implementation.
