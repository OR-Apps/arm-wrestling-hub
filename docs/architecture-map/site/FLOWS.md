# Arm Wrestling Hub — request & data flow map

> How UI pages, API routes, operator CLIs and release automation reach Supabase Postgres, Supabase Auth and Render (traced at the pinned commit)

Generated reference for 20 flow(s). Every hop links to source at a pinned commit.

## Accounts & sessions — Sign-in and sign-up with email/password  `[audited write / identity-sensitive path]`

A visitor submits the sign-in, sign-up or password-recovery form. Every POST first passes the Origin check; these three endpoints also pass hashed rate limits, and all auth/profile POSTs except sign-out are refused with 403 while a support-session cookie is present. Sign-in and sign-up call Supabase Auth; sign-in then requires the account to resolve to an active app user (otherwise the new session is signed out). Sign-up returns a redirect only when Supabase returns a session immediately (auto-confirmation, the current policy) and then stores an optional private cell number; otherwise it returns a generic 'check your email' message. Recovery only asks Supabase to send a reset email and returns a generic message.

**Entry:** browser form — `POST /api/v1/auth/sign-in · /auth/sign-up · /auth/recover`

**Password flow:** Supabase signInWithPassword / signUp; the browser only ever receives HttpOnly cookies.

**Abuse control:** Rate limits: 100/15 min per source and 12/15 min per account, hashed keys.

