# Tournament registration links and QR codes

Requested 26 October 2026. Promoter owners/admins and tournament directors should be able to prepare a tournament registration link, share it from their phone, display a QR code and print a flyer. This is Phase 3 product scope, not an optional future commercial feature.

## User workflow

1. Open the correct tournament and choose **Share registration** or **Share & QR**.
2. Copy the tournament's registration link or use the phone's native share sheet. If native sharing is unavailable, copy the link instead; users choose where and to whom to send it.
3. Display the QR code on the phone so another athlete can scan it, or download it as a PNG image or SVG for print use.
4. Print a simple flyer containing tournament name, promoter, date/location, a high-contrast QR code and the same written registration address. The browser's print dialog can also save a PDF.
5. An athlete opening the link sees this tournament's public details and registration state. Signing in or creating an account preserves the selected tournament and returns to its registration flow. Email/password and optional social providers remain available.

The QR payload and written/copyable address must be identical. QR generation is local or first-party; it does not require a third-party shortener, QR subscription or transfer of athlete information to a QR service.

## Authorization and registration rules

Add `registration.share.manage`: Owner/Admin within their organization, Director within an assigned event, platform admin only through an audited privileged action. Scorekeeper assignment alone grants no official share-tool access. This governs organizer tooling, not secrecy of an already-public event address; anyone may copy a public URL they can view.

The server resolves the event and organization from the authorized resource. Derive its canonical HTTPS registration URL from a trusted configured public origin and an immutable event public ID; display slugs may redirect safely within the same site. Never trust request Host, a client-supplied organization ID or an arbitrary return URL to construct a credential-bearing link.

Encode only the public registration destination, never a staff session, password, private phone/DOB, service credential, auto-login token or payment authority. A QR scan does not bypass event publication, registration deadlines/capacity, eligibility, waiver/guardian requirements, account verification or payments. Private events continue to require their intended access/invitation controls. Default public flyer generation is unavailable for drafts or genuinely private events.

Closing registration leaves an understandable event page explaining the current state. Cancellation/postponement shows the event's current amendment/status. Unpublishing removes unauthorized public access. A stable printed link should not break when a title changes; changing a QR image alone does not revoke access to an otherwise-public page.

## API and data design

- `GET /api/v1/tournaments/{id}/registration-share`: private authorized organizer metadata containing `tournament_id`, public display fields, canonical `registration_url`, registration/publication state and available asset formats. Use `private, no-store` and the same tenant/event checks as event administration. No GET generates a new access credential or mutates tournament state.
- `POST /api/v1/tournaments/{id}/registration-share/assets`: permission-checked generation of first-party PNG/SVG/flyer assets where a server-produced artifact is needed. Validate requested format and public-field projections; record an attributable generation action. Expensive work may use the existing scoped export/job mechanism.
- `GET /t/{public_event_id}/register`: public application route, not an admin API. Resolve current publication and event state before presenting details. Authentication return paths stay within the same site and refer to the resolved event.

No new mandatory link table is required for a direct canonical event URL. Add a globally unique immutable `public_event_id` to tournaments if not already present; an existing application UUID can satisfy this role without acting as an access secret. QR binary artifacts may be generated on demand from that destination and public event metadata. Any future tracking/short-link feature needs its own reviewed scope and retention policy; no tracking is implied here.

## QR and print quality

Use black modules on a white background with a four-module quiet margin. Keep the QR free of overlays, decorative cutouts and dark-theme inversion. Use integer-module raster scaling for downloads and SVG for vector print use. The flyer uses a generously sized code, plain-language scan instructions and a written URL so registration does not depend entirely on scanning.

Verify the exported QR with an independent decoder and test representative phone cameras before production release. Test downloaded PNG, SVG rasterization and printed output separately; a decorative QR-shaped image is not acceptance. Dates and venue details come from the actual event, including relevant time zone for scheduled times.

## Current preview versus live implementation

The [local sharing preview](design-preview/index.html#share) has functioning copy/share controls, a locally encoded QR, PNG/SVG downloads and a print stylesheet. Its initial destination is deliberately under `.example` and is clearly marked **not live**, including on the printed flyer. The preview does not provision a public registration page or accept entries.

For a usable standalone QR, the preview can accept an existing published HTTPS registration URL and editable public flyer details. It does not contact or verify that destination; users must check the page before sharing. This arbitrary-URL editor is a local preview utility. Production tournament links are server-derived and scoped to the selected event, not editable redirects to arbitrary sites.

The preview bundles `qrcode-generator` 2.0.4 (MIT) for encoding; the independent QA decoder is `jsQR` 1.4.0 (Apache-2.0). Source/integrity metadata is recorded in [QR dependencies](evidence/qr-dependencies.json), and license files accompany the local libraries. These are prototype dependencies, not a claim that the new platform has completed a dependency security scan.

## Acceptance criteria

- Owner/Admin/assigned Director can prepare the correct event's link/assets; cross-org and unassigned-event requests fail, and Scorekeeper/Athlete cannot use private organizer tools.
- Copy, QR, downloaded assets and print flyer resolve to exactly the same canonical destination. Neither tokens nor private participant fields appear in any version.
- Draft/private/unpublished/closed/cancelled/postponed event states produce the defined access/registration behavior; scanning never bypasses restrictions or oversells a division.
- Renaming a tournament preserves printed-link behavior. Email/social signup returns to the selected event without an open redirect or duplicate identity/registration.
- Phone-native sharing supports cancellation and a clipboard fallback without automatically sending messages. Downloads need no external QR service.
- Independent QR decoding passes for default/custom destinations, raster/vector output and print layout; mobile pages have no horizontal overflow and print contains no staff UI.
