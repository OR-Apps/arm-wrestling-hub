# Apple Maps signing setup

The owner chose Apple Maps on 1 November 2026 after enrolling in the Developer Program. MapKit JS will display our club data and perform user-requested location search. The app will generate short-lived, single-scope, origin-restricted tokens on the server; private signing keys never enter browser code, source, GitHub or chat.

## Owner setup

If Apple is still processing membership enrollment, wait until Certificates, Identifiers & Profiles is available. Do not revoke any existing key.

1. Open [Apple Developer → Certificates, Identifiers & Profiles](https://developer.apple.com/account/resources/identifiers/list). Under Identifiers, use + to register a Maps ID. Use `maps.com.orapps.armwrestlinghub.dev` for local development and `maps.com.orapps.armwrestlinghub` for the hosted app. Descriptions can be Arm Wrestling Hub Development / Hosted. Separate environment keys follow Apple's isolation recommendation.
2. Under Keys, use +, give the key a descriptive name, enable **MapKit JS**, and Configure it with the corresponding Maps ID. Register and download its `.p8` file. Apple offers the private-key download only once. Save the development file as `D:\Projects\Arm-Wrestling-Project\.local\apple-maps-development.p8` and hosted file as `D:\Projects\Arm-Wrestling-Project\.local\apple-maps-hosted.p8`. Do not enable unrelated Apple services.
3. From each key's details copy its Key ID, and from Membership Details copy the Team ID, into the existing ignored file `D:\Projects\Arm-Wrestling-Project\.local\apple-maps-setup.env`. The path fields already point at the files above. Save it locally and tell Codex it is ready. Do not paste a key, generated token or file contents into chat or an issue.

Codex will validate the private files without printing them, configure only the necessary local/hosted server environment, and test real map initialization and search. Keep both `.p8` files and the setup file out of Git. A completed setup will not be inferred from membership enrollment alone.

## Application/operator requirements

- App settings are environment-specific: Team ID, Key ID and private signing material. Real values come only from ignored operator files or protected hosting settings; tracked examples remain blank.
- Sign ES256 tokens using Node crypto with `scope=mapkit_js`, the configured app origin restriction and a short expiry. Do not give the browser a server_api token, shared signing key or a caller-selected domain/token scope. Token responses are private/no-store and never logged.
- Normal club and membership API queries continue using restricted `app_runtime`; Apple keys grant no application authority.
- The official `@apple/mapkit-loader` package supplies TypeScript definitions. Pin the reviewed package and selected SDK version; load only the required map/annotation/service modules on relevant routes.
- Apply MapKit's CDN/image/connection/worker/WebAssembly allowances only on map routes; verify unchanged headers on authentication and tournament pages. Request browser location only after the user chooses Use my location.
- A missing/revoked token or unavailable map must leave the club list usable with an actionable message. Actual provider initialization/search still requires valid Apple setup before release acceptance.

Primary instructions reviewed: [Maps ID and private key](https://developer.apple.com/documentation/applemapsserverapi/creating-a-maps-identifier-and-a-private-key), [dynamic token claims](https://developer.apple.com/documentation/applemapsserverapi/creating-and-using-tokens-with-maps-server-api), [MapKit JS token scope](https://developer.apple.com/documentation/mapkitjs/creating-a-maps-token), [loader/version/CSP](https://developer.apple.com/documentation/mapkitjs/loading-the-latest-version-of-mapkit-js). Their official Markdown variants were read when the browser-fetch tool could not render the JavaScript documentation.