| # | component | what happens | source |
|---|---|---|---|
| 0 | **Auth forms (browser)** `React client` | ActionForm / SocialButtons client components POST JSON to /api/v1/auth/*; the server answers with a redirect target or a message (e.g. password recovery). | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/components/forms.tsx#L26) |
| 1 | **proxy.ts** `Next.js proxy` | Matcher-scoped proxy (/dashboard, /profile, /pullers, /challenges, /organizations, /promoters, /roadmap, /admin, /users, /tournaments, /t, /api/v1, /auth; not /, /events, /discover or the sign-in pages). Only when SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY are set and an sb-* cookie is present does it call auth.getUser() to refresh the session cookies and set Cache-Control: private, no-store; otherwise it returns the request unchanged with no cache header. It makes no authorization decision. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/proxy.ts#L5) |
| 2 | **API router** `Next.js route handler` | Single catch-all adapter: account/auth endpoints inline, other resources dispatched to puller/roadmap/promoter/tournament adapters. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/v1/[...path]/route.ts#L31) |
| 3 | **Request guard** `server/http.ts` | requestBody(): requires the Origin header to equal APP_ORIGIN; only when X-Acting-User/X-Support-Session headers are sent (except for support/end and sign-out) checks they still match the current identity; requires application/json and caps the body at 32 KB. authRateLimit() — called only by sign-in, sign-up and recover — consumes hashed per-source and per-account counters. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/http.ts#L11) |
| 4 | **Postgres: audit, receipts & sessions** `Supabase Postgres` | Audit events (the runtime role can only insert and read them), request receipts, hashed rate-limit counters, session validity and support grants. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/db/migrations/0001_foundation.sql#L62) |
| 5 | **Supabase Auth** `Supabase` | Password/OAuth sign-in, sessions, JWT claims, recovery and confirmation. Hosted project in production, local stack in development. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/supabase.ts#L7) |
| 6 | **Identity resolver** `server/identity.ts` | Returns null unless configuration is complete, the Supabase user has a confirmed email, getUser() and the verified JWT claims agree and carry a session_id, an app.users row exists and private.valid_auth_session holds (live session of an active user). If a hub-support cookie is present it resolves a live support grant; otherwise the real identity is used. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/identity.ts#L13) |
| 7 | **withActor transaction** `server/database.ts` | Web-runtime database access: borrows a pooled connection, BEGINs, sets transaction-local actor/reason/real-actor/support/session settings, runs the work and COMMITs or rolls back (inserting a support.access audit row when acting under a support grant). The role is whatever DATABASE_URL supplies; /api/ready checks it is the restricted app_runtime role. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/database.ts#L22) |
| 8 | **Postgres: accounts** `Supabase Postgres` | Profiles, platform-admin flag, private contacts, promoter applications, organizations and memberships (RLS-protected). | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/db/migrations/0001_foundation.sql#L12) |

**Transitions:**

- Auth forms (browser) → proxy.ts — POST /api/v1/auth/sign-in \| sign-up \| recover *(http)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/[screen]/page.tsx#L178)
- proxy.ts → API router — continues to the route; session refreshed first only if an sb-* cookie and Supabase env are present *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/proxy.ts#L14)
- API router → Request guard — requestBody(request) *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/v1/[...path]/route.ts#L37)
- Request guard → Postgres: audit, receipts & sessions — authRateLimit → consume_rate_limit(key, max, 900) *(sql)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/http.ts#L76)
- API router → Supabase Auth — signInWithPassword (sign-in) · signUp (sign-up) · resetPasswordForEmail (recover) *(https ●)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/v1/[...path]/route.ts#L78)
- API router → Identity resolver — currentIdentity() — active-user gate (sign-in, and sign-up when a session is returned) *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/v1/[...path]/route.ts#L84)
- Identity resolver → Supabase Auth — getUser() / getClaims() *(https)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/identity.ts#L16)
- API router → withActor transaction — withIdentity(): store signup contact (only if a session is returned and a cell number was given) *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/v1/[...path]/route.ts#L126)
- withActor transaction → Postgres: accounts — select private.collect_signup_contact($1,$2) *(sql ●)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/v1/[...path]/route.ts#L127)

## Accounts & sessions — Social sign-in and email-link return (PKCE)

Social sign-in starts at the API router, which asks Supabase for a provider URL only if the provider is listed in AUTH_PROVIDERS (otherwise 400); the browser then navigates to that URL. After the provider and Supabase redirect back, /auth/callback exchanges the single-use code for session cookies and redirects to an allow-listed local destination (authDestination); a missing or failed exchange redirects to /sign-in?message=link-expired. Password-recovery links use the same route (and email-confirmation links would, if confirmation were re-enabled).

**Entry:** browser form — `POST /api/v1/auth/social → GET /auth/callback?code=…`

| # | component | what happens | source |
|---|---|---|---|
| 0 | **Auth forms (browser)** `React client` | SocialButtons POSTs the chosen provider and navigates to the returned provider URL. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/components/forms.tsx#L195) |
| 1 | **proxy.ts** `Next.js proxy` | Matched via /api/v1/:path*. Refreshes the session and sets Cache-Control: private, no-store only if SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY are set and an sb-* cookie is present; otherwise the request passes through unchanged with no cache header. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/proxy.ts#L5) |
| 2 | **API router** `Next.js route handler` | Single catch-all adapter: account/auth endpoints inline, other resources dispatched to puller/roadmap/promoter/tournament adapters. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/v1/[...path]/route.ts#L152) |
| 3 | **Supabase Auth** `Supabase` | Builds the provider authorization URL and later exchanges the PKCE code. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/v1/[...path]/route.ts#L159) |
| 4 | **Social identity providers** `OAuth` | Provider consent screen; returns the user to Supabase, which redirects to the app. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/v1/[...path]/route.ts#L154) |
| 5 | **Auth callback route** `Next.js route handler` | Exchanges the single-use PKCE code on the server and redirects to an allow-listed local path (authDestination); when the code is missing or the exchange fails it redirects to /sign-in?message=link-expired. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/auth/callback/route.ts#L14) |
| 6 | **Server-rendered pages** `Next.js App Router` | Browser lands on the validated destination (/dashboard or the hub-return path) after a successful exchange. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/layout.tsx#L19) |
| 7 | **Request guard** `server/http.ts` | requestBody(): requires the Origin header to equal APP_ORIGIN; only when X-Acting-User/X-Support-Session headers are sent (except for support/end and sign-out) checks they still match the current identity; requires application/json and caps the body at 32 KB. authRateLimit() — called only by sign-in, sign-up and recover — consumes hashed per-source and per-account counters. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/http.ts#L11) |

**Transitions:**

- Auth forms (browser) → proxy.ts — POST /api/v1/auth/social {provider} *(http)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/components/forms.tsx#L195)
- proxy.ts → API router — continues to the route; session refreshed first only if an sb-* cookie and Supabase env are present *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/proxy.ts#L14)
- API router → Request guard — requestBody(request) *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/v1/[...path]/route.ts#L37)
- API router → Supabase Auth — signInWithOAuth({provider, redirectTo: /auth/callback}) *(https ●)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/v1/[...path]/route.ts#L159)
- Supabase Auth → Social identity providers — app returns {redirect: provider URL}; the browser navigates to the provider *(https)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/v1/[...path]/route.ts#L168)
- Social identity providers → Auth callback route — provider → Supabase → redirect to /auth/callback?code= *(https)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/auth/callback/route.ts#L11)
- Auth callback route → Supabase Auth — exchangeCodeForSession(code) *(https ●)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/auth/callback/route.ts#L14)
- Auth callback route → Server-rendered pages — redirect to authDestination(next \| hub-return cookie); on failure /sign-in?message=link-expired *(http)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/auth/callback/route.ts#L21)

## Accounts & sessions — Session refresh and identity resolution on every private page  `[audited write / identity-sensitive path]`

Each protected navigation reaches a server component that calls requireIdentity() (or currentIdentity() on public pages). The proxy runs first for matcher paths and refreshes the Supabase session cookies only when SUPABASE_URL/KEY are set and an sb-* cookie is present. Identity is never trusted from a cookie: configuration must be complete, the Supabase user must have a confirmed email, getUser() and the verified JWT claims must agree and carry a session_id, an app.users row must exist, private.valid_auth_session must hold (live session of an active user), and an optional hub-support cookie is resolved server-side to a live support grant.

**Entry:** browser — `GET /dashboard, /tournaments, /t/… (any page with sb-* cookies)`

**Layers:** proxy refresh (conditional) → getUser → getClaims → app.users → valid_auth_session → resolve_support (only with a hub-support cookie)

**Cache policy:** The proxy sets Cache-Control: private, no-store only after it performs a session refresh (sb-* cookie present and Supabase env set); API responses set it themselves via json(); React cache() dedupes identity per request only.

| # | component | what happens | source |
|---|---|---|---|
| 0 | **Signed-in page request (browser)** `Browser` | A navigation to a path covered by the proxy matcher (normally carrying Supabase sb-* session cookies). | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/proxy.ts#L37) |
| 1 | **proxy.ts** `Next.js proxy` | Matcher-scoped proxy (/dashboard, /profile, /pullers, /challenges, /organizations, /promoters, /roadmap, /admin, /users, /tournaments, /t, /api/v1, /auth; not /, /events, /discover or the sign-in pages). Only when SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY are set and an sb-* cookie is present does it call auth.getUser() to refresh the session cookies and set Cache-Control: private, no-store; otherwise it returns the request unchanged with no cache header. It makes no authorization decision. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/proxy.ts#L5) |
| 2 | **Supabase Auth** `Supabase` | Password/OAuth sign-in, sessions, JWT claims, recovery and confirmation. Hosted project in production, local stack in development. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/proxy.ts#L32) |
| 3 | **Server-rendered pages** `Next.js App Router` | Root layout calls currentIdentity() (null for guests); protected pages call requireIdentity(), which redirects to /sign-in when there is no identity. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/layout.tsx#L19) |
| 4 | **Identity resolver** `server/identity.ts` | Returns null unless configuration is complete, the Supabase user has a confirmed email, getUser() and the verified JWT claims agree and carry a session_id, an app.users row exists and private.valid_auth_session holds (live session of an active user). If a hub-support cookie is present it resolves a live support grant; otherwise the real identity is used. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/identity.ts#L13) |
| 5 | **withActor transaction** `server/database.ts` | Web-runtime database access: borrows a pooled connection, BEGINs, sets transaction-local actor/reason/real-actor/support/session settings, runs the work and COMMITs or rolls back (inserting a support.access audit row when acting under a support grant). The role is whatever DATABASE_URL supplies; /api/ready checks it is the restricted app_runtime role. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/database.ts#L22) |
| 6 | **Postgres: accounts** `Supabase Postgres` | app.users supplies display name, platform-admin flag and activation status. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/identity.ts#L21) |
| 7 | **Postgres: audit, receipts & sessions** `Supabase Postgres` | private.valid_auth_session and private.resolve_support check live session validity and any active support grant. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/identity.ts#L31) |

**Transitions:**

- Signed-in page request (browser) → proxy.ts — path matches the proxy matcher *(http)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/proxy.ts#L37)
- proxy.ts → Supabase Auth — auth.getUser() — only if Supabase env is set and an sb-* cookie exists; refreshes tokens, rewrites cookies *(https)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/proxy.ts#L32)
- proxy.ts → Server-rendered pages — NextResponse.next(); only after a refresh does it carry rewritten cookies and Cache-Control: private, no-store *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/proxy.ts#L33)
- Server-rendered pages → Identity resolver — currentIdentity() / requireIdentity() *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/layout.tsx#L19)
- Identity resolver → Supabase Auth — getUser() then getClaims() — must match, session_id required *(https ●)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/identity.ts#L26)
- Identity resolver → withActor transaction — withActor(userId): read profile, validate session, resolve support *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/identity.ts#L18)
- withActor transaction → Postgres: accounts — select … from app.users where id=$1 *(sql)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/identity.ts#L21)
- withActor transaction → Postgres: audit, receipts & sessions — private.valid_auth_session($1,$2) · private.resolve_support($1,$2) (only when a hub-support cookie is present) *(sql)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/identity.ts#L65)

## Accounts & sessions — Administrator support session (acting as a user)  `[audited write / identity-sensitive path]`

A platform administrator whose primary sign-in is within the last 15 minutes (and who is not already in a support session) starts a reason-bound support session for a user; it is refused with 409 if a support cookie already exists. The server stores only the hash of an opaque token bound to the Auth session and sets an HttpOnly cookie; while the cookie is valid, each request resolves the grant live and every transaction run under it also records a support.access audit row. An expired or revoked grant makes the identity null until the session is ended explicitly.

**Entry:** browser form — `POST /api/v1/support/start`

**Re-auth window:** requireRecentAdministrator: primary sign-in within 15 minutes

**Never from cookie:** The cookie is an opaque token; the acting-as user is resolved from the database grant.

| # | component | what happens | source |
|---|---|---|---|
| 0 | **User directory (admin browser)** `React client` | Platform-administrator user search, role edits and support-session launch. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/components/user-directory.tsx#L217) |
| 1 | **proxy.ts** `Next.js proxy` | Matched via /api/v1/:path*. Refreshes the session and sets Cache-Control: private, no-store only if SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY are set and an sb-* cookie is present; otherwise the request passes through unchanged with no cache header. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/proxy.ts#L5) |
| 2 | **API router** `Next.js route handler` | Dispatches support/* to the tournament adapter (isTournamentPath). | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/v1/[...path]/route.ts#L42) |
| 3 | **Request guard** `server/http.ts` | requestBody(): requires the Origin header to equal APP_ORIGIN; only when X-Acting-User/X-Support-Session headers are sent (except for support/end and sign-out) checks they still match the current identity; requires application/json and caps the body at 32 KB. authRateLimit() — called only by sign-in, sign-up and recover — consumes hashed per-source and per-account counters. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/http.ts#L11) |
| 4 | **Tournament API adapter** `server/tournament-api.ts` | Parses ids/schemas and routes tournaments, public, users, support, memberships and user-lookup resources. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/tournament-api.ts#L66) |
| 5 | **Support sessions** `server/support.ts` | Administrator-initiated, reason-bound, time-limited acting-as grants bound to the Auth session via an opaque hashed cookie token. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/support.ts#L26) |
| 6 | **Identity resolver** `server/identity.ts` | realIdentity() is always the true administrator, never the acting-as subject; starting is refused with 409 while a hub-support cookie already exists. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/support.ts#L27) |
| 7 | **withActor transaction** `server/database.ts` | Web-runtime database access: borrows a pooled connection, BEGINs, sets transaction-local actor/reason/real-actor/support/session settings, runs the work and COMMITs or rolls back (inserting a support.access audit row when acting under a support grant). The role is whatever DATABASE_URL supplies; /api/ready checks it is the restricted app_runtime role. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/support.ts#L34) |
| 8 | **Postgres: audit, receipts & sessions** `Supabase Postgres` | private.start_support stores the hashed token, subject, reason and expiry; audit_events records support.access. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/support.ts#L35) |

**Transitions:**

- User directory (admin browser) → proxy.ts — POST /api/v1/support/start {userId, reason} *(http)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/components/user-directory.tsx#L217)
- proxy.ts → API router — continues to the route; session refreshed first only if an sb-* cookie and Supabase env are present *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/proxy.ts#L14)
- API router → Request guard — requestBody(request) *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/v1/[...path]/route.ts#L37)
- API router → Tournament API adapter — tournamentPost(path, request, body) *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/v1/[...path]/route.ts#L43)
- Request guard → Tournament API adapter — body parsed *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/v1/[...path]/route.ts#L42)
- Tournament API adapter → Support sessions — requireRecentAdministrator → startSupport(userId, reason) *(in-process ●)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/tournament-api.ts#L79)
- Support sessions → Identity resolver — realIdentity() *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/support.ts#L27)
- Support sessions → withActor transaction — withIdentity(admin, reason) *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/support.ts#L34)
- withActor transaction → Postgres: audit, receipts & sessions — select private.start_support($1,$2,$3) *(sql ●)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/support.ts#L35)

## Accounts & sessions — Promoter application and administrator review

A signed-in active user applies for a promoter workspace; the application row and an audit event are written in one actor transaction (a duplicate pending application returns 409). A platform administrator then approves or declines via private.review_application, which requires an elevated actor and an active applicant, creates the organization and owner membership only on approval, is a no-op for an already-reviewed application, and audits the decision.

**Entry:** browser form — `POST /api/v1/promoter-applications · /promoter-applications/{id}/review`

| # | component | what happens | source |
|---|---|---|---|
| 0 | **Account screens (browser)** `React client` | Dashboard, profile and promoter-application forms rendered by the [screen] route and submitted through ActionForm. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/[screen]/page.tsx#L438) |
| 1 | **proxy.ts** `Next.js proxy` | Matched via /api/v1/:path*. Refreshes the session and sets Cache-Control: private, no-store only if SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY are set and an sb-* cookie is present; otherwise the request passes through unchanged with no cache header. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/proxy.ts#L5) |
| 2 | **API router** `Next.js route handler` | Single catch-all adapter: account/auth endpoints inline, other resources dispatched to puller/roadmap/promoter/tournament adapters. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/v1/[...path]/route.ts#L211) |
| 3 | **Request guard** `server/http.ts` | requestBody(): requires the Origin header to equal APP_ORIGIN; only when X-Acting-User/X-Support-Session headers are sent (except for support/end and sign-out) checks they still match the current identity; requires application/json and caps the body at 32 KB. authRateLimit() — called only by sign-in, sign-up and recover — consumes hashed per-source and per-account counters. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/http.ts#L11) |
| 4 | **Identity resolver** `server/identity.ts` | Requires an active signed-in actor; review additionally requires is_platform_admin. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/v1/[...path]/route.ts#L175) |
| 5 | **withActor transaction** `server/database.ts` | Web-runtime database access: borrows a pooled connection, BEGINs, sets transaction-local actor/reason/real-actor/support/session settings, runs the work and COMMITs or rolls back (inserting a support.access audit row when acting under a support grant). The role is whatever DATABASE_URL supplies; /api/ready checks it is the restricted app_runtime role. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/v1/[...path]/route.ts#L213) |
| 6 | **Postgres: accounts** `Supabase Postgres` | Pending application insert; private.review_application(approve) creates app.organizations and an owner membership on approval only. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/v1/[...path]/route.ts#L215) |
| 7 | **Postgres: audit, receipts & sessions** `Supabase Postgres` | audit_events: application.submitted / review reasons. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/v1/[...path]/route.ts#L219) |

**Transitions:**

- Account screens (browser) → proxy.ts — POST application (and admin review) *(http)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/[screen]/page.tsx#L438)
- proxy.ts → API router — continues to the route; session refreshed first only if an sb-* cookie and Supabase env are present *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/proxy.ts#L14)
- API router → Request guard — requestBody(request) *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/v1/[...path]/route.ts#L37)
- API router → Identity resolver — currentIdentity() *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/v1/[...path]/route.ts#L175)
- API router → withActor transaction — withIdentity(actor, reason, …) *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/v1/[...path]/route.ts#L213)
- withActor transaction → Postgres: accounts — insert promoter_applications (apply) · private.review_application (approve/decline, administrators only) *(sql ●)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/v1/[...path]/route.ts#L234)
- withActor transaction → Postgres: audit, receipts & sessions — insert audit_events(application.submitted) *(sql)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/v1/[...path]/route.ts#L219)

## Tournaments — Create a tournament (optionally publish and open registration)  `[audited write / identity-sensitive path]`

The wizard posts one request with an Idempotency-Key. In one transaction: validate dates (an administrator creating for a promoter must give a reason), take the promoter creation lock, insert the event, seed classes from presets or default classes if requested, optionally publish and open registration (409 and full rollback if there is no active class or the deadline is invalid), and write audit. A repeated key with the same payload returns the original receipt; a changed payload under the same key is rejected (409).

**Entry:** browser form — `POST /api/v1/tournaments`

**Atomicity:** create + class seeding (+ registration_open when requested) in one transaction; a failed deadline/class check leaves no partial event

**Idempotency:** once(): advisory lock + receipt hash on actor, payload and Idempotency-Key

| # | component | what happens | source |
|---|---|---|---|
| 0 | **Tournament wizard (browser)** `React client` | Promoter setup wizard: details, classes, schedule and optional open-registration, posted once with an Idempotency-Key. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/components/tournament-wizard.tsx#L135) |
| 1 | **proxy.ts** `Next.js proxy` | Matched via /api/v1/:path*. Refreshes the session and sets Cache-Control: private, no-store only if SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY are set and an sb-* cookie is present; otherwise the request passes through unchanged with no cache header. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/proxy.ts#L5) |
| 2 | **API router** `Next.js route handler` | Single catch-all adapter: account/auth endpoints inline, other resources dispatched to puller/roadmap/promoter/tournament adapters. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/v1/[...path]/route.ts#L42) |
| 3 | **Request guard** `server/http.ts` | requestBody(): requires the Origin header to equal APP_ORIGIN; only when X-Acting-User/X-Support-Session headers are sent (except for support/end and sign-out) checks they still match the current identity; requires application/json and caps the body at 32 KB. authRateLimit() — called only by sign-in, sign-up and recover — consumes hashed per-source and per-account counters. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/http.ts#L11) |
| 4 | **Tournament API adapter** `server/tournament-api.ts` | Parses ids/schemas and routes tournaments, public, users, support, memberships and user-lookup resources. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/tournament-api.ts#L180) |
| 5 | **createTournament()** `server/tournaments.ts` | createTournament(): validates dates (an administrator creating for a promoter must give a reason), takes the promoter creation lock (404 if not permitted), inserts the event, seeds classes from presets or default classes if requested, optionally publishes and opens registration (409 and full rollback on a class/deadline problem), and writes audit — all in one idempotent transaction. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/tournaments.ts#L29) |
| 6 | **tournament-store** `server/tournament-store.ts` | Idempotency receipts, audit writer, event lock/revision helpers and the staff/entrant/public snapshot projections. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/tournament-store.ts#L48) |
| 7 | **withActor transaction** `server/database.ts` | Web-runtime database access: borrows a pooled connection, BEGINs, sets transaction-local actor/reason/real-actor/support/session settings, runs the work and COMMITs or rolls back (inserting a support.access audit row when acting under a support grant). The role is whatever DATABASE_URL supplies; /api/ready checks it is the restricted app_runtime role. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/tournaments.ts#L40) |
| 8 | **Postgres: tournaments** `Supabase Postgres` | Tournaments, divisions, participants, registration entries, private eligibility details, brackets, table assignments, competition events and legacy archives. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/db/migrations/20261027141320_tournament_registration_access.sql#L6) |
| 9 | **Postgres: audit, receipts & sessions** `Supabase Postgres` | Receipt row plus a tournament.created audit event (and registration.open when registration is opened at creation). | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/tournaments.ts#L126) |

**Transitions:**

- Tournament wizard (browser) → proxy.ts — POST {organizationId, name, dates, classPresets, openRegistration} *(http)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/components/tournament-wizard.tsx#L135)
- proxy.ts → API router — continues to the route; session refreshed first only if an sb-* cookie and Supabase env are present *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/proxy.ts#L14)
- API router → Request guard — requestBody(request) *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/v1/[...path]/route.ts#L37)
- API router → Tournament API adapter — tournamentPost(path, request, body) *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/v1/[...path]/route.ts#L43)
- Request guard → Tournament API adapter — body parsed *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/v1/[...path]/route.ts#L42)
- Tournament API adapter → createTournament() — createTournament(actor, createTournamentSchema.parse(body), Idempotency-Key) *(in-process ●)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/tournament-api.ts#L182)
- createTournament() → withActor transaction — withIdentity(actor, reason) *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/tournaments.ts#L40)
- createTournament() → tournament-store — once(client, actor, requestId, input, work) *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/tournaments.ts#L44)
- withActor transaction → Postgres: tournaments — lock_creation · insert tournaments · seed divisions (if requested) · set registration_open (only when openRegistration) *(sql ●)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/tournaments.ts#L55)
- tournament-store → Postgres: audit, receipts & sessions — receipt_read / receipt_write · audit insert *(sql)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/tournament-store.ts#L79)

## Tournaments — Athlete self-registration for classes and arms  `[audited write / identity-sensitive path]`

A signed-in athlete registers from the public event link. The event must be published (404 otherwise), registration_open and before its deadline; the request must carry the current revision (412 if stale) and display consent, and accept the current waiver if the event has waiver text. Every selected class must pass eligibility; capacity is enforced (a full class is waitlisted only if the athlete allowed it, otherwise 409). Participant identity, entries and private eligibility details are written under the event lock, then the revision is bumped.

**Entry:** browser form — `POST /api/v1/tournaments/{id}/register`

**Duplicate guard:** unique (division, participant); an existing active entry returns 409

**Concurrency:** private.lock_event + expectedRevision (412 on stale revision)

| # | component | what happens | source |
|---|---|---|---|
| 0 | **Tournament workspace (browser)** `React client` | TournamentWorkspace client: renders the event snapshot, polls for changes and posts commands/registrations through usePost(). | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/components/tournament-workspace.tsx#L43) |
| 1 | **proxy.ts** `Next.js proxy` | Matched via /api/v1/:path*. Refreshes the session and sets Cache-Control: private, no-store only if SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY are set and an sb-* cookie is present; otherwise the request passes through unchanged with no cache header. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/proxy.ts#L5) |
| 2 | **API router** `Next.js route handler` | Single catch-all adapter: account/auth endpoints inline, other resources dispatched to puller/roadmap/promoter/tournament adapters. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/v1/[...path]/route.ts#L42) |
| 3 | **Request guard** `server/http.ts` | requestBody(): requires the Origin header to equal APP_ORIGIN; only when X-Acting-User/X-Support-Session headers are sent (except for support/end and sign-out) checks they still match the current identity; requires application/json and caps the body at 32 KB. authRateLimit() — called only by sign-in, sign-up and recover — consumes hashed per-source and per-account counters. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/http.ts#L11) |
| 4 | **Tournament API adapter** `server/tournament-api.ts` | Parses ids/schemas and routes tournaments, public, users, support, memberships and user-lookup resources. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/tournament-api.ts#L213) |
| 5 | **Registration service** `server/registration.ts` | registerEntries(): requires registration_open (staff-assisted entry is also allowed in check_in/running); enforces the registration deadline for self-service only; requires display consent; requires waiver acceptance only if the event has waiver text; validates eligibility per class; rejects duplicates; a full class is waitlisted only if the entrant allowed it, otherwise 409; writes participant, entries and private eligibility details in one transaction. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/registration.ts#L38) |
| 6 | **tournament-store** `server/tournament-store.ts` | Idempotency receipts, audit writer, event lock/revision helpers and the staff/entrant/public snapshot projections. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/tournament-store.ts#L86) |
| 7 | **Eligibility rules** `domain` | Pure validation: birth-date plausibility; each class's configured age and weight limits (only when set); guardian name and confirmation for entrants under 18 (when a birth date is given); Men/Women class declarations (waived for staff-assisted entries declared 'Open'). | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/domain/eligibility.ts#L84) |
| 8 | **withActor transaction** `server/database.ts` | Web-runtime database access: borrows a pooled connection, BEGINs, sets transaction-local actor/reason/real-actor/support/session settings, runs the work and COMMITs or rolls back (inserting a support.access audit row when acting under a support grant). The role is whatever DATABASE_URL supplies; /api/ready checks it is the restricted app_runtime role. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/registration.ts#L291) |
| 9 | **Postgres: tournaments** `Supabase Postgres` | event_participants (created or reused), registration_entries (registered/waitlisted) and participant_private are written together. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/registration.ts#L240) |
| 10 | **Postgres: audit, receipts & sessions** `Supabase Postgres` | Receipt plus registration.self audit event. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/registration.ts#L276) |

**Transitions:**

- Tournament workspace (browser) → proxy.ts — POST {expectedRevision, registration} *(http)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/components/tournament-workspace.tsx#L490)
- proxy.ts → API router — continues to the route; session refreshed first only if an sb-* cookie and Supabase env are present *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/proxy.ts#L14)
- API router → Request guard — requestBody(request) *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/v1/[...path]/route.ts#L37)
- API router → Tournament API adapter — tournamentPost() *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/v1/[...path]/route.ts#L43)
- Request guard → Tournament API adapter — body parsed *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/v1/[...path]/route.ts#L42)
- Tournament API adapter → Registration service — selfRegister(actor, eventId, expectedRevision, registration, key) *(in-process ●)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/tournament-api.ts#L216)
- Registration service → tournament-store — once() · lockedEvent(eventId, revision) *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/registration.ts#L298)
- Registration service → Eligibility rules — validateEligibility(input, divisionRules, eventDate) *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/registration.ts#L98)
- Registration service → withActor transaction — withIdentity(actor, 'self registration') *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/registration.ts#L291)
- withActor transaction → Postgres: tournaments — insert entries (registered \| waitlisted) + participant_private *(sql ●)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/registration.ts#L240)
- tournament-store → Postgres: audit, receipts & sessions — private.lock_event · receipt_write *(sql)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/tournament-store.ts#L92)
- withActor transaction → Postgres: audit, receipts & sessions — audit(registration.self) *(sql)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/registration.ts#L276)

## Tournaments — Registration desk: account search and assisted entry

Staff with registration.manage search eligible account names (rate-limited to 60 per minute and audited), then register the athlete as a linked account or a walk-in through the tournament command pipeline. It reuses registerEntries() in assisted mode, which differs from self-service: it is allowed during check-in/running, skips the deadline, may attach an existing competitor, and waives the Men/Women declaration for 'Open'.

**Entry:** browser — `POST …/registration-accounts/search → POST …/commands (registration.account | registration.assisted)`

| # | component | what happens | source |
|---|---|---|---|
| 0 | **Tournament workspace (browser)** `React client` | TournamentWorkspace client: renders the event snapshot, polls for changes and posts commands/registrations through usePost(). | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/components/registration-account-picker.tsx#L42) |
| 1 | **proxy.ts** `Next.js proxy` | Matched via /api/v1/:path*. Refreshes the session and sets Cache-Control: private, no-store only if SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY are set and an sb-* cookie is present; otherwise the request passes through unchanged with no cache header. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/proxy.ts#L5) |
| 2 | **API router** `Next.js route handler` | Single catch-all adapter: account/auth endpoints inline, other resources dispatched to puller/roadmap/promoter/tournament adapters. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/v1/[...path]/route.ts#L42) |
| 3 | **Request guard** `server/http.ts` | requestBody(): requires the Origin header to equal APP_ORIGIN; only when X-Acting-User/X-Support-Session headers are sent (except for support/end and sign-out) checks they still match the current identity; requires application/json and caps the body at 32 KB. authRateLimit() — called only by sign-in, sign-up and recover — consumes hashed per-source and per-account counters. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/http.ts#L11) |
| 4 | **Tournament API adapter** `server/tournament-api.ts` | Parses ids/schemas and routes tournaments, public, users, support, memberships and user-lookup resources. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/tournament-api.ts#L86) |
| 5 | **Registration account search** `server/registration-accounts.ts` | Staff search of eligible account names with a per-actor rate limit and audit. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/registration-accounts.ts#L12) |
| 6 | **runTournamentCommand()** `server/tournament-commands.ts` | One aggregate transaction per command: event lock, expected-revision check, capability check (skipped only for an entrant cancelling their own entry), a 409 for most commands on completed/archived/cancelled/postponed events, the mutation, revision bump, audit row and competition event, with an idempotency receipt. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/tournament-commands.ts#L217) |
| 7 | **Registration service** `server/registration.ts` | registerEntries(): requires registration_open (staff-assisted entry is also allowed in check_in/running); enforces the registration deadline for self-service only; requires display consent; requires waiver acceptance only if the event has waiver text; validates eligibility per class; rejects duplicates; a full class is waitlisted only if the entrant allowed it, otherwise 409; writes participant, entries and private eligibility details in one transaction. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/tournament-commands.ts#L550) |
| 8 | **withActor transaction** `server/database.ts` | Web-runtime database access: borrows a pooled connection, BEGINs, sets transaction-local actor/reason/real-actor/support/session settings, runs the work and COMMITs or rolls back (inserting a support.access audit row when acting under a support grant). The role is whatever DATABASE_URL supplies; /api/ready checks it is the restricted app_runtime role. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/registration-accounts.ts#L17) |
| 9 | **Postgres: tournaments** `Supabase Postgres` | private.search_registration_accounts returns display fields only; registration_account_identity links or creates the event participant. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/registration-accounts.ts#L39) |
| 10 | **Postgres: audit, receipts & sessions** `Supabase Postgres` | Per-actor rate limit counter and audit events. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/registration-accounts.ts#L53) |

**Transitions:**

- Tournament workspace (browser) → proxy.ts — POST search {query, offset} · POST commands *(http)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/components/registration-account-picker.tsx#L42)
- proxy.ts → API router — continues to the route; session refreshed first only if an sb-* cookie and Supabase env are present *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/proxy.ts#L14)
- API router → Request guard — requestBody(request) *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/v1/[...path]/route.ts#L37)
- API router → Tournament API adapter — tournamentPost() *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/v1/[...path]/route.ts#L43)
- Request guard → Tournament API adapter — body parsed *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/v1/[...path]/route.ts#L42)
- Tournament API adapter → Registration account search — searchRegistrationAccounts(actor, eventId, query) *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/tournament-api.ts#L89)
- Tournament API adapter → runTournamentCommand() — runTournamentCommand(actor, id, revision, command, key) *(in-process ●)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/tournament-api.ts#L204)
- runTournamentCommand() → Registration service — registerEntries(…, assisted=true, accountProfileId?) for registration.assisted \| registration.account *(in-process ●)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/tournament-commands.ts#L550)
- Registration account search → withActor transaction — withIdentity + permission(registration.manage) *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/registration-accounts.ts#L21)
- withActor transaction → Postgres: tournaments — search_registration_accounts · registration_account_identity · insert registration_entries *(sql ●)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/registration-accounts.ts#L39)
- withActor transaction → Postgres: audit, receipts & sessions — consume_rate_limit(60/min) · audit(registration.accounts.searched) *(sql)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/registration-accounts.ts#L31)
- runTournamentCommand() → withActor transaction — withIdentity(actor, reason) — command transaction *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/tournament-commands.ts#L226)
- Registration service → withActor transaction — queries run on the command transaction client (registration_account_identity, entries) *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/registration.ts#L109)

## Tournaments — Run a bracket: start, call tables, score and finalize  `[audited write / identity-sensitive path]`

Every competition change is a tournament command. After the event lock and expected-revision check and a capability re-check (match.record can be scoped to an assigned table), the command mutates brackets/table assignments/results, bumps the revision, writes an audit row and a competition event, and stores the receipt — all in one transaction. Most commands are rejected (409) on completed/archived/cancelled/postponed events, and bracket.start needs a registration-open, registration-closed, check-in or running event. Table rebalancing runs only for commands that can change which matches are ready. The bracket math itself is a pure domain module.

**Entry:** browser — `POST /api/v1/tournaments/{id}/commands (bracket.start · table.assign · match.score · bracket.finalize)`

**Command capability map:** bracket.manage / table.manage / match.record (may be table-scoped) / results.publish / match.correct

**Draw:** createDraw(roster, random 256-bit seed) then generateGraph(draw)

| # | component | what happens | source |
|---|---|---|---|
| 0 | **Tournament workspace (browser)** `React client` | TournamentWorkspace client: renders the event snapshot, polls for changes and posts commands/registrations through usePost(). | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/components/tournament-workspace.tsx#L192) |
| 1 | **proxy.ts** `Next.js proxy` | Matched via /api/v1/:path*. Refreshes the session and sets Cache-Control: private, no-store only if SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY are set and an sb-* cookie is present; otherwise the request passes through unchanged with no cache header. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/proxy.ts#L5) |
| 2 | **API router** `Next.js route handler` | Single catch-all adapter: account/auth endpoints inline, other resources dispatched to puller/roadmap/promoter/tournament adapters. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/v1/[...path]/route.ts#L42) |
| 3 | **Request guard** `server/http.ts` | requestBody(): requires the Origin header to equal APP_ORIGIN; only when X-Acting-User/X-Support-Session headers are sent (except for support/end and sign-out) checks they still match the current identity; requires application/json and caps the body at 32 KB. authRateLimit() — called only by sign-in, sign-up and recover — consumes hashed per-source and per-account counters. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/http.ts#L11) |
| 4 | **Tournament API adapter** `server/tournament-api.ts` | Parses ids/schemas and routes tournaments, public, users, support, memberships and user-lookup resources. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/tournament-api.ts#L201) |
| 5 | **runTournamentCommand()** `server/tournament-commands.ts` | One aggregate transaction per command: event lock, expected-revision check, capability check (skipped only for an entrant cancelling their own entry), a 409 for most commands on completed/archived/cancelled/postponed events, the mutation, revision bump, audit row and competition event, with an idempotency receipt. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/tournament-commands.ts#L217) |
| 6 | **tournament-store** `server/tournament-store.ts` | Idempotency receipts, audit writer, event lock/revision helpers and the staff/entrant/public snapshot projections. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/tournament-store.ts#L86) |
| 7 | **Bracket engine** `domain` | createDraw/generateGraph on bracket.start (and reshuffle/reset), recordWinner on match.score, correction on match.undo. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/domain/bracket.ts#L245) |
| 8 | **withActor transaction** `server/database.ts` | Web-runtime database access: borrows a pooled connection, BEGINs, sets transaction-local actor/reason/real-actor/support/session settings, runs the work and COMMITs or rolls back (inserting a support.access audit row when acting under a support grant). The role is whatever DATABASE_URL supplies; /api/ready checks it is the restricted app_runtime role. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/tournament-commands.ts#L226) |
| 9 | **Postgres: tournaments** `Supabase Postgres` | brackets (draw + graph + ruleset snapshot), table_assignments, participant_reservations and competition_events. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/tournament-commands.ts#L697) |
| 10 | **Postgres: audit, receipts & sessions** `Supabase Postgres` | Receipt and per-command audit row. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/tournament-commands.ts#L969) |

**Transitions:**

- Tournament workspace (browser) → proxy.ts — POST {expectedRevision, command} *(http)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/components/tournament-workspace.tsx#L192)
- proxy.ts → API router — continues to the route; session refreshed first only if an sb-* cookie and Supabase env are present *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/proxy.ts#L14)
- API router → Request guard — requestBody(request) *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/v1/[...path]/route.ts#L37)
- API router → Tournament API adapter — tournamentPost() *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/v1/[...path]/route.ts#L43)
- Request guard → Tournament API adapter — body parsed *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/v1/[...path]/route.ts#L42)
- Tournament API adapter → runTournamentCommand() — runTournamentCommand(actor, eventId, expectedRevision, command, key) *(in-process ●)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/tournament-api.ts#L204)
- runTournamentCommand() → tournament-store — once() · lockedEvent() · permission(capability(command)) *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/tournament-commands.ts#L236)
- runTournamentCommand() → Bracket engine — createDraw / generateGraph / recordWinner / correction *(in-process ●)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/tournament-commands.ts#L845)
- runTournamentCommand() → withActor transaction — withIdentity(actor, reason) *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/tournament-commands.ts#L226)
- withActor transaction → Postgres: tournaments — insert brackets · save_scored_graph · set finalized · table_assignments *(sql ●)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/tournament-commands.ts#L851)
- tournament-store → Postgres: audit, receipts & sessions — receipt_write · bump_event *(sql)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/tournament-store.ts#L107)
- withActor transaction → Postgres: audit, receipts & sessions — audit(command.type) · competition_events insert *(sql)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/tournament-commands.ts#L969)

## Tournaments — Public event page load and live polling with ETag

A printed/QR link renders the public projection on the server (404 unless the event is published). The hydrated client then polls the public snapshot endpoint every 2.5 s (and on focus), skipping while the tab is hidden, sending If-None-Match; the same component polls /api/v1/tournaments/{id} on staff workspace pages. The ETag combines revision, a capability string (fixed 'public' on the public endpoint) and actor/support identity so stale authority is never served from cache; unchanged data answers 304.

**Entry:** browser — `GET /t/{id}/live · /results · /register  then  GET /api/v1/public/tournaments/{id}`

**Privacy:** Unpublished events return 404 from the public projection; in that projection a signed-in entrant sees only their own entries

**Cache:** API responses (including 304) carry Cache-Control: private, no-store plus an ETag; clients revalidate with If-None-Match

| # | component | what happens | source |
|---|---|---|---|
| 0 | **Public event pages (browser)** `Next.js App Router` | Printable/QR public links for registration, entrants, brackets and live tables; always rendered from the public projection. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/t/[id]/[view]/page.tsx#L5) |
| 1 | **Tournament workspace (browser)** `React client` | Polls the snapshot while the tab is visible and merges only newer revisions. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/components/tournament-workspace.tsx#L112) |
| 2 | **PublicTournamentPage** `server/public-tournament-page.tsx` | Renders the whitelisted public snapshot even for signed-in administrators. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/public-tournament-page.tsx#L9) |
| 3 | **proxy.ts** `Next.js proxy` | Matched via /api/v1/:path*. Refreshes the session and sets Cache-Control: private, no-store only if SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY are set and an sb-* cookie is present; otherwise the request passes through unchanged with no cache header. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/proxy.ts#L5) |
| 4 | **API router** `Next.js route handler` | Single catch-all adapter: account/auth endpoints inline, other resources dispatched to puller/roadmap/promoter/tournament adapters. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/v1/[...path]/route.ts#L300) |
| 5 | **Tournament API adapter** `server/tournament-api.ts` | Parses ids/schemas and routes tournaments, public, users, support, memberships and user-lookup resources. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/tournament-api.ts#L229) |
| 6 | **tournament-store** `server/tournament-store.ts` | Idempotency receipts, audit writer, event lock/revision helpers and the staff/entrant/public snapshot projections. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/tournament-store.ts#L173) |
| 7 | **withActor transaction** `server/database.ts` | Web-runtime database access: borrows a pooled connection, BEGINs, sets transaction-local actor/reason/real-actor/support/session settings, runs the work and COMMITs or rolls back (inserting a support.access audit row when acting under a support grant). The role is whatever DATABASE_URL supplies; /api/ready checks it is the restricted app_runtime role. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/tournament-store.ts#L281) |
| 8 | **Postgres: tournaments** `Supabase Postgres` | private.public_snapshot returns a whitelisted public/live projection; event_setup_projection adds rules, agenda and visibility. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/tournament-store.ts#L289) |

**Transitions:**

- Public event pages (browser) → PublicTournamentPage — <PublicTournamentPage id view/> *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/t/[id]/[view]/page.tsx#L20)
- PublicTournamentPage → tournament-store — eventSnapshot(id, actor, publicOnly=true) *(in-process ●)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/public-tournament-page.tsx#L28)
- Tournament workspace (browser) → proxy.ts — GET snapshot every 2.5 s with If-None-Match (paused while the tab is hidden) *(poll)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/components/tournament-workspace.tsx#L112)
- proxy.ts → API router — continues to the route; session refreshed first only if an sb-* cookie and Supabase env are present *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/proxy.ts#L14)
- API router → Tournament API adapter — tournamentGet(path, request) *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/v1/[...path]/route.ts#L328)
- Tournament API adapter → tournament-store — eventSnapshot() after ETag check *(in-process ●)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/tournament-api.ts#L266)
- Tournament API adapter → withActor transaction — revision + can_tournament ETag probe (withIdentity / withActor) *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/tournament-api.ts#L238)
- tournament-store → withActor transaction — withActor(null) for guests · withIdentity for signed-in *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/tournament-store.ts#L281)
- withActor transaction → Postgres: tournaments — select private.public_snapshot($1) *(sql ●)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/tournament-store.ts#L289)

## Tournaments — Staff export (CSV/JSON) and registration QR/flyer

Staff with tournament.export download the roster export (CSV or JSON, default JSON); staff with registration.share get the registration QR/flyer, which exists only for a published public or unlisted event (409 otherwise). Each read re-checks the capability inside the actor transaction (404 if missing) and writes an audit event; the QR URL is built server-side from the configured APP_ORIGIN, never a Host header.

**Entry:** browser — `GET /api/v1/tournaments/{id}/export?format= · /registration-share · /qr.svg`

| # | component | what happens | source |
|---|---|---|---|
| 0 | **Tournament workspace (browser)** `React client` | TournamentWorkspace client: renders the event snapshot, polls for changes and posts commands/registrations through usePost(). | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/components/registration-share.tsx#L22) |
| 1 | **proxy.ts** `Next.js proxy` | Matched via /api/v1/:path*. Refreshes the session and sets Cache-Control: private, no-store only if SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY are set and an sb-* cookie is present; otherwise the request passes through unchanged with no cache header. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/proxy.ts#L5) |
| 2 | **API router** `Next.js route handler` | Single catch-all adapter: account/auth endpoints inline, other resources dispatched to puller/roadmap/promoter/tournament adapters. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/v1/[...path]/route.ts#L300) |
| 3 | **Tournament API adapter** `server/tournament-api.ts` | Parses ids/schemas and routes tournaments, public, users, support, memberships and user-lookup resources. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/tournament-api.ts#L421) |
| 4 | **withActor transaction** `server/database.ts` | Web-runtime database access: borrows a pooled connection, BEGINs, sets transaction-local actor/reason/real-actor/support/session settings, runs the work and COMMITs or rolls back (inserting a support.access audit row when acting under a support grant). The role is whatever DATABASE_URL supplies; /api/ready checks it is the restricted app_runtime role. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/tournament-api.ts#L427) |
| 5 | **Postgres: tournaments** `Supabase Postgres` | private.export_event / private.public_snapshot projections used for download and flyer. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/tournament-api.ts#L431) |
| 6 | **Postgres: audit, receipts & sessions** `Supabase Postgres` | Audit rows: tournament.export, registration.share.read. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/tournament-api.ts#L441) |
| 7 | **Configuration** `server/config.ts` | Lazy zod validation of APP_ORIGIN, SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, DATABASE_URL and AUTH_PROVIDERS; configuration() throws if incomplete, and in production APP_ORIGIN must be HTTPS unless its host is localhost/127.0.0.1. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/config.ts#L12) |

**Transitions:**

- Tournament workspace (browser) → proxy.ts — GET export / registration-share *(http)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/components/registration-share.tsx#L22)
- proxy.ts → API router — continues to the route; session refreshed first only if an sb-* cookie and Supabase env are present *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/proxy.ts#L14)
- API router → Tournament API adapter — tournamentGet(path, request) *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/v1/[...path]/route.ts#L328)
- Tournament API adapter → withActor transaction — withIdentity + permission(tournament.export \| registration.share) *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/tournament-api.ts#L429)
- Tournament API adapter → Configuration — registrationUrl(APP_ORIGIN, eventId) → QR SVG *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/tournament-api.ts#L369)
- withActor transaction → Postgres: tournaments — select private.export_event($1) *(sql ●)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/tournament-api.ts#L431)
- withActor transaction → Postgres: audit, receipts & sessions — audit(tournament.export) *(sql)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/tournament-api.ts#L441)

## Tournaments — Move a tournament to Trash and restore it  `[audited write / identity-sensitive path]`

Promoter owners/admins and platform administrators (private.can_create_tournament for the promoter) trash or restore an event. The request needs the expected revision, an Idempotency-Key, a reason of 8–500 characters and a typed confirmation equal to the exact tournament name. Cleanup is an aggregate-locked SQL mutation under the same receipt protocol: trashing sets deleted_at and clears table assignments but keeps entries, brackets and results; restoring never reopens registration (open, check-in and running events return as registration_closed).

**Entry:** browser form — `POST /api/v1/tournaments/{id}/trash · /restore`

**Recoverable:** Trash sets deleted_at and clears table assignments; entries, brackets and results are kept; restore never reopens registration

| # | component | what happens | source |
|---|---|---|---|
| 0 | **Tournament workspace (browser)** `React client` | TournamentWorkspace client: renders the event snapshot, polls for changes and posts commands/registrations through usePost(). | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/components/tournament-trash.tsx#L47) |
| 1 | **proxy.ts** `Next.js proxy` | Matched via /api/v1/:path*. Refreshes the session and sets Cache-Control: private, no-store only if SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY are set and an sb-* cookie is present; otherwise the request passes through unchanged with no cache header. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/proxy.ts#L5) |
| 2 | **API router** `Next.js route handler` | Single catch-all adapter: account/auth endpoints inline, other resources dispatched to puller/roadmap/promoter/tournament adapters. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/v1/[...path]/route.ts#L42) |
| 3 | **Request guard** `server/http.ts` | requestBody(): requires the Origin header to equal APP_ORIGIN; only when X-Acting-User/X-Support-Session headers are sent (except for support/end and sign-out) checks they still match the current identity; requires application/json and caps the body at 32 KB. authRateLimit() — called only by sign-in, sign-up and recover — consumes hashed per-source and per-account counters. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/http.ts#L11) |
| 4 | **Tournament API adapter** `server/tournament-api.ts` | Parses ids/schemas and routes tournaments, public, users, support, memberships and user-lookup resources. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/tournament-api.ts#L191) |
| 5 | **tournament-store** `server/tournament-store.ts` | Idempotency receipts, audit writer, event lock/revision helpers and the staff/entrant/public snapshot projections. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/tournament-store.ts#L48) |
| 6 | **withActor transaction** `server/database.ts` | Web-runtime database access: borrows a pooled connection, BEGINs, sets transaction-local actor/reason/real-actor/support/session settings, runs the work and COMMITs or rolls back (inserting a support.access audit row when acting under a support grant). The role is whatever DATABASE_URL supplies; /api/ready checks it is the restricted app_runtime role. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/tournament-trash.ts#L27) |
| 7 | **Postgres: tournaments** `Supabase Postgres` | private.change_tournament_trash locks the aggregate, rechecks private.can_delete_tournament, the expected revision and the confirmation/reason, then trashes (deleted_at set, table assignments deleted) or restores (deleted_at cleared, open states downgraded to registration_closed), bumps the revision and writes audit and competition events. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/tournament-trash.ts#L31) |
| 8 | **Postgres: audit, receipts & sessions** `Supabase Postgres` | Idempotency receipt (the audit and competition events are written inside the SQL function). | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/tournament-store.ts#L79) |

**Transitions:**

- Tournament workspace (browser) → proxy.ts — POST {expectedRevision, confirmation, reason} *(http)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/components/tournament-trash.tsx#L47)
- proxy.ts → API router — continues to the route; session refreshed first only if an sb-* cookie and Supabase env are present *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/proxy.ts#L14)
- API router → Request guard — requestBody(request) *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/v1/[...path]/route.ts#L37)
- API router → Tournament API adapter — tournamentPost() *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/v1/[...path]/route.ts#L43)
- Request guard → Tournament API adapter — body parsed *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/v1/[...path]/route.ts#L42)
- Tournament API adapter → tournament-store — changeTournamentTrash(actor, id, input, restore, key) → once() *(in-process ●)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/tournament-api.ts#L193)
- tournament-store → withActor transaction — withIdentity(actor, reason) *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/tournament-trash.ts#L27)
- withActor transaction → Postgres: tournaments — select private.change_tournament_trash($1,$2,$3,$4) *(sql ●)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/tournament-trash.ts#L31)
- tournament-store → Postgres: audit, receipts & sessions — receipt_read / receipt_write *(sql)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/tournament-store.ts#L79)

## Pullers & promoters — Puller profile, photo upload and supermatch challenge

Profile and photo writes always target the caller's own profile (revision-checked, Idempotency-Key required, 401 when signed out). For a photo upload the base64 payload must be 16–21,000 bytes and JPEG/PNG/WebP; it is decoded with a 1 MP pixel limit and re-encoded to a 192×192 JPEG with sharp before the private function stores the bytes (a null payload removes the photo). Challenges go to another puller through private.challenge_command with request/accept/other state changes and revision checks.

**Entry:** browser form — `POST /api/v1/pullers/me · /pullers/me/photo · /challenges`

**Photo pipeline:** 16–21,000 bytes, JPEG/PNG/WebP only, 1 MP decode limit, re-encoded to a 192×192 JPEG without source metadata; null clears the photo

| # | component | what happens | source |
|---|---|---|---|
| 0 | **Puller & challenge screens (browser)** `React client` | Puller profile editor, photo upload, affiliation and supermatch challenge forms. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/components/puller-editor.tsx#L115) |
| 1 | **proxy.ts** `Next.js proxy` | Matched via /api/v1/:path*. Refreshes the session and sets Cache-Control: private, no-store only if SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY are set and an sb-* cookie is present; otherwise the request passes through unchanged with no cache header. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/proxy.ts#L5) |
| 2 | **API router** `Next.js route handler` | Single catch-all adapter: account/auth endpoints inline, other resources dispatched to puller/roadmap/promoter/tournament adapters. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/v1/[...path]/route.ts#L38) |
| 3 | **Request guard** `server/http.ts` | requestBody(): requires the Origin header to equal APP_ORIGIN; only when X-Acting-User/X-Support-Session headers are sent (except for support/end and sign-out) checks they still match the current identity; requires application/json and caps the body at 32 KB. authRateLimit() — called only by sign-in, sign-up and recover — consumes hashed per-source and per-account counters. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/http.ts#L11) |
| 4 | **Puller adapter** `server/puller-api.ts` | Routes pullers, challenges and affiliations. POSTs require a signed-in actor and an Idempotency-Key (public profile reads need neither); profile and photo writes always target the caller's own profile, never a posted id. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/puller-api.ts#L25) |
| 5 | **Puller service** `server/pullers.ts` | Profile/photo/challenge/affiliation transactions and public projections; photos are re-encoded with sharp. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/pullers.ts#L108) |
| 6 | **tournament-store** `server/tournament-store.ts` | Idempotency receipts, audit writer, event lock/revision helpers and the staff/entrant/public snapshot projections. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/tournament-store.ts#L48) |
| 7 | **withActor transaction** `server/database.ts` | Web-runtime database access: borrows a pooled connection, BEGINs, sets transaction-local actor/reason/real-actor/support/session settings, runs the work and COMMITs or rolls back (inserting a support.access audit row when acting under a support grant). The role is whatever DATABASE_URL supplies; /api/ready checks it is the restricted app_runtime role. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/pullers.ts#L190) |
| 8 | **Postgres: pullers** `Supabase Postgres` | Public puller profiles (optional JPEG photo), supermatch challenges and approved affiliations. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/db/migrations/20261027214717_puller_profiles_challenges_affiliations.sql#L14) |
| 9 | **Postgres: audit, receipts & sessions** `Supabase Postgres` | Idempotency receipt rows; profile saves also append puller.profile.updated audit events. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/tournament-store.ts#L79) |

**Transitions:**

- Puller & challenge screens (browser) → proxy.ts — POST {expectedRevision, data (base64)} *(http)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/components/puller-editor.tsx#L115)
- proxy.ts → API router — continues to the route; session refreshed first only if an sb-* cookie and Supabase env are present *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/proxy.ts#L14)
- API router → Request guard — requestBody(request) *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/v1/[...path]/route.ts#L37)
- API router → Puller adapter — pullerPost(path, request, body) *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/v1/[...path]/route.ts#L39)
- Request guard → Puller adapter — body parsed *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/v1/[...path]/route.ts#L38)
- Puller adapter → Puller service — savePuller / savePhoto / sendChallenge (Idempotency-Key) *(in-process ●)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/puller-api.ts#L36)
- Puller service → tournament-store — once(c, actor, key, {scope, input}) *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/pullers.ts#L192)
- Puller service → withActor transaction — withIdentity(actor, 'update own puller photograph') *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/pullers.ts#L190)
- withActor transaction → Postgres: pullers — select private.save_puller_photo(bytes, expectedRevision) *(sql ●)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/pullers.ts#L193)
- tournament-store → Postgres: audit, receipts & sessions — receipt_write *(sql)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/tournament-store.ts#L79)

## Pullers & promoters — Promoter announcement → notification outbox (when enabled) → local mailbox

A promoter owner/admin member (or a platform administrator, who must give a reason) publishes an update; the update row is always written and appears on the promoter profile. Follow emails are in the roadmap backlog (private.product_features 'follow_emails' is seeded false), so while the flag is off the promoter_update_email trigger calls private.enqueue_promoter_event, which returns immediately: NO notification event and NO deliveries are enqueued, follow requests are rejected with 409, and the operator mail pump exits without processing. Only when the flag is enabled (and the promoter is public) does the trigger enqueue a notification event plus one delivery per eligible follower, which the local-only pump then re-checks and sends to Mailpit.

**Entry:** browser form — `POST /api/v1/promoters/{id}/updates  →  npm run notifications:local`

**Current state:** Backlog by default: follow_emails is seeded false, so nothing is enqueued and the pump exits; the worker is not run

**Delivery:** Only when enabled: FOR UPDATE SKIP LOCKED claim, up to 5 attempts with capped backoff, stable Message-ID, List-Unsubscribe token

| # | component | what happens | source |
|---|---|---|---|
| 0 | **Promoter editor (browser)** `React client` | Promoter profile editor and announcement publisher for owners and administrators. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/components/promoter-editor.tsx#L119) |
| 1 | **proxy.ts** `Next.js proxy` | Matched via /api/v1/:path*. Refreshes the session and sets Cache-Control: private, no-store only if SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY are set and an sb-* cookie is present; otherwise the request passes through unchanged with no cache header. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/proxy.ts#L5) |
| 2 | **API router** `Next.js route handler` | Single catch-all adapter: account/auth endpoints inline, other resources dispatched to puller/roadmap/promoter/tournament adapters. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/v1/[...path]/route.ts#L41) |
| 3 | **Request guard** `server/http.ts` | requestBody(): requires the Origin header to equal APP_ORIGIN; only when X-Acting-User/X-Support-Session headers are sent (except for support/end and sign-out) checks they still match the current identity; requires application/json and caps the body at 32 KB. authRateLimit() — called only by sign-in, sign-up and recover — consumes hashed per-source and per-account counters. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/http.ts#L11) |
| 4 | **Promoter adapter** `server/promoter-api.ts` | Routes promoter directory, follow, profile and update endpoints. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/promoter-api.ts#L20) |
| 5 | **Promoter service** `server/promoters.ts` | Profile and announcement transactions require promoter owner/admin authority (private.lock_creation) or a platform administrator who gives a reason. Following is rejected with 409 while the follow-email flag is off; unfollowing is always allowed. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/promoters.ts#L151) |
| 6 | **tournament-store** `server/tournament-store.ts` | Idempotency receipts, audit writer, event lock/revision helpers and the staff/entrant/public snapshot projections. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/tournament-store.ts#L48) |
| 7 | **withActor transaction** `server/database.ts` | Web-runtime database access: borrows a pooled connection, BEGINs, sets transaction-local actor/reason/real-actor/support/session settings, runs the work and COMMITs or rolls back (inserting a support.access audit row when acting under a support grant). The role is whatever DATABASE_URL supplies; /api/ready checks it is the restricted app_runtime role. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/promoters.ts#L161) |
| 8 | **Postgres: promoters** `Supabase Postgres` | Promoter profiles, follows, announcements and the private notification/delivery outbox. Outbox rows are created only when follow_emails_enabled() is true and the promoter is public; while follow emails are in the backlog the promoter_updates trigger enqueues nothing. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/promoters.ts#L171) |
| 9 | **Operator: npm run notifications:local** `scripts/dispatch-promoter-emails.ts` | Operator-run local mailbox pump (one pass, or every 5 s with --watch). Prints that follow emails are in the backlog and exits without processing when the feature flag is off; fails if the loopback configuration is missing. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/scripts/dispatch-promoter-emails.ts#L11) |
| 10 | **promoter-mailer.ts** `scripts` | Local-only pump: requires loopback MIGRATION_DATABASE_URL, APP_ORIGIN and mailbox URLs; returns immediately (paused) if private.follow_emails_enabled() is false; otherwise claims one pending delivery at a time FOR UPDATE SKIP LOCKED, re-checks eligibility and follow generation, creates an opt-out token, sends, and retries up to 5 attempts. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/scripts/promoter-mailer.ts#L35) |
| 11 | **Local mailbox (Mailpit)** `local development` | Local Mailpit at LOCAL_MAILPIT_URL (default http://127.0.0.1:54324; loopback http only). The dispatcher posts to its /api/v1/send and never calls an external relay. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/scripts/promoter-mailer.ts#L103) |

**Transitions:**

- Promoter editor (browser) → proxy.ts — POST {kind, title, body, reason?} *(http)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/components/promoter-editor.tsx#L119)
- proxy.ts → API router — continues to the route; session refreshed first only if an sb-* cookie and Supabase env are present *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/proxy.ts#L14)
- API router → Request guard — requestBody(request) *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/v1/[...path]/route.ts#L37)
- API router → Promoter adapter — promoterPost(path, request, body) *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/v1/[...path]/route.ts#L41)
- Request guard → Promoter adapter — body parsed *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/v1/[...path]/route.ts#L41)
- Promoter adapter → Promoter service — publishPromoterUpdate(actor, id, input, key) *(in-process ●)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/promoter-api.ts#L52)
- Promoter service → tournament-store — once() *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/promoters.ts#L163)
- Promoter service → withActor transaction — withIdentity(actor, reason) *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/promoters.ts#L161)
- withActor transaction → Postgres: promoters — lock_creation · insert promoter_updates (trigger → enqueue_promoter_event: no-op while follow emails are off) *(sql ●)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/e857022a9e73137396f823940014bce5e90151da/saas/src/server/promoters.ts#L171)
- Operator: npm run notifications:local → promoter-mailer.ts — dispatchLocalPromoterEmails() *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/scripts/dispatch-promoter-emails.ts#L11)
- promoter-mailer.ts → Postgres: promoters — follow_emails_enabled() (pump exits if off) · claim one pending delivery FOR UPDATE SKIP LOCKED · mark sent/retry/failed *(sql)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/scripts/promoter-mailer.ts#L54)
- promoter-mailer.ts → Local mailbox (Mailpit) — POST /api/v1/send (local mailbox only) *(email ●)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/scripts/promoter-mailer.ts#L103)

## Public discovery — Public browse: events, pullers, promoters and roadmap

Public pages render on the server by calling service modules directly — no API hop. /events always reads the sample catalog; /pullers reads the community directory by default and the sample catalog only with ?view=samples; /organizations lists the promoter directory; /roadmap reads the roadmap. Guest reads run as withActor(null), signed-in reads as withIdentity. Sample queries use a fixed table/field allowlist and 24 rows per page (page capped at 1000). Platform administrators (not in a support session) can edit the roadmap through the API: item updates are revision-checked, phases are not.

**Entry:** browser — `GET /events · /pullers · /organizations · /roadmap (+ POST /api/v1/roadmap/items for platform administrators)`

**No private fields:** These queries select explicit display fields (puller_card, sample columns, roadmap fields); email and cell numbers are not selected, and puller profiles are listed only for active, confirmed, unbanned accounts

**Roadmap writes:** Platform administrators only (not in support); Idempotency-Key required; item updates need expectedRevision, new items start at 0

| # | component | what happens | source |
|---|---|---|---|
| 0 | **Browse pages (browser)** `Next.js App Router` | Public pages: /events (sample events), /pullers (community directory; sample pullers with ?view=samples), /organizations (promoter directory, plus workspaces and applications for signed-in users) and /promoters/{slug} profiles. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/pullers/page.tsx#L11) |
| 1 | **Roadmap board (browser)** `React client` | Public roadmap; administrators edit phases and items. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/components/roadmap-board.tsx#L299) |
| 2 | **proxy.ts** `Next.js proxy` | Matched via /api/v1/:path*. Refreshes the session and sets Cache-Control: private, no-store only if SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY are set and an sb-* cookie is present; otherwise the request passes through unchanged with no cache header. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/proxy.ts#L5) |
| 3 | **Server-rendered pages** `Next.js App Router` | Server components call server modules directly (no HTTP hop) after requireIdentity()/currentIdentity(). | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/roadmap/page.tsx#L13) |
| 4 | **API router** `Next.js route handler` | Single catch-all adapter: account/auth endpoints inline, other resources dispatched to puller/roadmap/promoter/tournament adapters. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/v1/[...path]/route.ts#L40) |
| 5 | **Request guard** `server/http.ts` | requestBody(): requires the Origin header to equal APP_ORIGIN; only when X-Acting-User/X-Support-Session headers are sent (except for support/end and sign-out) checks they still match the current identity; requires application/json and caps the body at 32 KB. authRateLimit() — called only by sign-in, sign-up and recover — consumes hashed per-source and per-account counters. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/http.ts#L11) |
| 6 | **Roadmap adapter** `server/roadmap-api.ts` | Public read; administrator-only writes with an Idempotency-Key. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/roadmap-api.ts#L8) |
| 7 | **Roadmap service** `server/roadmap.ts` | Roadmap writes require a platform administrator who is not in a support session and who passes private.can_manage_roadmap(); item updates are revision-checked (new items must start at revision 0); phase creation has no revision check. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/roadmap.ts#L31) |
| 8 | **Sample catalog** `server/sample-catalog.ts` | Fixed-allowlist, paginated reads of imported sample events and pullers. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/sample-catalog.ts#L5) |
| 9 | **Puller service** `server/pullers.ts` | pullerDirectory/pullerProfile project public puller fields with a fresh actor transaction. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/pullers.ts#L31) |
| 10 | **withActor transaction** `server/database.ts` | Web-runtime database access: borrows a pooled connection, BEGINs, sets transaction-local actor/reason/real-actor/support/session settings, runs the work and COMMITs or rolls back (inserting a support.access audit row when acting under a support grant). The role is whatever DATABASE_URL supplies; /api/ready checks it is the restricted app_runtime role. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/database.ts#L22) |
| 11 | **Postgres: roadmap & samples** `Supabase Postgres` | Public roadmap phases/items and imported sample events/pullers. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/db/migrations/20261027191606_site_roadmap_samples_and_email_backlog.sql#L43) |
| 12 | **Postgres: pullers** `Supabase Postgres` | Public puller directory projection (private.puller_directory). | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/pullers.ts#L37) |
| 13 | **Promoter service** `server/promoters.ts` | Profile and announcement transactions require promoter owner/admin authority (private.lock_creation) or a platform administrator who gives a reason. Following is rejected with 409 while the follow-email flag is off; unfollowing is always allowed. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/e857022a9e73137396f823940014bce5e90151da/saas/src/server/promoters.ts#L17) |
| 14 | **Postgres: promoters** `Supabase Postgres` | Promoter profiles, follows, announcements and the private notification/delivery outbox. Outbox rows are created only when follow_emails_enabled() is true and the promoter is public; while follow emails are in the backlog the promoter_updates trigger enqueues nothing. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/e857022a9e73137396f823940014bce5e90151da/saas/db/migrations/20261027180707_promoter_profiles_and_following.sql#L72) |

**Transitions:**

- Browse pages (browser) → Server-rendered pages — server component render (no API hop) *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/pullers/page.tsx#L26)
- Server-rendered pages → Sample catalog — sampleCatalog(kind, q, page) — /events always; /pullers only with ?view=samples *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/events/page.tsx#L17)
- Server-rendered pages → Puller service — pullerDirectory(q, page) — default /pullers view *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/pullers/page.tsx#L47)
- Server-rendered pages → Roadmap service — readRoadmap(actor) *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/roadmap/page.tsx#L13)
- Sample catalog → withActor transaction — withActor(null, null) *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/sample-catalog.ts#L12)
- Puller service → withActor transaction — context(actor): withIdentity \| withActor(null) *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/pullers.ts#L29)
- Roadmap service → withActor transaction — withIdentity \| withActor(null) *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/roadmap.ts#L29)
- withActor transaction → Postgres: roadmap & samples — select … from app.sample_events / roadmap_items *(sql ●)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/sample-catalog.ts#L28)
- withActor transaction → Postgres: pullers — select private.puller_directory($1,$2) *(sql)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/pullers.ts#L37)
- Roadmap board (browser) → proxy.ts — POST /api/v1/roadmap/items (admin) *(http)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/components/roadmap-board.tsx#L299)
- proxy.ts → API router — continues to the route; session refreshed first only if an sb-* cookie and Supabase env are present *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/proxy.ts#L14)
- API router → Request guard — requestBody(request) *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/v1/[...path]/route.ts#L37)
- Request guard → Roadmap adapter — roadmapPost(path, request, body) *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/v1/[...path]/route.ts#L40)
- Roadmap adapter → Roadmap service — saveRoadmapItem(actor, id, input, key) *(in-process ●)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/roadmap-api.ts#L22)
- Server-rendered pages → Promoter service — promoterDirectory(actor) — /organizations *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/e857022a9e73137396f823940014bce5e90151da/saas/src/app/organizations/page.tsx#L15)
- Promoter service → withActor transaction — withIdentity \| withActor(null) *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/e857022a9e73137396f823940014bce5e90151da/saas/src/server/promoters.ts#L26)
- withActor transaction → Postgres: promoters — select private.promoter_directory() *(sql)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/e857022a9e73137396f823940014bce5e90151da/saas/src/server/promoters.ts#L22)

## Operations & delivery — Operator import of labeled sample data

An operator imports sample event/puller JSON from local files (defaults ../additional_AW_data/events_2026.json and pullers_from_events.json, overridable with --events/--pullers) using MIGRATION_DATABASE_URL. Non-local databases require CONFIRM_HOSTED_SAMPLE_IMPORT=yes; files over 4 MB are rejected; data is normalised and written in one advisory-locked transaction that rolls back if the source files change during import. No accounts, ratings or registrations are created.

**Entry:** operator CLI — `npm run db:import:samples (CONFIRM_HOSTED_SAMPLE_IMPORT=yes for hosted)`

**Safety:** 4 MB cap, hash re-check, explicit confirmation for non-local hosts

| # | component | what happens | source |
|---|---|---|---|
| 0 | **Operator: npm run db:import:samples** `scripts/import-sample-data.ts` | Imports sample event/puller JSON from local files (defaults ../additional_AW_data/events_2026.json and pullers_from_events.json; override with --events/--pullers) into the sample_* tables using MIGRATION_DATABASE_URL; non-local hosts require CONFIRM_HOSTED_SAMPLE_IMPORT=yes. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/scripts/import-sample-data.ts#L9) |
| 1 | **Postgres: roadmap & samples** `Supabase Postgres` | Public roadmap phases/items and imported sample events/pullers. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/scripts/import-sample-data.ts#L44) |
| 2 | **Sample catalog** `server/sample-catalog.ts` | Served at /events, and at /pullers?view=samples, by the catalog reader. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/sample-catalog.ts#L5) |
| 3 | **Server-rendered pages** `Next.js App Router` | Public /events page renders the imported rows. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/events/page.tsx#L17) |

**Transitions:**

- Operator: npm run db:import:samples → Postgres: roadmap & samples — advisory lock · upsert sample_events / sample_pullers · commit *(sql ●)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/scripts/import-sample-data.ts#L44)
- Postgres: roadmap & samples → Sample catalog — ilike search · 24 rows per page *(sql)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/sample-catalog.ts#L28)
- Sample catalog → Server-rendered pages — {rows, count, page} *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/events/page.tsx#L17)

## Operations & delivery — Operator database migration

Operators apply the SQL files in db/migrations with MIGRATION_DATABASE_URL (required). A session advisory lock serialises runners; files run in filename order, each in its own transaction; the SHA-256 of each applied file (CRLF-normalised) is recorded, and a changed applied migration aborts the run. Additive-only migrations are a project policy, not enforced by the runner.

**Entry:** operator CLI — `npm run db:migrate (MIGRATION_DATABASE_URL)`

**Immutability:** private.schema_migrations stores each file's SHA-256; edits to applied files are refused

| # | component | what happens | source |
|---|---|---|---|
| 0 | **Operator: npm run db:migrate** `scripts/migrate.ts` | Applies the SQL files in db/migrations using MIGRATION_DATABASE_URL (required), a connection separate from the web runtime's DATABASE_URL. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/scripts/migrate.ts#L10) |
| 1 | **Postgres: schema + migrations** `Supabase Postgres` | DDL, RLS policies, SECURITY DEFINER functions and the SHA-256 migration ledger. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/scripts/migrate.ts#L25) |

**Transitions:**

- Operator: npm run db:migrate → Postgres: schema + migrations — advisory lock · verify hashes · BEGIN; run SQL; insert ledger row; COMMIT *(sql ●)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/scripts/migrate.ts#L45)

## Operations & delivery — Operator import of legacy Flask tournament data

An explicit operator import (applyLegacy) requires an active platform administrator and an existing promoter. It creates an archived, private tournament with divisions, participants, entries and bracket graphs, stores the source hash/snapshot in app.legacy_archives, checks that target counts reconcile with the source (rolling back otherwise) and records an audit event, all in one transaction. If the same source hash was already imported for that promoter, nothing is written and the existing tournament is reused.

**Entry:** operator CLI — `scripts/import-legacy.ts (applyLegacy)`

| # | component | what happens | source |
|---|---|---|---|
| 0 | **Operator: legacy import** `scripts/import-legacy.ts` | Reads normalised legacy Flask data and, for an active platform administrator and an existing promoter, creates an archived, private tournament; counts must reconcile or the transaction rolls back, and a source hash already imported for that promoter is reused. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/scripts/import-legacy.ts#L15) |
| 1 | **Postgres: tournaments** `Supabase Postgres` | Tournaments, divisions, participants, registration entries, private eligibility details, brackets, table assignments, competition events and legacy archives. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/scripts/import-legacy.ts#L55) |
| 2 | **Postgres: audit, receipts & sessions** `Supabase Postgres` | Audit event legacy.imported with the explicit read-only reason. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/scripts/import-legacy.ts#L118) |

**Transitions:**

- Operator: legacy import → Postgres: tournaments — insert archived tournament · divisions · participants · entries · brackets · legacy_archives *(sql ●)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/scripts/import-legacy.ts#L96)
- Operator: legacy import → Postgres: audit, receipts & sessions — insert audit_events(legacy.imported) *(sql)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/scripts/import-legacy.ts#L118)

## Operations & delivery — Versioned release → CI → Render deploy → readiness verification  `[audited write / identity-sensitive path]`

Publishing a non-draft, non-prerelease GitHub Release runs the full CI workflow on the tag; if it passes, the deploy job requires the tag to equal package.json's vX.Y.Z and the tagged commit to be an ancestor of origin/main, requires the RENDER_DEPLOY_HOOK secret and RENDER_SERVICE_URL variable, triggers the Render deploy hook for that exact commit, and polls /api/ready (up to 120 tries, 10 s apart) until the running service reports that commit, the package version, ready and configured. Branch pushes do not run this workflow.

**Entry:** release event — `release: published (v*.*.*) → .github/workflows/release.yml`

**Auto-Deploy:** render.yaml sets autoDeployTrigger: off (its comment notes existing services must also have Auto-Deploy turned off in Render Settings); this release workflow is the only deploy trigger defined in the repo

**Readiness:** ready only when configured: restricted app_runtime role + reachable Supabase Auth; the deploy script additionally requires the exact commit and version

| # | component | what happens | source |
|---|---|---|---|
| 0 | **GitHub Release published** `GitHub` | Release workflow trigger (release: published); the checks job runs only for non-draft, non-prerelease releases. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/.github/workflows/release.yml#L5) |
| 1 | **CI checks** `GitHub Actions` | Reusable workflow run on the release tag: lint, unit, real-PostgreSQL security checks, build, browser acceptance. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/.github/workflows/release.yml#L14) |
| 2 | **deploy-render.mjs** `GitHub Actions` | Requires RELEASE_TAG to equal package.json's vX.Y.Z, the tagged commit to be an ancestor of origin/main, and RENDER_DEPLOY_HOOK/RENDER_SERVICE_URL to be configured (otherwise it throws); posts the hook for that commit, then polls /api/ready up to 120 times at 10 s intervals for ready, version, commit and configured, failing if not reached. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/scripts/deploy-render.mjs#L44) |
| 3 | **Render** `Render` | Hosts the Node web service; a protected deploy hook starts a build of the exact released commit. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/scripts/deploy-render.mjs#L47) |
| 4 | **Readiness route** `Next.js route handler` | Returns ready=true (HTTP 200) only when configuration is complete, the DB connection is the restricted role (not superuser/bypassrls/owner of app.users) and Supabase Auth /auth/v1/health answers within 3 s; otherwise 503 with ready=false and no provider details. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/ready/route.ts#L9) |
| 5 | **Configuration** `server/config.ts` | Lazy zod validation of APP_ORIGIN, SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, DATABASE_URL and AUTH_PROVIDERS; configuration() throws if incomplete, and in production APP_ORIGIN must be HTTPS unless its host is localhost/127.0.0.1. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/ready/route.ts#L18) |
| 6 | **withActor transaction** `server/database.ts` | Web-runtime database access: borrows a pooled connection, BEGINs, sets transaction-local actor/reason/real-actor/support/session settings, runs the work and COMMITs or rolls back (inserting a support.access audit row when acting under a support grant). The role is whatever DATABASE_URL supplies; /api/ready checks it is the restricted app_runtime role. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/ready/route.ts#L13) |
| 7 | **Postgres: accounts** `Supabase Postgres` | Readiness query confirms the connected role is app_runtime and is not a superuser, bypassrls role or owner of app.users. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/ready/route.ts#L15) |
| 8 | **Supabase Auth** `Supabase` | Password/OAuth sign-in, sessions, JWT claims, recovery and confirmation. Hosted project in production, local stack in development. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/ready/route.ts#L19) |

**Transitions:**

- GitHub Release published → CI checks — workflow_call with ref = tag_name *(ci)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/.github/workflows/release.yml#L14)
- CI checks → deploy-render.mjs — needs: checks → deploy job (environment: production) *(ci)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/.github/workflows/release.yml#L18)
- deploy-render.mjs → Render — POST deploy hook ?ref=<commit> *(https ●)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/scripts/deploy-render.mjs#L47)
- deploy-render.mjs → Readiness route — poll GET /api/ready (≤120 tries × 10 s): ready ∧ version ∧ commit ∧ configured *(poll ●)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/scripts/deploy-render.mjs#L65)
- Readiness route → Configuration — isConfigured() / configuration() *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/ready/route.ts#L18)
- Readiness route → withActor transaction — withActor(null): runtime-role safety query *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/ready/route.ts#L13)
- withActor transaction → Postgres: accounts — select … from pg_roles join pg_class (app.users) *(sql)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/ready/route.ts#L15)
- Readiness route → Supabase Auth — GET /auth/v1/health (3 s timeout) *(https)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/ready/route.ts#L19)

## Operations & delivery — Platform liveness probe

Render probes /api/health (healthCheckPath in render.yaml). The route needs no infrastructure secret and reports status, version, commit and whether configuration is complete (isConfigured()); it does not touch the database or Auth, so a 200 does not prove either works.

**Entry:** platform probe — `GET /api/health (healthCheckPath)`

| # | component | what happens | source |
|---|---|---|---|
| 0 | **Render health check** `Render` | Platform liveness probe configured as healthCheckPath. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/render.yaml#L11) |
| 1 | **Health route** `Next.js route handler` | Liveness: returns status ok, version, commit and the configured flag with no-store; needs no secrets and makes no database or Auth call. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/health/route.ts#L8) |
| 2 | **Configuration** `server/config.ts` | Lazy zod validation of APP_ORIGIN, SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, DATABASE_URL and AUTH_PROVIDERS; configuration() throws if incomplete, and in production APP_ORIGIN must be HTTPS unless its host is localhost/127.0.0.1. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/health/route.ts#L15) |

**Transitions:**

- Render health check → Health route — GET /api/health *(http)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/render.yaml#L11)
- Health route → Configuration — isConfigured() *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/health/route.ts#L15)

