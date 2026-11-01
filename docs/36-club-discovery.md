# Club discovery — research and implementation brief

Status: unreleased **0.10.0 candidate** on `feat/club-discovery`. Club discovery, creation/editing, public profiles, membership requests/management and the Apple integration are implemented locally. Production remains verified v0.9.0 with 24 migrations; local migration 25 is applied and immutable. Apple enrollment is pending, so real MapKit authorization/render/search acceptance and production rollout remain open. Do not merge/release this candidate as a verified Apple Maps feature until those checks pass.

## Confirmed owner decisions

- Build club listing and discovery first: nearby list plus interactive map, search and an explicit Search this area action.
- Any active signed-in user can create a club and publish immediately; no promoter application or administrator approval is required.
- Support worldwide locations with miles and kilometers.
- Joining is by request, approved by a club manager.
- Owners choose an exact public venue or an approximate public area. Exact private practice details are available only to approved members and authorized club administration.
- Keep the discovery architecture extensible to published tournaments, supermatches/challenges and pullers who explicitly opt into location discovery. Existing public puller-profile visibility does not constitute location consent.
- Retain the current Arm Wrestling Hub dark-default navy/cyan/violet theme and saved light appearance.

The owner selected **Apple Maps** and reported that enrollment is still pending. This supersedes the earlier free-stack recommendation. Actual Maps signing setup is not yet verified; follow [the private Apple setup guide](club-discovery/apple-maps-setup.md). Codex created no account, subscription or billing project. Continue independent implementation/tests; hold real-provider verification and a completed release claim until approval/keys are available. Future content types are architecture scope, not permission to publish existing personal locations or add supermatch scoring.

## Authenticated reference review

The owner signed into `https://app.armbet.com/discover` in a dedicated Chrome profile under ignored `.local/`. Playwright reviewed visible UI without exporting credentials, cookies, tokens or request bodies; traces/HAR/video are disabled. Source screenshots/browser state remain ignored. No club, membership, claim, review, message or account setting was submitted.

Observed so far:

- Desktop discovery has navigation, a fixed-width independently scrolling result list and an interactive map.
- The search field is followed by Pullers / Clubs / Matches filters. Selecting Clubs changes the heading to Nearest clubs and filters map markers and result cards.
- Club cards display name, distance, member count, optional city/country and membership/claim status. Markers cluster with counts.
- A club card opens a separate club profile with branding, joining action, membership information, social link and a map/directions area.
- A separate Clubs directory has name/town search and nearby club cards.
- Network host names confirm `cdn.apple-mapkit.com` and `gsp10.apple-mapkit.com`; other Google host names were account/analytics resources, not proof of Google Maps use.

The filter dialog includes an alternate-city picker, distance chips and athlete-specific arm/level/weight/table controls; only relevant club filters belong in our first version. Panning the desktop map exposes Search this area while the list retains its prior results; clicking it refreshes the area results and dismisses the action. A 430px viewport uses a full map, floating search/filter chips, a lower result sheet/List control and bottom navigation. The List button opens the expanded list and Map returns to the map. Resizing initially showed a loading state and reset visible filters; our own shared map/query state survives layout changes. Managed-club forms were not inspected because that would require unrelated external ownership. Treat claim/premium/leaderboard/review features as reference observations, not first-version requirements. External membership or claimed flags grant no authority in our application. No reference data was imported; the dedicated review browser has been closed.

## Map provider comparison — checked 1 November 2026

| Provider | Verified cost/setup | Fit |
|---|---|---|
| Apple MapKit JS | Apple Developer Program: USD 99/year; includes 250,000 map views and 25,000 service calls/day per membership. Extra capacity requires contacting Apple. | Closest to the reference; works across web platforms, not just Apple devices. Requires owner enrollment/token setup. |
| Google Maps JavaScript | Billing/API key required. Dynamic Maps has 10,000 free loads/month, then USD 7/1,000 at the first paid tier. Geocoding/autocomplete are separate services and quotas. | Strong address/place integration; club points themselves do not need Google Places. |
| MapLibre GL JS + OpenFreeMap | Open-source renderer and free public map tiles; no API key/account required. Commercial use is allowed. Address search is a separate service decision. | Recommended for this custom directory: style and cluster our own data without requiring paid enrollment. Verify basemap availability/fallback; do not represent a free public endpoint as a contracted SLA. |

