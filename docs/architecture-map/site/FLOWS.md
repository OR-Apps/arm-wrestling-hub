# Arm Wrestling Hub — request & data flow map

> How UI pages, API routes, operator CLIs and release automation reach Supabase Postgres, Supabase Auth and Render (traced at the pinned commit)

Generated reference for 20 flow(s). Every hop links to source at a pinned commit.

## Accounts & sessions — Sign-in and sign-up with email/password  `[audited write / identity-sensitive path]`

A visitor submits the sign-in or sign-up form. The router checks the configured Origin and rate limits, calls Supabase Auth, then verifies the resulting identity is an active app user before returning a redirect. Sign-up auto-confirms (email confirmation is deferred) and may store an optional private cell number.

**Entry:** browser form — `POST /api/v1/auth/sign-in · /auth/sign-up · /auth/recover`

**Password flow:** Supabase signInWithPassword / signUp; the browser only ever receives HttpOnly cookies.

**Abuse control:** Rate limits: 100/15 min per source and 12/15 min per account, hashed keys.

| # | component | what happens | source |
|---|---|---|---|
| 0 | **Auth forms (browser)** `React client` | ActionForm / SocialButtons client components POST JSON to /api/v1/auth/*; the server answers with a redirect target. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/components/forms.tsx#L26) |
| 1 | **proxy.ts** `Next.js proxy` | Refreshes Supabase session cookies before rendering and marks matched responses private/no-store; authorization is never decided from a cookie alone. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/proxy.ts#L5) |
| 2 | **API router** `Next.js route handler` | Single catch-all adapter: account/auth endpoints inline, other resources dispatched to puller/roadmap/promoter/tournament adapters. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/v1/[...path]/route.ts#L31) |
| 3 | **Request guard** `server/http.ts` | requestBody() enforces the configured Origin, JSON content type, 32 KB cap and support-session consistency; authRateLimit() hashes limiter keys. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/http.ts#L11) |
| 4 | **Postgres: audit, receipts & sessions** `Supabase Postgres` | Append-only audit events, request receipts, hashed rate-limit counters, session validity and support grants. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/db/migrations/0001_foundation.sql#L62) |
| 5 | **Supabase Auth** `Supabase` | Password/OAuth sign-in, sessions, JWT claims, recovery and confirmation. Hosted project in production, local stack in development. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/supabase.ts#L7) |
| 6 | **Identity resolver** `server/identity.ts` | Verifies the Supabase user and JWT claims, checks the live app.users activation and auth session, then applies any support grant. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/identity.ts#L13) |
| 7 | **withActor transaction** `server/database.ts` | Every query runs in a short transaction on the restricted app_runtime role with transaction-local actor/reason/support settings. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/database.ts#L22) |
| 8 | **Postgres: accounts** `Supabase Postgres` | Profiles, platform-admin flag, private contacts, promoter applications, organizations and memberships (RLS-protected). | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/db/migrations/0001_foundation.sql#L12) |

**Transitions:**

- Auth forms (browser) → proxy.ts — POST /api/v1/auth/sign-in \| sign-up \| recover *(http)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/[screen]/page.tsx#L178)
- proxy.ts → API router — request continues with refreshed cookies *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/proxy.ts#L14)
- API router → Request guard — requestBody(request) *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/v1/[...path]/route.ts#L37)
- Request guard → Postgres: audit, receipts & sessions — authRateLimit → consume_rate_limit(key, max, 900) *(sql)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/http.ts#L76)
- API router → Supabase Auth — signInWithPassword / signUp / resetPasswordForEmail *(https ●)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/v1/[...path]/route.ts#L78)
- API router → Identity resolver — currentIdentity() — active-user gate *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/v1/[...path]/route.ts#L84)
- Identity resolver → Supabase Auth — getUser() / getClaims() *(https)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/identity.ts#L16)
- API router → withActor transaction — withIdentity(): store signup contact *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/v1/[...path]/route.ts#L126)
- withActor transaction → Postgres: accounts — select private.collect_signup_contact($1,$2) *(sql ●)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/v1/[...path]/route.ts#L127)

## Accounts & sessions — Social sign-in and email-link return (PKCE)

Social sign-in starts at the API router, which asks Supabase for a provider URL (only for providers in AUTH_PROVIDERS). After the provider and Supabase redirect back, /auth/callback exchanges the single-use code for session cookies and redirects only to an allow-listed local destination. Email confirmation and password-recovery links return through the same route.

**Entry:** browser form — `POST /api/v1/auth/social → GET /auth/callback?code=…`

| # | component | what happens | source |
|---|---|---|---|
| 0 | **Auth forms (browser)** `React client` | SocialButtons POSTs the chosen provider and navigates to the returned provider URL. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/components/forms.tsx#L195) |
| 1 | **proxy.ts** `Next.js proxy` | Matches /api/v1/*, refreshes the Supabase session if sb-* cookies exist, and sets Cache-Control: private, no-store. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/proxy.ts#L5) |
| 2 | **API router** `Next.js route handler` | Single catch-all adapter: account/auth endpoints inline, other resources dispatched to puller/roadmap/promoter/tournament adapters. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/v1/[...path]/route.ts#L152) |
| 3 | **Supabase Auth** `Supabase` | Builds the provider authorization URL and later exchanges the PKCE code. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/v1/[...path]/route.ts#L159) |
| 4 | **Social identity providers** `OAuth` | Provider consent screen; returns the user to Supabase, which redirects to the app. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/v1/[...path]/route.ts#L154) |
| 5 | **Auth callback route** `Next.js route handler` | Exchanges the PKCE code on the server and redirects only to an allow-listed local path. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/auth/callback/route.ts#L14) |
| 6 | **Server-rendered pages** `Next.js App Router` | Server components call server modules directly (no HTTP hop) after requireIdentity()/currentIdentity(). | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/layout.tsx#L19) |
| 7 | **Request guard** `server/http.ts` | requestBody() enforces the configured Origin, JSON content type, 32 KB cap and support-session consistency; authRateLimit() hashes limiter keys. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/http.ts#L11) |

**Transitions:**

- Auth forms (browser) → proxy.ts — POST /api/v1/auth/social {provider} *(http)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/components/forms.tsx#L195)
- proxy.ts → API router — request continues with refreshed cookies *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/proxy.ts#L14)
- API router → Request guard — requestBody(request) *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/v1/[...path]/route.ts#L37)
- API router → Supabase Auth — signInWithOAuth({provider, redirectTo: /auth/callback}) *(https ●)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/v1/[...path]/route.ts#L159)
- Supabase Auth → Social identity providers — 302 to provider authorize URL (returned as {redirect}) *(https)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/v1/[...path]/route.ts#L168)
- Social identity providers → Auth callback route — provider → Supabase → 302 GET /auth/callback?code= *(https)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/auth/callback/route.ts#L11)
- Auth callback route → Supabase Auth — exchangeCodeForSession(code) *(https ●)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/auth/callback/route.ts#L14)
- Auth callback route → Server-rendered pages — 302 → authDestination(next \| hub-return) *(http)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/auth/callback/route.ts#L21)

## Accounts & sessions — Session refresh and identity resolution on every private page  `[audited write / identity-sensitive path]`

Each protected navigation passes through the proxy (cookie refresh), then a server component calls requireIdentity(). Identity is never trusted from a cookie: the Supabase user is verified, the JWT claims are verified, the app.users row must exist and be active, the Auth session must still be valid, and an optional support-grant cookie is resolved server-side.

**Entry:** browser — `GET /dashboard, /tournaments, /t/… (any page with sb-* cookies)`

**Layers:** proxy refresh → getUser → getClaims → app.users → valid_auth_session → resolve_support

**Cache policy:** Responses are private, no-store; React cache() dedupes identity per request only.

| # | component | what happens | source |
|---|---|---|---|
| 0 | **Signed-in page request (browser)** `Browser` | Any navigation carrying Supabase session cookies. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/proxy.ts#L37) |
| 1 | **proxy.ts** `Next.js proxy` | Matches /api/v1/*, refreshes the Supabase session if sb-* cookies exist, and sets Cache-Control: private, no-store. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/proxy.ts#L5) |
| 2 | **Supabase Auth** `Supabase` | Password/OAuth sign-in, sessions, JWT claims, recovery and confirmation. Hosted project in production, local stack in development. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/proxy.ts#L32) |
| 3 | **Server-rendered pages** `Next.js App Router` | Root layout and each page call currentIdentity()/requireIdentity(); a missing identity redirects to /sign-in. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/layout.tsx#L19) |
| 4 | **Identity resolver** `server/identity.ts` | Verifies the Supabase user and JWT claims, checks the live app.users activation and auth session, then applies any support grant. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/identity.ts#L13) |
| 5 | **withActor transaction** `server/database.ts` | Every query runs in a short transaction on the restricted app_runtime role with transaction-local actor/reason/support settings. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/database.ts#L22) |
| 6 | **Postgres: accounts** `Supabase Postgres` | app.users supplies display name, platform-admin flag and activation status. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/identity.ts#L21) |
| 7 | **Postgres: audit, receipts & sessions** `Supabase Postgres` | private.valid_auth_session and private.resolve_support check live session validity and any active support grant. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/identity.ts#L31) |

**Transitions:**

- Signed-in page request (browser) → proxy.ts — matched route (sb-* cookies present) *(http)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/proxy.ts#L37)
- proxy.ts → Supabase Auth — auth.getUser() — refresh tokens, rewrite cookies *(https)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/proxy.ts#L32)
- proxy.ts → Server-rendered pages — NextResponse.next() with refreshed cookies, private/no-store *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/proxy.ts#L33)
- Server-rendered pages → Identity resolver — currentIdentity() / requireIdentity() *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/layout.tsx#L19)
- Identity resolver → Supabase Auth — getUser() then getClaims() — must match, session_id required *(https ●)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/identity.ts#L26)
- Identity resolver → withActor transaction — withActor(userId): read profile, validate session, resolve support *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/identity.ts#L18)
- withActor transaction → Postgres: accounts — select … from app.users where id=$1 *(sql)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/identity.ts#L21)
- withActor transaction → Postgres: audit, receipts & sessions — private.valid_auth_session($1,$2) · private.resolve_support($1,$2) *(sql)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/identity.ts#L65)

## Accounts & sessions — Administrator support session (acting as a user)  `[audited write / identity-sensitive path]`

A platform administrator with a recent primary sign-in starts a reason-bound support session for a user. The server stores only the hash of an opaque token bound to the Auth session and sets an HttpOnly cookie; later requests resolve the grant live, and every support query is audited.

**Entry:** browser form — `POST /api/v1/support/start`

**Re-auth window:** requireRecentAdministrator: primary sign-in within 15 minutes

**Never from cookie:** The cookie is an opaque token; the acting-as user is resolved from the database grant.

| # | component | what happens | source |
|---|---|---|---|
| 0 | **User directory (admin browser)** `React client` | Platform-administrator user search, role edits and support-session launch. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/components/user-directory.tsx#L217) |
| 1 | **proxy.ts** `Next.js proxy` | Matches /api/v1/*, refreshes the Supabase session if sb-* cookies exist, and sets Cache-Control: private, no-store. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/proxy.ts#L5) |
| 2 | **API router** `Next.js route handler` | Dispatches support/* to the tournament adapter (isTournamentPath). | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/v1/[...path]/route.ts#L42) |
| 3 | **Request guard** `server/http.ts` | requestBody() enforces the configured Origin, JSON content type, 32 KB cap and support-session consistency; authRateLimit() hashes limiter keys. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/http.ts#L11) |
| 4 | **Tournament API adapter** `server/tournament-api.ts` | Parses ids/schemas and routes tournaments, public, users, support, memberships and user-lookup resources. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/tournament-api.ts#L66) |
| 5 | **Support sessions** `server/support.ts` | Administrator-initiated, reason-bound, time-limited acting-as grants bound to the Auth session via an opaque hashed cookie token. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/support.ts#L26) |
| 6 | **Identity resolver** `server/identity.ts` | realIdentity() ignores any existing support cookie so grants cannot chain. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/support.ts#L27) |
| 7 | **withActor transaction** `server/database.ts` | Every query runs in a short transaction on the restricted app_runtime role with transaction-local actor/reason/support settings. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/support.ts#L34) |
| 8 | **Postgres: audit, receipts & sessions** `Supabase Postgres` | private.start_support stores the hashed token, subject, reason and expiry; audit_events records support.access. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/support.ts#L35) |

**Transitions:**

- User directory (admin browser) → proxy.ts — POST /api/v1/support/start {userId, reason} *(http)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/components/user-directory.tsx#L217)
- proxy.ts → API router — request continues with refreshed cookies *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/proxy.ts#L14)
- API router → Request guard — requestBody(request) *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/v1/[...path]/route.ts#L37)
- API router → Tournament API adapter — tournamentPost(path, request, body) *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/v1/[...path]/route.ts#L43)
- Request guard → Tournament API adapter — body parsed *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/v1/[...path]/route.ts#L42)
- Tournament API adapter → Support sessions — requireRecentAdministrator → startSupport(userId, reason) *(in-process ●)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/tournament-api.ts#L79)
- Support sessions → Identity resolver — realIdentity() *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/support.ts#L27)
- Support sessions → withActor transaction — withIdentity(admin, reason) *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/support.ts#L34)
- withActor transaction → Postgres: audit, receipts & sessions — select private.start_support($1,$2,$3) *(sql ●)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/support.ts#L35)

## Accounts & sessions — Promoter application and administrator review

A signed-in user applies for a promoter workspace; the application row and an audit event are written in one actor transaction. A platform administrator approves or declines through private.review_application, which creates the organization on approval.

**Entry:** browser form — `POST /api/v1/promoter-applications · /promoter-applications/{id}/review`

| # | component | what happens | source |
|---|---|---|---|
| 0 | **Account screens (browser)** `React client` | Dashboard, profile and promoter-application forms rendered by the [screen] route and submitted through ActionForm. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/[screen]/page.tsx#L438) |
| 1 | **proxy.ts** `Next.js proxy` | Matches /api/v1/*, refreshes the Supabase session if sb-* cookies exist, and sets Cache-Control: private, no-store. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/proxy.ts#L5) |
| 2 | **API router** `Next.js route handler` | Single catch-all adapter: account/auth endpoints inline, other resources dispatched to puller/roadmap/promoter/tournament adapters. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/v1/[...path]/route.ts#L211) |
| 3 | **Request guard** `server/http.ts` | requestBody() enforces the configured Origin, JSON content type, 32 KB cap and support-session consistency; authRateLimit() hashes limiter keys. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/http.ts#L11) |
| 4 | **Identity resolver** `server/identity.ts` | Requires an active signed-in actor; review additionally requires is_platform_admin. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/v1/[...path]/route.ts#L175) |
| 5 | **withActor transaction** `server/database.ts` | Every query runs in a short transaction on the restricted app_runtime role with transaction-local actor/reason/support settings. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/v1/[...path]/route.ts#L213) |
| 6 | **Postgres: accounts** `Supabase Postgres` | Pending application insert, then private.review_application(approve) creates app.organizations and an owner membership. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/v1/[...path]/route.ts#L215) |
| 7 | **Postgres: audit, receipts & sessions** `Supabase Postgres` | audit_events: application.submitted / review reasons. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/v1/[...path]/route.ts#L219) |

**Transitions:**

- Account screens (browser) → proxy.ts — POST application (and admin review) *(http)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/[screen]/page.tsx#L438)
- proxy.ts → API router — request continues with refreshed cookies *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/proxy.ts#L14)
- API router → Request guard — requestBody(request) *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/v1/[...path]/route.ts#L37)
- API router → Identity resolver — currentIdentity() *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/v1/[...path]/route.ts#L175)
- API router → withActor transaction — withIdentity(actor, reason, …) *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/v1/[...path]/route.ts#L213)
- withActor transaction → Postgres: accounts — insert promoter_applications · select private.review_application($1,$2) *(sql ●)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/v1/[...path]/route.ts#L234)
- withActor transaction → Postgres: audit, receipts & sessions — insert audit_events(application.submitted) *(sql)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/v1/[...path]/route.ts#L219)

## Tournaments — Create a tournament (optionally publish and open registration)  `[audited write / identity-sensitive path]`

The wizard posts one request with an Idempotency-Key. Creation, class-preset seeding, the optional publish-and-open transition and the audit event commit together or not at all; a repeated key returns the original receipt.

**Entry:** browser form — `POST /api/v1/tournaments`

**Atomicity:** create + presets + registration_open in one transaction; failed deadline/class check leaves no partial event

**Idempotency:** once(): advisory lock + receipt hash on actor, payload and Idempotency-Key

| # | component | what happens | source |
|---|---|---|---|
| 0 | **Tournament wizard (browser)** `React client` | Promoter setup wizard: details, classes, schedule and optional open-registration, posted once with an Idempotency-Key. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/components/tournament-wizard.tsx#L135) |
| 1 | **proxy.ts** `Next.js proxy` | Matches /api/v1/*, refreshes the Supabase session if sb-* cookies exist, and sets Cache-Control: private, no-store. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/proxy.ts#L5) |
| 2 | **API router** `Next.js route handler` | Single catch-all adapter: account/auth endpoints inline, other resources dispatched to puller/roadmap/promoter/tournament adapters. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/v1/[...path]/route.ts#L42) |
| 3 | **Request guard** `server/http.ts` | requestBody() enforces the configured Origin, JSON content type, 32 KB cap and support-session consistency; authRateLimit() hashes limiter keys. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/http.ts#L11) |
| 4 | **Tournament API adapter** `server/tournament-api.ts` | Parses ids/schemas and routes tournaments, public, users, support, memberships and user-lookup resources. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/tournament-api.ts#L180) |
| 5 | **createTournament()** `server/tournaments.ts` | Atomic create (and optional publish/open) with creation lock, class presets and audit. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/tournaments.ts#L29) |
| 6 | **tournament-store** `server/tournament-store.ts` | Idempotency receipts, audit writer, event lock/revision helpers and the staff/entrant/public snapshot projections. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/tournament-store.ts#L48) |
| 7 | **withActor transaction** `server/database.ts` | Every query runs in a short transaction on the restricted app_runtime role with transaction-local actor/reason/support settings. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/tournaments.ts#L40) |
| 8 | **Postgres: tournaments** `Supabase Postgres` | Tournaments, divisions, participants, registration entries, private eligibility details, brackets, table assignments, competition events and legacy archives. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/db/migrations/20261027141320_tournament_registration_access.sql#L6) |
| 9 | **Postgres: audit, receipts & sessions** `Supabase Postgres` | Receipt row plus tournament.created / registration.open audit events. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/tournaments.ts#L126) |

**Transitions:**

- Tournament wizard (browser) → proxy.ts — POST {organizationId, name, dates, classPresets, openRegistration} *(http)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/components/tournament-wizard.tsx#L135)
- proxy.ts → API router — request continues with refreshed cookies *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/proxy.ts#L14)
- API router → Request guard — requestBody(request) *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/v1/[...path]/route.ts#L37)
- API router → Tournament API adapter — tournamentPost(path, request, body) *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/v1/[...path]/route.ts#L43)
- Request guard → Tournament API adapter — body parsed *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/v1/[...path]/route.ts#L42)
- Tournament API adapter → createTournament() — createTournament(actor, createTournamentSchema.parse(body), Idempotency-Key) *(in-process ●)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/tournament-api.ts#L182)
- createTournament() → withActor transaction — withIdentity(actor, reason) *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/tournaments.ts#L40)
- createTournament() → tournament-store — once(client, actor, requestId, input, work) *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/tournaments.ts#L44)
- withActor transaction → Postgres: tournaments — lock_creation · insert tournaments/divisions · promote to registration_open *(sql ●)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/tournaments.ts#L55)
- tournament-store → Postgres: audit, receipts & sessions — receipt_read / receipt_write · audit insert *(sql)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/tournament-store.ts#L79)

## Tournaments — Athlete self-registration for classes and arms  `[audited write / identity-sensitive path]`

A signed-in athlete registers from the public event link. The request must be for a published event, present the current revision and waiver, and pass eligibility for every selected class; capacity/waitlist, the participant identity and the private eligibility details are written under the event lock, then the revision is bumped.

**Entry:** browser form — `POST /api/v1/tournaments/{id}/register`

**Duplicate guard:** unique (division, participant); an existing active entry returns 409

**Concurrency:** private.lock_event + expectedRevision (412 on stale revision)

| # | component | what happens | source |
|---|---|---|---|
| 0 | **Tournament workspace (browser)** `React client` | TournamentWorkspace client: renders the event snapshot, polls for changes and posts commands/registrations through usePost(). | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/components/tournament-workspace.tsx#L43) |
| 1 | **proxy.ts** `Next.js proxy` | Matches /api/v1/*, refreshes the Supabase session if sb-* cookies exist, and sets Cache-Control: private, no-store. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/proxy.ts#L5) |
| 2 | **API router** `Next.js route handler` | Single catch-all adapter: account/auth endpoints inline, other resources dispatched to puller/roadmap/promoter/tournament adapters. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/v1/[...path]/route.ts#L42) |
| 3 | **Request guard** `server/http.ts` | requestBody() enforces the configured Origin, JSON content type, 32 KB cap and support-session consistency; authRateLimit() hashes limiter keys. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/http.ts#L11) |
| 4 | **Tournament API adapter** `server/tournament-api.ts` | Parses ids/schemas and routes tournaments, public, users, support, memberships and user-lookup resources. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/tournament-api.ts#L213) |
| 5 | **Registration service** `server/registration.ts` | Validates deadline, waiver, eligibility, capacity/waitlist and creates participant, entries and private eligibility details in one transaction. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/registration.ts#L38) |
| 6 | **tournament-store** `server/tournament-store.ts` | Idempotency receipts, audit writer, event lock/revision helpers and the staff/entrant/public snapshot projections. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/tournament-store.ts#L86) |
| 7 | **Eligibility rules** `domain` | Pure age/weight/guardian/date validation applied to every registration. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/domain/eligibility.ts#L84) |
| 8 | **withActor transaction** `server/database.ts` | Every query runs in a short transaction on the restricted app_runtime role with transaction-local actor/reason/support settings. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/registration.ts#L291) |
| 9 | **Postgres: tournaments** `Supabase Postgres` | event_participants, registration_entries (registered/waitlisted) and participant_private are upserted together. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/registration.ts#L240) |
| 10 | **Postgres: audit, receipts & sessions** `Supabase Postgres` | Receipt plus registration.self audit event. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/registration.ts#L276) |

**Transitions:**

- Tournament workspace (browser) → proxy.ts — POST {expectedRevision, registration} *(http)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/components/tournament-workspace.tsx#L490)
- proxy.ts → API router — request continues with refreshed cookies *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/proxy.ts#L14)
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

Staff search eligible account names (rate-limited and audited), then register the athlete — as a linked account or a walk-in — through the same tournament command pipeline and the same registerEntries() rules as self-registration.

**Entry:** browser — `POST …/registration-accounts/search → POST …/commands (registration.account | registration.assisted)`

| # | component | what happens | source |
|---|---|---|---|
| 0 | **Tournament workspace (browser)** `React client` | TournamentWorkspace client: renders the event snapshot, polls for changes and posts commands/registrations through usePost(). | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/components/registration-account-picker.tsx#L42) |
| 1 | **proxy.ts** `Next.js proxy` | Matches /api/v1/*, refreshes the Supabase session if sb-* cookies exist, and sets Cache-Control: private, no-store. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/proxy.ts#L5) |
| 2 | **API router** `Next.js route handler` | Single catch-all adapter: account/auth endpoints inline, other resources dispatched to puller/roadmap/promoter/tournament adapters. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/v1/[...path]/route.ts#L42) |
| 3 | **Request guard** `server/http.ts` | requestBody() enforces the configured Origin, JSON content type, 32 KB cap and support-session consistency; authRateLimit() hashes limiter keys. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/http.ts#L11) |
| 4 | **Tournament API adapter** `server/tournament-api.ts` | Parses ids/schemas and routes tournaments, public, users, support, memberships and user-lookup resources. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/tournament-api.ts#L86) |
| 5 | **Registration account search** `server/registration-accounts.ts` | Staff search of eligible account names with a per-actor rate limit and audit. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/registration-accounts.ts#L12) |
| 6 | **runTournamentCommand()** `server/tournament-commands.ts` | One aggregate transaction per command: event lock, expected revision, capability check, mutation, revision bump, audit and competition event. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/tournament-commands.ts#L217) |
| 7 | **Registration service** `server/registration.ts` | Validates deadline, waiver, eligibility, capacity/waitlist and creates participant, entries and private eligibility details in one transaction. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/tournament-commands.ts#L550) |
| 8 | **withActor transaction** `server/database.ts` | Every query runs in a short transaction on the restricted app_runtime role with transaction-local actor/reason/support settings. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/registration-accounts.ts#L17) |
| 9 | **Postgres: tournaments** `Supabase Postgres` | private.search_registration_accounts returns display fields only; registration_account_identity links or creates the event participant. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/registration-accounts.ts#L39) |
| 10 | **Postgres: audit, receipts & sessions** `Supabase Postgres` | Per-actor rate limit counter and audit events. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/registration-accounts.ts#L53) |

**Transitions:**

- Tournament workspace (browser) → proxy.ts — POST search {query, offset} · POST commands *(http)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/components/registration-account-picker.tsx#L42)
- proxy.ts → API router — request continues with refreshed cookies *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/proxy.ts#L14)
- API router → Request guard — requestBody(request) *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/v1/[...path]/route.ts#L37)
- API router → Tournament API adapter — tournamentPost() *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/v1/[...path]/route.ts#L43)
- Request guard → Tournament API adapter — body parsed *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/v1/[...path]/route.ts#L42)
- Tournament API adapter → Registration account search — searchRegistrationAccounts(actor, eventId, query) *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/tournament-api.ts#L89)
- Tournament API adapter → runTournamentCommand() — runTournamentCommand(actor, id, revision, command, key) *(in-process ●)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/tournament-api.ts#L204)
- runTournamentCommand() → Registration service — registerEntries(…, assisted=true, accountProfileId?) *(in-process ●)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/tournament-commands.ts#L550)
- Registration account search → withActor transaction — withIdentity + permission(registration.manage) *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/registration-accounts.ts#L21)
- withActor transaction → Postgres: tournaments — search_registration_accounts · registration_account_identity · insert registration_entries *(sql ●)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/registration-accounts.ts#L39)
- withActor transaction → Postgres: audit, receipts & sessions — consume_rate_limit(60/min) · audit(registration.accounts.searched) *(sql)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/registration-accounts.ts#L31)
- runTournamentCommand() → withActor transaction — withIdentity(actor, reason) — command transaction *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/tournament-commands.ts#L226)
- Registration service → withActor transaction — queries run on the command transaction client (registration_account_identity, entries) *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/registration.ts#L109)

## Tournaments — Run a bracket: start, call tables, score and finalize  `[audited write / identity-sensitive path]`

Every competition change is a tournament command. After the event lock and expected-revision check and a capability re-check, the command mutates brackets/table assignments/results, bumps the revision, writes an audit row and a competition event, and stores the receipt — all in one transaction. The bracket math itself is a pure domain module.

**Entry:** browser — `POST /api/v1/tournaments/{id}/commands (bracket.start · table.assign · match.score · bracket.finalize)`

**Command capability map:** bracket.manage / table.manage / match.record / results.publish / match.correct

**Draw:** createDraw(roster, random 256-bit seed) then generateGraph(draw)

| # | component | what happens | source |
|---|---|---|---|
| 0 | **Tournament workspace (browser)** `React client` | TournamentWorkspace client: renders the event snapshot, polls for changes and posts commands/registrations through usePost(). | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/components/tournament-workspace.tsx#L192) |
| 1 | **proxy.ts** `Next.js proxy` | Matches /api/v1/*, refreshes the Supabase session if sb-* cookies exist, and sets Cache-Control: private, no-store. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/proxy.ts#L5) |
| 2 | **API router** `Next.js route handler` | Single catch-all adapter: account/auth endpoints inline, other resources dispatched to puller/roadmap/promoter/tournament adapters. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/v1/[...path]/route.ts#L42) |
| 3 | **Request guard** `server/http.ts` | requestBody() enforces the configured Origin, JSON content type, 32 KB cap and support-session consistency; authRateLimit() hashes limiter keys. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/http.ts#L11) |
| 4 | **Tournament API adapter** `server/tournament-api.ts` | Parses ids/schemas and routes tournaments, public, users, support, memberships and user-lookup resources. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/tournament-api.ts#L201) |
| 5 | **runTournamentCommand()** `server/tournament-commands.ts` | One aggregate transaction per command: event lock, expected revision, capability check, mutation, revision bump, audit and competition event. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/tournament-commands.ts#L217) |
| 6 | **tournament-store** `server/tournament-store.ts` | Idempotency receipts, audit writer, event lock/revision helpers and the staff/entrant/public snapshot projections. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/tournament-store.ts#L86) |
| 7 | **Bracket engine** `domain` | createDraw/generateGraph on bracket.start, recordWinner on match.score, correction on match.undo. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/domain/bracket.ts#L245) |
| 8 | **withActor transaction** `server/database.ts` | Every query runs in a short transaction on the restricted app_runtime role with transaction-local actor/reason/support settings. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/tournament-commands.ts#L226) |
| 9 | **Postgres: tournaments** `Supabase Postgres` | brackets (draw + graph + ruleset snapshot), table_assignments, participant_reservations and competition_events. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/tournament-commands.ts#L697) |
| 10 | **Postgres: audit, receipts & sessions** `Supabase Postgres` | Receipt and per-command audit row. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/tournament-commands.ts#L969) |

**Transitions:**

- Tournament workspace (browser) → proxy.ts — POST {expectedRevision, command} *(http)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/components/tournament-workspace.tsx#L192)
- proxy.ts → API router — request continues with refreshed cookies *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/proxy.ts#L14)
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

A printed/QR link renders the public projection on the server; the hydrated client then polls the (public or staff) snapshot endpoint with If-None-Match. The ETag combines revision, current capability string and actor/support identity so stale authority is never served from cache; unchanged data answers 304.

**Entry:** browser — `GET /t/{id}/live · /results · /register  then  GET /api/v1/public/tournaments/{id}`

**Privacy:** Unpublished events return 404 to the public projection; entrants see only their own registration

**Cache:** private, no-store plus ETag conditional requests

| # | component | what happens | source |
|---|---|---|---|
| 0 | **Public event pages (browser)** `Next.js App Router` | Printable/QR public links for registration, entrants, brackets and live tables; always rendered from the public projection. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/t/[id]/[view]/page.tsx#L5) |
| 1 | **Tournament workspace (browser)** `React client` | Polls the snapshot while the tab is visible and merges only newer revisions. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/components/tournament-workspace.tsx#L112) |
| 2 | **PublicTournamentPage** `server/public-tournament-page.tsx` | Renders the whitelisted public snapshot even for signed-in administrators. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/public-tournament-page.tsx#L9) |
| 3 | **proxy.ts** `Next.js proxy` | Matches /api/v1/*, refreshes the Supabase session if sb-* cookies exist, and sets Cache-Control: private, no-store. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/proxy.ts#L5) |
| 4 | **API router** `Next.js route handler` | Single catch-all adapter: account/auth endpoints inline, other resources dispatched to puller/roadmap/promoter/tournament adapters. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/v1/[...path]/route.ts#L300) |
| 5 | **Tournament API adapter** `server/tournament-api.ts` | Parses ids/schemas and routes tournaments, public, users, support, memberships and user-lookup resources. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/tournament-api.ts#L229) |
| 6 | **tournament-store** `server/tournament-store.ts` | Idempotency receipts, audit writer, event lock/revision helpers and the staff/entrant/public snapshot projections. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/tournament-store.ts#L173) |
| 7 | **withActor transaction** `server/database.ts` | Every query runs in a short transaction on the restricted app_runtime role with transaction-local actor/reason/support settings. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/tournament-store.ts#L281) |
| 8 | **Postgres: tournaments** `Supabase Postgres` | private.public_snapshot returns a whitelisted public/live projection; event_setup_projection adds rules, agenda and visibility. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/tournament-store.ts#L289) |

**Transitions:**

- Public event pages (browser) → PublicTournamentPage — <PublicTournamentPage id view/> *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/t/[id]/[view]/page.tsx#L20)
- PublicTournamentPage → tournament-store — eventSnapshot(id, actor, publicOnly=true) *(in-process ●)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/public-tournament-page.tsx#L28)
- Tournament workspace (browser) → proxy.ts — GET snapshot (If-None-Match) *(poll)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/components/tournament-workspace.tsx#L112)
- proxy.ts → API router — request continues *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/proxy.ts#L14)
- API router → Tournament API adapter — tournamentGet(path, request) *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/v1/[...path]/route.ts#L328)
- Tournament API adapter → tournament-store — eventSnapshot() after ETag check *(in-process ●)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/tournament-api.ts#L266)
- Tournament API adapter → withActor transaction — revision + can_tournament ETag probe (withIdentity / withActor) *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/tournament-api.ts#L238)
- tournament-store → withActor transaction — withActor(null) for guests · withIdentity for signed-in *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/tournament-store.ts#L281)
- withActor transaction → Postgres: tournaments — select private.public_snapshot($1) *(sql ●)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/tournament-store.ts#L289)

## Tournaments — Staff export (CSV/JSON) and registration QR/flyer

Staff with the matching capability download the roster export or the registration QR. Each read re-checks capability inside the actor transaction and writes an audit event; the QR is generated server-side from the configured APP_ORIGIN, never a Host header.

**Entry:** browser — `GET /api/v1/tournaments/{id}/export?format= · /registration-share · /qr.svg`

| # | component | what happens | source |
|---|---|---|---|
| 0 | **Tournament workspace (browser)** `React client` | TournamentWorkspace client: renders the event snapshot, polls for changes and posts commands/registrations through usePost(). | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/components/registration-share.tsx#L22) |
| 1 | **proxy.ts** `Next.js proxy` | Matches /api/v1/*, refreshes the Supabase session if sb-* cookies exist, and sets Cache-Control: private, no-store. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/proxy.ts#L5) |
| 2 | **API router** `Next.js route handler` | Single catch-all adapter: account/auth endpoints inline, other resources dispatched to puller/roadmap/promoter/tournament adapters. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/v1/[...path]/route.ts#L300) |
| 3 | **Tournament API adapter** `server/tournament-api.ts` | Parses ids/schemas and routes tournaments, public, users, support, memberships and user-lookup resources. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/tournament-api.ts#L421) |
| 4 | **withActor transaction** `server/database.ts` | Every query runs in a short transaction on the restricted app_runtime role with transaction-local actor/reason/support settings. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/tournament-api.ts#L427) |
| 5 | **Postgres: tournaments** `Supabase Postgres` | private.export_event / private.public_snapshot projections used for download and flyer. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/tournament-api.ts#L431) |
| 6 | **Postgres: audit, receipts & sessions** `Supabase Postgres` | Audit rows: tournament.export, registration.share.read. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/tournament-api.ts#L441) |
| 7 | **Configuration** `server/config.ts` | Lazy validation of APP_ORIGIN, SUPABASE_*, DATABASE_URL and AUTH_PROVIDERS; HTTPS enforced in production. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/config.ts#L12) |

**Transitions:**

- Tournament workspace (browser) → proxy.ts — GET export / registration-share *(http)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/components/registration-share.tsx#L22)
- proxy.ts → API router — request continues *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/proxy.ts#L14)
- API router → Tournament API adapter — tournamentGet(path, request) *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/v1/[...path]/route.ts#L328)
- Tournament API adapter → withActor transaction — withIdentity + permission(tournament.export \| registration.share) *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/tournament-api.ts#L429)
- Tournament API adapter → Configuration — registrationUrl(APP_ORIGIN, eventId) → QR SVG *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/tournament-api.ts#L369)
- withActor transaction → Postgres: tournaments — select private.export_event($1) *(sql ●)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/tournament-api.ts#L431)
- withActor transaction → Postgres: audit, receipts & sessions — audit(tournament.export) *(sql)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/tournament-api.ts#L441)

## Tournaments — Move a tournament to Trash and restore it  `[audited write / identity-sensitive path]`

Owners/administrators trash or restore an event with a typed confirmation, the expected revision and an Idempotency-Key. Cleanup is an aggregate-locked SQL mutation under the same receipt protocol; entries and results are preserved.

**Entry:** browser form — `POST /api/v1/tournaments/{id}/trash · /restore`

**Recoverable:** Trash hides but never deletes entries, brackets or results

| # | component | what happens | source |
|---|---|---|---|
| 0 | **Tournament workspace (browser)** `React client` | TournamentWorkspace client: renders the event snapshot, polls for changes and posts commands/registrations through usePost(). | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/components/tournament-trash.tsx#L47) |
| 1 | **proxy.ts** `Next.js proxy` | Matches /api/v1/*, refreshes the Supabase session if sb-* cookies exist, and sets Cache-Control: private, no-store. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/proxy.ts#L5) |
| 2 | **API router** `Next.js route handler` | Single catch-all adapter: account/auth endpoints inline, other resources dispatched to puller/roadmap/promoter/tournament adapters. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/v1/[...path]/route.ts#L42) |
| 3 | **Request guard** `server/http.ts` | requestBody() enforces the configured Origin, JSON content type, 32 KB cap and support-session consistency; authRateLimit() hashes limiter keys. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/http.ts#L11) |
| 4 | **Tournament API adapter** `server/tournament-api.ts` | Parses ids/schemas and routes tournaments, public, users, support, memberships and user-lookup resources. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/tournament-api.ts#L191) |
| 5 | **tournament-store** `server/tournament-store.ts` | Idempotency receipts, audit writer, event lock/revision helpers and the staff/entrant/public snapshot projections. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/tournament-store.ts#L48) |
| 6 | **withActor transaction** `server/database.ts` | Every query runs in a short transaction on the restricted app_runtime role with transaction-local actor/reason/support settings. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/tournament-trash.ts#L27) |
| 7 | **Postgres: tournaments** `Supabase Postgres` | private.change_tournament_trash locks the aggregate, checks owner/admin authority and the confirmation, then flips the trashed state and bumps the revision. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/tournament-trash.ts#L31) |
| 8 | **Postgres: audit, receipts & sessions** `Supabase Postgres` | Receipt (and audit inside the SQL function). | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/tournament-store.ts#L79) |

**Transitions:**

- Tournament workspace (browser) → proxy.ts — POST {expectedRevision, confirmation, reason} *(http)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/components/tournament-trash.tsx#L47)
- proxy.ts → API router — request continues with refreshed cookies *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/proxy.ts#L14)
- API router → Request guard — requestBody(request) *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/v1/[...path]/route.ts#L37)
- API router → Tournament API adapter — tournamentPost() *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/v1/[...path]/route.ts#L43)
- Request guard → Tournament API adapter — body parsed *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/v1/[...path]/route.ts#L42)
- Tournament API adapter → tournament-store — changeTournamentTrash(actor, id, input, restore, key) → once() *(in-process ●)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/tournament-api.ts#L193)
- tournament-store → withActor transaction — withIdentity(actor, reason) *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/tournament-trash.ts#L27)
- withActor transaction → Postgres: tournaments — select private.change_tournament_trash($1,$2,$3,$4) *(sql ●)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/tournament-trash.ts#L31)
- tournament-store → Postgres: audit, receipts & sessions — receipt_read / receipt_write *(sql)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/tournament-store.ts#L79)

## Pullers & promoters — Puller profile, photo upload and supermatch challenge

Owned writes always target the caller's own profile. Photos are base64-decoded, size/format checked, decoded with a pixel limit and re-encoded to a 192px JPEG with sharp before the private function stores the bytes. Challenges follow a request/accept lifecycle with revision checks.

**Entry:** browser form — `POST /api/v1/pullers/me · /pullers/me/photo · /challenges`

**Photo pipeline:** ≤21 KB upload, JPEG/PNG/WebP only, 1 MP decode limit, EXIF stripped by re-encode

| # | component | what happens | source |
|---|---|---|---|
| 0 | **Puller & challenge screens (browser)** `React client` | Puller profile editor, photo upload, affiliation and supermatch challenge forms. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/components/puller-editor.tsx#L115) |
| 1 | **proxy.ts** `Next.js proxy` | Matches /api/v1/*, refreshes the Supabase session if sb-* cookies exist, and sets Cache-Control: private, no-store. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/proxy.ts#L5) |
| 2 | **API router** `Next.js route handler` | Single catch-all adapter: account/auth endpoints inline, other resources dispatched to puller/roadmap/promoter/tournament adapters. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/v1/[...path]/route.ts#L38) |
| 3 | **Request guard** `server/http.ts` | requestBody() enforces the configured Origin, JSON content type, 32 KB cap and support-session consistency; authRateLimit() hashes limiter keys. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/http.ts#L11) |
| 4 | **Puller adapter** `server/puller-api.ts` | Routes pullers, challenges and affiliations; owned writes always use the caller's identity, never a posted id. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/puller-api.ts#L25) |
| 5 | **Puller service** `server/pullers.ts` | Profile/photo/challenge/affiliation transactions and public projections; photos are re-encoded with sharp. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/pullers.ts#L108) |
| 6 | **tournament-store** `server/tournament-store.ts` | Idempotency receipts, audit writer, event lock/revision helpers and the staff/entrant/public snapshot projections. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/tournament-store.ts#L48) |
| 7 | **withActor transaction** `server/database.ts` | Every query runs in a short transaction on the restricted app_runtime role with transaction-local actor/reason/support settings. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/pullers.ts#L190) |
| 8 | **Postgres: pullers** `Supabase Postgres` | Public puller profiles (optional JPEG photo), supermatch challenges and approved affiliations. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/db/migrations/20261027214717_puller_profiles_challenges_affiliations.sql#L14) |
| 9 | **Postgres: audit, receipts & sessions** `Supabase Postgres` | Idempotency receipt rows; profile saves also append puller.profile.updated audit events. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/tournament-store.ts#L79) |

**Transitions:**

- Puller & challenge screens (browser) → proxy.ts — POST {expectedRevision, data (base64)} *(http)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/components/puller-editor.tsx#L115)
- proxy.ts → API router — request continues with refreshed cookies *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/proxy.ts#L14)
- API router → Request guard — requestBody(request) *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/v1/[...path]/route.ts#L37)
- API router → Puller adapter — pullerPost(path, request, body) *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/v1/[...path]/route.ts#L39)
- Request guard → Puller adapter — body parsed *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/v1/[...path]/route.ts#L38)
- Puller adapter → Puller service — savePuller / savePhoto / sendChallenge (Idempotency-Key) *(in-process ●)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/puller-api.ts#L36)
- Puller service → tournament-store — once(c, actor, key, {scope, input}) *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/pullers.ts#L192)
- Puller service → withActor transaction — withIdentity(actor, 'update own puller photograph') *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/pullers.ts#L190)
- withActor transaction → Postgres: pullers — select private.save_puller_photo(bytes, expectedRevision) *(sql ●)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/pullers.ts#L193)
- tournament-store → Postgres: audit, receipts & sessions — receipt_write *(sql)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/tournament-store.ts#L79)

## Pullers & promoters — Promoter announcement → notification outbox → local mailbox

A promoter owner (or administrator, with a reason) publishes an update. A database trigger enqueues a notification event and per-follower deliveries. Follow emails are currently in the roadmap backlog, so follow endpoints return 409 and the operator mail pump refuses to process deliveries; when enabled, the pump re-checks eligibility and sends to the local Mailpit mailbox only.

**Entry:** browser form — `POST /api/v1/promoters/{id}/updates  →  npm run notifications:local`

**Current state:** Backlog: private.follow_emails_enabled() is false; worker is not run

**Delivery:** FOR UPDATE SKIP LOCKED, bounded retries, stable Message-ID, List-Unsubscribe token

| # | component | what happens | source |
|---|---|---|---|
| 0 | **Promoter editor (browser)** `React client` | Promoter profile editor and announcement publisher for owners and administrators. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/components/promoter-editor.tsx#L119) |
| 1 | **proxy.ts** `Next.js proxy` | Matches /api/v1/*, refreshes the Supabase session if sb-* cookies exist, and sets Cache-Control: private, no-store. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/proxy.ts#L5) |
| 2 | **API router** `Next.js route handler` | Single catch-all adapter: account/auth endpoints inline, other resources dispatched to puller/roadmap/promoter/tournament adapters. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/v1/[...path]/route.ts#L41) |
| 3 | **Request guard** `server/http.ts` | requestBody() enforces the configured Origin, JSON content type, 32 KB cap and support-session consistency; authRateLimit() hashes limiter keys. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/http.ts#L11) |
| 4 | **Promoter adapter** `server/promoter-api.ts` | Routes promoter directory, follow, profile and update endpoints. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/promoter-api.ts#L20) |
| 5 | **Promoter service** `server/promoters.ts` | Profile and announcement transactions; follow endpoints are gated by the follow-email feature flag. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/promoters.ts#L151) |
| 6 | **tournament-store** `server/tournament-store.ts` | Idempotency receipts, audit writer, event lock/revision helpers and the staff/entrant/public snapshot projections. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/tournament-store.ts#L48) |
| 7 | **withActor transaction** `server/database.ts` | Every query runs in a short transaction on the restricted app_runtime role with transaction-local actor/reason/support settings. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/promoters.ts#L161) |
| 8 | **Postgres: promoters** `Supabase Postgres` | promoter_updates insert fires trigger promoter_update_email → private.enqueue_promoter_event → promoter_email_deliveries (one per active follower). | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/promoters.ts#L171) |
| 9 | **Operator: npm run notifications:local** `scripts/dispatch-promoter-emails.ts` | Local mailbox pump for queued promoter notification deliveries (paused while follow emails are in the backlog). | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/scripts/dispatch-promoter-emails.ts#L11) |
| 10 | **promoter-mailer.ts** `scripts` | SKIP LOCKED delivery loop with eligibility re-check, opt-out token creation and bounded retries. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/scripts/promoter-mailer.ts#L35) |
| 11 | **Local mailbox (Mailpit)** `local development` | Local-only message store; this path never releases mail to an external SMTP relay. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/scripts/promoter-mailer.ts#L103) |

**Transitions:**

- Promoter editor (browser) → proxy.ts — POST {kind, title, body, reason?} *(http)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/components/promoter-editor.tsx#L119)
- proxy.ts → API router — request continues with refreshed cookies *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/proxy.ts#L14)
- API router → Request guard — requestBody(request) *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/v1/[...path]/route.ts#L37)
- API router → Promoter adapter — promoterPost(path, request, body) *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/v1/[...path]/route.ts#L41)
- Request guard → Promoter adapter — body parsed *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/v1/[...path]/route.ts#L41)
- Promoter adapter → Promoter service — publishPromoterUpdate(actor, id, input, key) *(in-process ●)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/promoter-api.ts#L52)
- Promoter service → tournament-store — once() *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/promoters.ts#L163)
- Promoter service → withActor transaction — withIdentity(actor, reason) *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/promoters.ts#L161)
- withActor transaction → Postgres: promoters — lock_creation · insert promoter_updates → trigger enqueues deliveries *(sql ●)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/promoters.ts#L171)
- Operator: npm run notifications:local → promoter-mailer.ts — dispatchLocalPromoterEmails() *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/scripts/dispatch-promoter-emails.ts#L11)
- promoter-mailer.ts → Postgres: promoters — follow_emails_enabled · claim pending delivery FOR UPDATE SKIP LOCKED · mark sent *(sql)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/scripts/promoter-mailer.ts#L54)
- promoter-mailer.ts → Local mailbox (Mailpit) — POST /api/v1/send (local mailbox only) *(email ●)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/scripts/promoter-mailer.ts#L103)

## Public discovery — Public browse: events, pullers, promoters and roadmap

Public pages render on the server by calling service modules directly — no API hop. Sample events/pullers come from a fixed-allowlist, paginated query; the roadmap and promoter directory use the actor-aware projections (guest reads run as withActor(null)). Administrators can additionally edit the roadmap through the API with revision checks.

**Entry:** browser — `GET /events · /pullers · /promoters · /roadmap  (+ POST /api/v1/roadmap/items for admins)`

**No private fields:** Projections enumerate display fields; contact details are never selected

**Roadmap writes:** Administrators only, Idempotency-Key and expectedRevision

| # | component | what happens | source |
|---|---|---|---|
| 0 | **Browse pages (browser)** `Next.js App Router` | Public directory pages for imported sample events/pullers, puller profiles and promoters. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/pullers/page.tsx#L11) |
| 1 | **Roadmap board (browser)** `React client` | Public roadmap; administrators edit phases and items. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/components/roadmap-board.tsx#L299) |
| 2 | **proxy.ts** `Next.js proxy` | Matches /api/v1/*, refreshes the Supabase session if sb-* cookies exist, and sets Cache-Control: private, no-store. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/proxy.ts#L5) |
| 3 | **Server-rendered pages** `Next.js App Router` | Server components call server modules directly (no HTTP hop) after requireIdentity()/currentIdentity(). | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/roadmap/page.tsx#L13) |
| 4 | **API router** `Next.js route handler` | Single catch-all adapter: account/auth endpoints inline, other resources dispatched to puller/roadmap/promoter/tournament adapters. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/v1/[...path]/route.ts#L40) |
| 5 | **Request guard** `server/http.ts` | requestBody() enforces the configured Origin, JSON content type, 32 KB cap and support-session consistency; authRateLimit() hashes limiter keys. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/http.ts#L11) |
| 6 | **Roadmap adapter** `server/roadmap-api.ts` | Public read; administrator-only writes with an Idempotency-Key. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/roadmap-api.ts#L8) |
| 7 | **Roadmap service** `server/roadmap.ts` | Revision-checked roadmap phase/item writes behind a current-admin SQL check. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/roadmap.ts#L31) |
| 8 | **Sample catalog** `server/sample-catalog.ts` | Fixed-allowlist, paginated reads of imported sample events and pullers. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/sample-catalog.ts#L5) |
| 9 | **Puller service** `server/pullers.ts` | pullerDirectory/pullerProfile project public puller fields with a fresh actor transaction. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/pullers.ts#L31) |
| 10 | **withActor transaction** `server/database.ts` | Every query runs in a short transaction on the restricted app_runtime role with transaction-local actor/reason/support settings. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/database.ts#L22) |
| 11 | **Postgres: roadmap & samples** `Supabase Postgres` | Public roadmap phases/items and imported sample events/pullers. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/db/migrations/20261027191606_site_roadmap_samples_and_email_backlog.sql#L43) |
| 12 | **Postgres: pullers** `Supabase Postgres` | Public puller directory projection (private.puller_directory). | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/pullers.ts#L37) |

**Transitions:**

- Browse pages (browser) → Server-rendered pages — server component render (no API hop) *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/pullers/page.tsx#L26)
- Server-rendered pages → Sample catalog — sampleCatalog(kind, q, page) *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/events/page.tsx#L17)
- Server-rendered pages → Puller service — pullerDirectory(q, page) *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/pullers/page.tsx#L47)
- Server-rendered pages → Roadmap service — readRoadmap(actor) *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/roadmap/page.tsx#L13)
- Sample catalog → withActor transaction — withActor(null, null) *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/sample-catalog.ts#L12)
- Puller service → withActor transaction — context(actor): withIdentity \| withActor(null) *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/pullers.ts#L29)
- Roadmap service → withActor transaction — withIdentity \| withActor(null) *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/roadmap.ts#L29)
- withActor transaction → Postgres: roadmap & samples — select … from app.sample_events / roadmap_items *(sql ●)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/sample-catalog.ts#L28)
- withActor transaction → Postgres: pullers — select private.puller_directory($1,$2) *(sql)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/pullers.ts#L37)
- Roadmap board (browser) → proxy.ts — POST /api/v1/roadmap/items (admin) *(http)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/components/roadmap-board.tsx#L299)
- proxy.ts → API router — request continues *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/proxy.ts#L14)
- API router → Request guard — requestBody(request) *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/v1/[...path]/route.ts#L37)
- Request guard → Roadmap adapter — roadmapPost(path, request, body) *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/v1/[...path]/route.ts#L40)
- Roadmap adapter → Roadmap service — saveRoadmapItem(actor, id, input, key) *(in-process ●)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/roadmap-api.ts#L22)

## Operations & delivery — Operator import of labeled sample data

An operator imports owner-supplied sample event/puller JSON from ignored local files. Hosted targets require explicit confirmation; files are size-capped, normalised, written in one advisory-locked transaction and re-checked for source changes. No accounts, ratings or registrations are created.

**Entry:** operator CLI — `npm run db:import:samples (CONFIRM_HOSTED_SAMPLE_IMPORT=yes for hosted)`

**Safety:** 4 MB cap, hash re-check, explicit confirmation for non-local hosts

| # | component | what happens | source |
|---|---|---|---|
| 0 | **Operator: npm run db:import:samples** `scripts/import-sample-data.ts` | Imports owner-supplied sample event/puller JSON as clearly labeled catalog rows. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/scripts/import-sample-data.ts#L9) |
| 1 | **Postgres: roadmap & samples** `Supabase Postgres` | Public roadmap phases/items and imported sample events/pullers. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/scripts/import-sample-data.ts#L44) |
| 2 | **Sample catalog** `server/sample-catalog.ts` | Later served to /events and /pullers by the catalog reader. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/sample-catalog.ts#L5) |
| 3 | **Server-rendered pages** `Next.js App Router` | Public /events page renders the imported rows. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/events/page.tsx#L17) |

**Transitions:**

- Operator: npm run db:import:samples → Postgres: roadmap & samples — advisory lock · upsert sample_events / sample_pullers · commit *(sql ●)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/scripts/import-sample-data.ts#L44)
- Postgres: roadmap & samples → Sample catalog — ilike search · 24 rows per page *(sql)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/server/sample-catalog.ts#L28)
- Sample catalog → Server-rendered pages — {rows, count, page} *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/events/page.tsx#L17)

## Operations & delivery — Operator database migration

Operators apply additive SQL migrations with a migration-only connection string. A session advisory lock serialises runners; each applied file's SHA-256 (CRLF-normalised) is recorded and a changed applied migration aborts the run.

**Entry:** operator CLI — `npm run db:migrate (MIGRATION_DATABASE_URL)`

**Immutability:** private.schema_migrations stores each file's SHA-256; edits to applied files are refused

| # | component | what happens | source |
|---|---|---|---|
| 0 | **Operator: npm run db:migrate** `scripts/migrate.ts` | Applies immutable SQL migrations with an owner-level connection that the web runtime never holds. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/scripts/migrate.ts#L10) |
| 1 | **Postgres: schema + migrations** `Supabase Postgres` | DDL, RLS policies, SECURITY DEFINER functions and the SHA-256 migration ledger. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/scripts/migrate.ts#L25) |

**Transitions:**

- Operator: npm run db:migrate → Postgres: schema + migrations — advisory lock · verify hashes · BEGIN; run SQL; insert ledger row; COMMIT *(sql ●)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/scripts/migrate.ts#L45)

## Operations & delivery — Operator import of legacy Flask tournament data

An explicit operator import reads the legacy source, creates an archived, private tournament with divisions, participants, entries and bracket graphs, stores the source hash/snapshot in app.legacy_archives, and records an audit event, all in one transaction; an identical source hash is not imported twice.

**Entry:** operator CLI — `scripts/import-legacy.ts (applyLegacy)`

| # | component | what happens | source |
|---|---|---|---|
| 0 | **Operator: legacy import** `scripts/import-legacy.ts` | Reads the original Flask data and creates an archived, private tournament with reconciled counts. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/scripts/import-legacy.ts#L15) |
| 1 | **Postgres: tournaments** `Supabase Postgres` | Tournaments, divisions, participants, registration entries, private eligibility details, brackets, table assignments, competition events and legacy archives. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/scripts/import-legacy.ts#L55) |
| 2 | **Postgres: audit, receipts & sessions** `Supabase Postgres` | Audit event legacy.imported with the explicit read-only reason. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/scripts/import-legacy.ts#L118) |

**Transitions:**

- Operator: legacy import → Postgres: tournaments — insert archived tournament · divisions · participants · entries · brackets · legacy_archives *(sql ●)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/scripts/import-legacy.ts#L96)
- Operator: legacy import → Postgres: audit, receipts & sessions — insert audit_events(legacy.imported) *(sql)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/scripts/import-legacy.ts#L118)

## Operations & delivery — Versioned release → CI → Render deploy → readiness verification  `[audited write / identity-sensitive path]`

Publishing a versioned GitHub Release runs the full CI workflow on the tag, then a deploy job validates tag/version/ancestry, triggers the protected Render deploy hook for the exact commit, and polls /api/ready until the running service reports that commit as healthy and configured. Ordinary branch pushes never deploy.

**Entry:** release event — `release: published (v*.*.*) → .github/workflows/release.yml`

**Auto-Deploy:** Render Auto-Deploy is Off; this release hook is the only production trigger

**Readiness:** restricted app_runtime role + reachable Supabase Auth + exact commit

| # | component | what happens | source |
|---|---|---|---|
| 0 | **GitHub Release published** `GitHub` | The only production deployment trigger: a non-draft, non-prerelease versioned release. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/.github/workflows/release.yml#L5) |
| 1 | **CI checks** `GitHub Actions` | Reusable workflow run on the release tag: lint, unit, real-PostgreSQL security checks, build, browser acceptance. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/.github/workflows/release.yml#L14) |
| 2 | **deploy-render.mjs** `GitHub Actions` | Validates tag==package.json version and ancestry on main, triggers the Render hook, then polls /api/ready for the exact commit. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/scripts/deploy-render.mjs#L44) |
| 3 | **Render** `Render` | Hosts the Node web service; a protected deploy hook starts a build of the exact released commit. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/scripts/deploy-render.mjs#L47) |
| 4 | **Readiness route** `Next.js route handler` | Proves a restricted (non-owner, non-superuser) DB role and a reachable Supabase Auth. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/ready/route.ts#L9) |
| 5 | **Configuration** `server/config.ts` | Lazy validation of APP_ORIGIN, SUPABASE_*, DATABASE_URL and AUTH_PROVIDERS; HTTPS enforced in production. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/ready/route.ts#L18) |
| 6 | **withActor transaction** `server/database.ts` | Every query runs in a short transaction on the restricted app_runtime role with transaction-local actor/reason/support settings. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/ready/route.ts#L13) |
| 7 | **Postgres: accounts** `Supabase Postgres` | Readiness query confirms the runtime role is not a superuser, bypassrls role or owner of app.users. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/ready/route.ts#L15) |
| 8 | **Supabase Auth** `Supabase` | Password/OAuth sign-in, sessions, JWT claims, recovery and confirmation. Hosted project in production, local stack in development. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/ready/route.ts#L19) |

**Transitions:**

- GitHub Release published → CI checks — workflow_call with ref = tag_name *(ci)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/.github/workflows/release.yml#L14)
- CI checks → deploy-render.mjs — needs: checks → deploy job (environment: production) *(ci)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/.github/workflows/release.yml#L18)
- deploy-render.mjs → Render — POST deploy hook ?ref=<commit> *(https ●)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/scripts/deploy-render.mjs#L47)
- deploy-render.mjs → Readiness route — poll GET /api/ready (≤20 min): ready ∧ version ∧ commit ∧ configured *(poll ●)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/scripts/deploy-render.mjs#L65)
- Readiness route → Configuration — isConfigured() / configuration() *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/ready/route.ts#L18)
- Readiness route → withActor transaction — withActor(null): runtime-role safety query *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/ready/route.ts#L13)
- withActor transaction → Postgres: accounts — select … from pg_roles join pg_class (app.users) *(sql)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/ready/route.ts#L15)
- Readiness route → Supabase Auth — GET /auth/v1/health (3 s timeout) *(https)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/ready/route.ts#L19)

## Operations & delivery — Platform liveness probe

Render probes /api/health. The route starts without any infrastructure secret and reports only version, commit and whether configuration is complete (it does not touch the database or Auth).

**Entry:** platform probe — `GET /api/health (healthCheckPath)`

| # | component | what happens | source |
|---|---|---|---|
| 0 | **Render health check** `Render` | Platform liveness probe configured as healthCheckPath. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/render.yaml#L11) |
| 1 | **Health route** `Next.js route handler` | Liveness: version, commit and whether configuration is complete; no secrets. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/health/route.ts#L8) |
| 2 | **Configuration** `server/config.ts` | Lazy validation of APP_ORIGIN, SUPABASE_*, DATABASE_URL and AUTH_PROVIDERS; HTTPS enforced in production. | [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/health/route.ts#L15) |

**Transitions:**

- Render health check → Health route — GET /api/health *(http)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/render.yaml#L11)
- Health route → Configuration — isConfigured() *(in-process)* [src](https://github.com/OR-Apps/arm-wrestling-hub/blob/d0f7a9c30efbd80b20ab4e92724ad08af032f780/saas/src/app/api/health/route.ts#L15)