Primary sources: [Apple membership](https://developer.apple.com/programs/enroll/), [MapKit JS allowance](https://developer.apple.com/maps/web/), [Google pricing](https://developers.google.com/maps/billing-and-pricing/pricing), [Google billing requirements](https://developers.google.com/maps/documentation/javascript/usage-and-billing), [OpenFreeMap](https://openfreemap.org/), [OpenFreeMap integration](https://openfreemap.org/quick_start/), [MapLibre clustering](https://maplibre.org/maplibre-gl-js/docs/examples/create-and-style-clusters/).

## UX direction

Use the current tokens: navy #0b1220, raised navy #101b2d, cyan #22d3ee, violet #8b5cf6 and the existing neutral text/border palette, with bundled Inter. Preserve the current gradient edge fix. The distinctive element is the usable discovery map rather than a decorative hero or statistics row.

Desktop: retain workspace navigation; a roughly 360–400px result rail contains area selection, club-name search, distance units and results, beside a map filling the remaining workspace. Cards and markers share selection; selecting a cluster zooms it, selecting a club reveals its preview/profile link. Panning marks the viewport as changed and exposes Search this area; it does not silently replace results. Clearly name the distance origin: current location, selected town or map center.

Phone: use visible List / Map controls, with area/search actions retained and an accessible club preview sheet. Neither a tiny split screen nor a map-only interface should block browsing. Keep 44px touch targets, keyboard-accessible list equivalents, visible focus and usable light/dark maps. Empty, loading, no-location-permission, unavailable-map and request-failure states explain the next action and preserve the last useful list.

Use my location is an explicit browser permission request. Offer manual area selection; do not require GPS, infer a precise location from a profile, enable location tracking on load or persist a viewer's GPS as their profile/discovery location. Address/geocoding provider and allowed queries need review before implementation; public Nominatim is not an autocomplete backend or a service for private home-address queries.

## Architecture and private locations

Clubs are an independent community module, with club-scoped ownership/management/membership. A club owner gains no promoter, tournament or platform permission. Platform administrators retain explicit audited management; support authority continues to follow the effective user's grants and current project restrictions.

Separate public club fields and public discovery coordinates from private venue/address coordinates and membership requests. Approved membership authorizes private practice details; a pending, rejected, withdrawn, removed, deactivated or otherwise unauthorized user does not. A club must not disclose private coordinates through rendered HTML, serialized React props, map sources, directions URLs, image metadata, exports, counters, errors or logs. Anonymous public responses never include Auth IDs or account contacts/birth dates.

All public nearest-distance, bounding-box, radius, sorting and clustering operations use only the chosen public point. Hidden exact coordinates must not influence these operations: a series of distance queries could otherwise triangulate a private venue. Approved members can separately open authorized exact directions. Removal/revocation must take effect on the next private read; do not cache private membership or venue authorization across requests.

Use the existing verified actor/transaction/RLS boundary and global idempotent command receipts where applicable. Serialize club membership/management mutations, enforce expected revisions and retain an owner when permissions change. Reject forged club/user IDs, duplicate pending/active memberships and privilege escalation through join payloads. Add only reviewed additive migrations; all 25 locally applied migrations and the hosted baseline of 24 remain immutable. Do not use owner/service credentials for normal app reads.

Evaluate PostGIS geography/GiST indexes for global nearby and viewport queries against the current Supabase/Postgres stack. Longitude/latitude order, antimeridian viewports, valid coordinates, bounded request sizes, deterministic distance/ID ordering and honest result limits need tests. Geography is not a new external geolocation service. [Supabase PostGIS guidance](https://supabase.com/docs/guides/database/extensions/postgis) is the primary reference.

Keep a shared public discovery feature/query contract with a kind discriminator and provider-independent geographic coordinates. Implement the club source only now; future tournament/challenge/puller adapters must retain their own visibility and consent rules. Do not store unrelated entities in one weakly authorized polymorphic table or expose nonworking future filters.

## Installed framework/security findings

The app is Next.js 16.4.3/React 19 with the pinned Node 24.22.1 runtime. `/discover` currently redirects to tournament browsing; navigation/bookmark compatibility needs deliberate handling. The global Content-Security-Policy permits only first-party requests and Permissions-Policy currently disables geolocation. Maps will require narrowly scoped route headers, not a site-wide wildcard or removal of security headers. The installed Next headers guide confirms later matching header keys override earlier ones; verify real responses and browser behavior for map routes and unchanged protected routes.

Load the heavy map client only on discovery/location-editor routes. The installed lazy-loading guide requires `ssr: false` dynamic imports inside a Client Component. Apple's official typed `@apple/mapkit-loader` 1.0.0 is now pinned in package/lock. Its source requires SDK 6; the Apple public bootstrap resolves SDK 6.1.197, now explicitly pinned in the client. The reference's 5.x bootstrap was 5.81.72, which is not compatible with loader 1.0.0. Review real-provider CSP/worker/WebAssembly behavior and fallback once keys exist. Both local and hosted metadata initially showed no PostGIS; local additive migration 25 now installs 3.3.7 in restricted `gis` schema. Hosted extensions/schema remain unchanged.

## Current local evidence and remaining work

The new source includes strict club/geographic/membership contracts, public-only geometry helpers, a server-only five-minute ES256 signer and private/no-store club/map-token adapters. Exact publication requires explicit consent; approximate points are independently selected and snapped to a 0.05-degree grid. Club ownership, management and approved membership never change promoter/platform roles. `.p8` files are ignored and private Apple signing material is included in credential scans.

Seventeen focused unit checks pass (nine token-signature/origin/scope/error cases and eight geometry/contract cases). All 26 new actual-runtime database checks pass: create/publish, public/private projections, raw RLS/grants, promoter isolation, request/approval/revocation, roster IDs, private-location-independent distance, cross-club membership IDs, exact consent, concurrent decisions, manager/owner guards, receipts, dateline queries, admin access and archive/leave/restore. Evidence is `docs/evidence/club-security-results.json`. Syntax was first checked in a rolled-back local DDL transaction. An attempted single-transaction role-switch preview correctly failed because the operator cannot SET ROLE app_runtime; no grant was widened. Actual checks used the existing separate runtime connection after applying the immutable local migration. A test initially mistook an appointed manager for an ordinary member on an archived club; it now separately checks manager recovery access and denied ordinary-member detail access. No applied migration was edited.

Map components use a private imperative controller with React effects and refs, not mutable React state. `/discover` is now Clubs discovery; the home tournament CTA explicitly points to tournament browsing. `/clubs` holds account request/history and management lists; `/clubs/new`, `/clubs/{id}` and `/clubs/{id}/edit` use current actor projections. Club manager roles are separate from promoter/platform roles. Owner/admin controls include publication, recoverable archive/restore and ownership transfer; support sessions cannot change roles/ownership. Public member links use separate profile IDs, never Auth IDs. Optional club photos reuse metadata-stripping raster normalization. Public-place search is explicit rather than per-keystroke, and GPS stays in page memory/POST bodies, not account fields or URL parameters.

The desktop result rail and shared map selection preserve query/camera state. Mobile has List/Map and expandable Distance & filters controls; CSS visibility removes hidden controls from focus/accessibility exposure without destroying the map. Browser checks cover 1440/430/320px and both themes. Missing Apple configuration returns a safe 503 before requesting Apple's CDN, with usable club results and manual coordinate entry. Routes `/discover` and `/clubs/:path*` alone receive MapKit CDN/service/image/font/blob-worker and WebAssembly allowances plus `geolocation=(self)`; authentication/tournament routes retain the earlier restrictive policy. Real-provider CSP/initialization is still an open gate, not proven by that fallback check.

The schema-derived API document is `saas/api/clubs.openapi.json`; regenerate with pinned Node from `saas`: `node --import tsx scripts/clubs-openapi.ts`. Its drift test uses the same strict payload schemas. App settings are `APPLE_MAPS_TEAM_ID`, `APPLE_MAPS_KEY_ID`, `APPLE_MAPS_PRIVATE_KEY_BASE64` and the existing protected `APP_ORIGIN`; never use a `NEXT_PUBLIC_` signing key. The owner setup template contains separate dev/hosted key paths but no received signing material.

Complete local unit acceptance passes **255 checks**, including the 132 frozen Flask graphs. Four explicitly stubbed MapKit-client checks verify lazy loading, shared initialization, authorization renewal, provider-error observers and bounded place queries with device tracking disabled; they do not prove real Apple service behavior. The existing **145 database checks plus historical imports** pass, and the expanded club suite passes **29 checks**, for 174 database checks in total. The complete browser suite passes **25 flows**, including three new club flows. The club checks also confirm that deactivating an approved member immediately removes private venue/roster access, an ineligible owner's club leaves public discovery without record rewrites, and ownership transfer retains exactly one owner without granting platform authority. Production build, type check, ESLint, formatting and immutable migration verification pass. Application SQL lint reports no errors and one informational unused-variable warning for the club membership function's lock result (`c`); retain the lock. Including third-party `gis` extension internals in static lint produces dynamic-SQL/search-path diagnostics in stock PostGIS utility functions; these were inspected separately and are not app function errors. Do not rewrite extension functions or weaken schema/search-path boundaries to suppress them. Actual spatial runtime tests pass.

The credential scanner passes source and browser output. A disposable synthetic-key regression proves that raw PEM, PEM body fragments and base64 keys are blocked in source/bundles, messages redact key material and long setup paths do not cause false positives. Private screenshots, browser profiles and provider research remain ignored. No new hosted club, membership, key, account, event, map setting, Auth change or deployment has been created by Codex. Follow email workers remain stopped.

## Acceptance gates before release

- Real local flows: create/publish club, search by area/name, nearby ordering, map pan/Search this area, cluster/selection synchronization and public club detail.
- Request/withdraw/approve/reject membership, owner/manager/admin controls, duplicate/concurrent requests, stale revision and revoked access.
- Exact-public and approximate-private venue projections, including negative cross-club/private-address tests and leakage through distance/count/directions/HTML/React payloads.
- GPS denial/manual area, antimeridian and unit conversion, loading/empty/failure/retry, map/network/WebGL failure with a usable list.
- Desktop and 430/320px layouts, keyboard/focus/touch/reduced motion, both themes, route-specific CSP/geolocation and no dependency weight on unrelated tournament routes.
- Existing bracket graphs, tournament/registration/privacy/API checks and immutable migration fingerprints stay intact. Keep credentials, raw references and browser artifacts out of Git.
- Record actual checks and limits, then follow the checked PR and immutable tagged-release process. Do not claim live deployment or real-event acceptance from this design brief.

The creation/membership/private projections, unavailable-map/list behavior, GPS success/denial, units/radius/retry, photos, archive/restore, mobile layouts, scoped response headers and existing tournament regressions above are verified locally. Manual coordinates are a fallback while enrollment is pending, not the intended primary club-location workflow. The next gate is real Apple authorization/rendering, city/place search, pan/Search this area, clusters/selection, keyboard/reduced-motion behavior, theme/resizing, token renewal and actual CSP/WebGL/network failures. After that, review CI and prepare an exact-24-baseline guarded hosted migration/environment rollout, followed by an immutable tagged release and hosted privacy/map smokes. No production tag, migration or deployment has been issued for this candidate. A draft PR may collect review/check evidence while those provider/hosted gates remain open.
