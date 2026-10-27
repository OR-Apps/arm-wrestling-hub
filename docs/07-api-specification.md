# API specification

Phase 1 proposed contract and future surface, retained for roadmap traceability. Candidate 0.2.0's **actual implemented routes and request conventions** are documented in [21](21-tournament-api-and-import.md); runtime strict schemas are authoritative. In particular, current commands use a UUID idempotency key and body `expectedRevision`, rather than this proposal's `If-Match` header, and errors/pagination are simpler than the future contract below. Base path `/api/v1`; UUID resource IDs; UTC timestamps plus IANA time zones. The [OpenAPI starter](api/openapi.json) remains a proposal, not a complete generated specification of the working app. Expanding generated OpenAPI remains tracked scope.

## Common conventions

- Verify either the server-managed browser session or a supported bearer access token. Browser cookie mutations additionally require CSRF/Origin validation. Never accept a user/organization identity from arbitrary headers without verification.
- Authenticate and authorize every private operation at object scope. An organization/event ID in a route is not permission. Body parent IDs must match the resource resolved from the route; ownership fields are server-controlled.
- Use `201 + Location` for creation, `200` for a command response, `202 + job resource` for asynchronous work and `204` for empty success. Reads are side-effect-free. Do not allocate tables from a GET.
- Mutable resources expose a revision and ETag. Require `If-Match` for non-idempotent aggregate transitions and match/correction commands; missing precondition is 428, mismatched revision is 412. Registration creation relies on transactional uniqueness/capacity checks and idempotency rather than a tournament-wide ETag.
- Sensitive creates/commands require `Idempotency-Key` (bounded printable token, max 128). Persist actor/action/scope/key plus validated request hash and outcome atomically. Same body/key returns original outcome; different body/key conflict is 409. Retain records for the approved retry horizon (proposed seven days), with permanent command uniqueness in result/payment records afterward. SDK must not automatically generate a new key on timeout.
- Request schemas reject unknown properties on security-sensitive inputs and bound lengths, arrays, URLs, dates and numbers. Use allowlisted sort/filter fields and parameterized SQL. Return minimum necessary response fields by audience.
- Cursor pagination: `limit` default 25, maximum 100; opaque stable cursor with deterministic `(created_at,id)` or configured order. Response `{data:[...],page:{next_cursor:null}}`. Filters are part of authorization-aware queries. Reject unsupported sort/filter names rather than treating them as SQL fragments.
- Private responses `Cache-Control: private, no-store`. Public event projections use scoped ETags and bounded caching; revalidate when unpublished/suspended. Export/download authorization occurs before any signed link issuance.
- Add request IDs, structured errors and request duration logs. Never log credentials, DOB, private notes or raw consent/payment contents. Rate limits return 429 and Retry-After.

## Error contract

Use `application/problem+json` with `type` (stable URI/URN), `title`, `status`, machine `code`, safe `detail`, `request_id` and optional safe field errors. Never include foreign resource names, stack traces or tokens.

| HTTP | Meaning |
|---|---|
| 400 | Malformed JSON, invalid pagination, field/type/unknown-property validation. |
| 401 | Missing/invalid/expired authentication. |
| 403 | Known authorized-context action denied, inactive account/org or insufficient role/scope. MFA is deferred. |
| 404 | Missing or inaccessible object; avoids cross-tenant existence disclosure. |
| 409 | Duplicate active entry, capacity/lifecycle conflict, different payload under same idempotency key, already completed match. |
| 412 / 428 | Stale / missing revision precondition. |
| 413 / 415 | Request too large / unsupported media type. |
| 422 | Well-formed command violates a supported domain rule, e.g. eligibility fails. |
| 429 | Action/IP/actor rate limit. |
| 500 / 503 | Internal failure / dependency unavailable; safe retry behavior depends on idempotency and committed state. |

## Resource catalog

All paths below are relative to `/api/v1`.

| Methods and path | Permission and behavior |
|---|---|
| `POST /auth/signup`, `/auth/login`, `/auth/logout`, `/auth/recovery`, `/auth/password` | Signup requires email, private cell number and password; login/recovery use email. Provider-backed password handling; protected recovery exchange, enumeration-resistant responses and limits. |
| `GET /auth/oauth/{provider}`, `/auth/callback` | Allowlisted Google/Facebook/Azure provider flow, state/PKCE and allowlisted return paths. |
| `POST /auth/identities/link` | Authenticated recent-user provider linking; does not edit organization grants. MFA enrollment/verification endpoints are deferred and not part of the initial contract. |
| `GET/PATCH /me`; `POST /me/deactivation` | Own platform profile; deactivation revokes application access and handles last-owner policy. |
| `GET /permissions?organization_id=&tournament_id=` | Effective permission codes only for caller and validated scope; never a role mutation endpoint. |
| `POST/GET /promoter-applications`; `GET /promoter-applications/{id}` | Applicant submits/views own request; no elevated permission. |
| `POST /platform/promoter-applications/{id}/decision` | Audited platform approval/rejection, revision/idempotency; org/member provisioning only after approval. |
| `GET /organizations`; `GET/PATCH /organizations/{id}` | Own memberships; scoped settings; creation is controlled onboarding, not arbitrary owner grant. |
| `POST /organizations/{id}/invitations`; `POST /invitations/accept` | Bounded inviter roles; verified intended recipient accepts hashed one-use token. |
| `GET/PATCH /organizations/{id}/memberships/{membershipId}` | Owner/admin bounded management; last-owner invariant. |
| `POST /organizations/{id}/ownership-transfers` | Owner with recent primary authentication; explicit accepted recipient, atomic membership change. |
| `POST /platform/organizations/{id}/status-changes` | Platform suspend/restore/revoke with reason and audit. |
| `GET /tournaments`; `GET /tournaments/{id}` | Public published projection by default; separate authorized staff detail `/tournaments/{id}/operations`. No mixed public/private cache. |
| `POST /organizations/{id}/tournaments`; `PATCH /tournaments/{id}` | Create/configure within authorized organization; revision checks on amendments. |
| `POST /tournaments/{id}/transitions`, `/amendments` | Validate lifecycle/publication/cancel/postpone/reopen; reason and audit. |
| `GET/POST /tournaments/{id}/divisions`; `PATCH/DELETE /divisions/{id}` | Public minimum details or scoped configuration; roster/bracket phase guards; referenced/played divisions cannot hard-delete. |
| `GET/POST /tournaments/{id}/staff`; `DELETE /tournaments/{id}/staff/{assignmentId}` | Bounded assignment within event; no implied org privilege. |
| `GET/PATCH /athletes/me`; `GET /athletes/{id}/public` | Own reusable profile; opted-in public data only. No open private athlete list. |
| `POST /tournaments/{id}/participants`; `POST /participants/{id}/claims` | Assisted entrant creation or verified own-claim process. |
| `GET/POST /tournaments/{id}/registrations`; `GET /registrations/{id}` | Staff list only with scope; athlete sees own registrations. Create may include several division/arm entries atomically. |
| `GET /tournaments/{id}/registration-share`; `POST /tournaments/{id}/registration-share/assets` | Owner/Admin/assigned Director prepares the server-derived canonical registration URL and public-field-only QR/flyer assets. Private organizer tools do not bypass public/event registration rules. |
| `POST /registrations/{id}/cancellations`; `POST /registration-entries/{id}/moves` | Own permitted cancellation or staff change; eligibility/capacity/started-bracket checks; payment handled separately. |
| `POST /registrations/{id}/waiver-acceptances` | Versioned text/hash, signer/guardian evidence where configured; server timestamp. |
| `POST /tournaments/{id}/checkins`; `POST /tournaments/{id}/weigh-ins` | Assigned operations permission, private measurements, correction history. |
| `GET/POST /tournaments/{id}/brackets`; `GET /brackets/{id}` | Published graph read or authorized generate from frozen roster/ruleset. |
| `POST /brackets/{id}/resets`, `/cancellations`, `/finalizations`, `/reopenings` | Separate privileged transitions; revisions, reasons, retained versions. |
| `GET /matches/{id}`; `POST /matches/{id}/results` | Audience-filtered read; result entry only for assigned scope/ready match. |
| `POST /matches/{id}/correction-previews`; `POST /matches/{id}/corrections` | Correction permission; preview revision binds invalidation closure; no direct result PATCH. |
| `GET/POST /tournaments/{id}/tables`; `PATCH /tables/{id}` | Event table configuration with active reservation guards. |
| `GET /tournaments/{id}/queue`; `POST /tables/{id}/assignments`; `POST /assignments/{id}/release` | Scoped operations; athlete/table exclusivity under event lock. |
| `GET /tournaments/{id}/display`, `/standings` | Published projection with revision; only public athlete fields. |
| `POST /tournaments/{id}/exports`; `GET /exports/{id}`; `POST /exports/{id}/downloads` | Authorized scoped CSV/JSON/PDF-if-enabled job; recheck permission before signed download. |
| `GET /organizations/{id}/audit-events` | Bounded scoped audit read; director receives only permitted event subset. |
| `POST /registrations/{id}/checkout-sessions`; `POST /payments/{id}/refunds` | Optional module; server amount/currency and role checks; no client-controlled paid flag. |
| `POST /webhooks/stripe` | Raw-body signature verification and replay-safe provider inbox; no session authority assumed. |
| `GET /health/live`, `/health/ready` | Minimal public liveness; dependency detail and configuration errors available only to protected operations. |

## Core payloads

The public application route `/t/{public_event_id}/register` resolves the current event and publication/registration state, then preserves that event through email/social authentication. It is separate from the private share-tool API. Share/QR/print contracts and access cases are specified in [15](15-registration-sharing.md).

`CreateTournament`: name, optional slug, venue/location, time zone, UTC start/end, registration deadlines, capacity, visibility, description and versioned policy references. Parent organization comes from the authorized route. Unknown `organization_id`, owner role and paid-status fields are rejected.

`EmailSignup`: `display_name`, `email`, `cell_phone`, `password`; UI confirmation must match but is not a second stored credential. Normalize the cell number with country code and store it only in `user_private_contacts`. It is not a login identifier or user-editable role metadata. Email confirmation is required; no SMS/MFA challenge. Provider account creation and private-contact provisioning use a recoverable idempotent workflow because the external Auth call is not part of the PostgreSQL transaction. Failures must not leave an active application account missing required private contact details. Never log or return password values. `EmailLogin`: email and password only. Signup/profile APIs reject role/permission fields.

`CreateRegistration`: own profile or staff-authorized participant ID; nonempty unique division IDs; policy/waiver version references. Division includes hand, so the server does not guess it from a label. Staff assisted participant data is a separate validated shape. Server computes eligibility, capacities and fee snapshot in one transaction. Return the registration plus entry decisions and required next action; if payment is required return pending, not confirmed.

`PublicDisplay`: event ID/name/revision, table IDs/names and current matches, on-deck preview, public participant names/IDs, public bracket graph/loss indicators, published top-three cards and committed winner event sequence. Excludes DOB, legal name, contact, weigh-ins, waiver evidence, invitation tokens and internal audit reasons.

### Result command

```http
POST /api/v1/matches/2b242d9e-8218-491e-8c95-a5f7066c4702/results
Idempotency-Key: operator-device-command-00042
If-Match: "bracket:9b4d19a5-0a4d-4cad-b9a3-622e03045fa5:17"
Content-Type: application/json

{"outcome":"win","winner_entry_id":"7d600783-6a2f-43f5-af89-f48ffb723f58"}
```

```json
{
  "command_id": "6d6e08e3-a0ce-46e0-afb6-93e4cc4b6350",
  "match_id": "2b242d9e-8218-491e-8c95-a5f7066c4702",
  "bracket_id": "9b4d19a5-0a4d-4cad-b9a3-622e03045fa5",
  "bracket_revision": 18,
  "result": {"outcome": "win", "winner_entry_id": "7d600783-6a2f-43f5-af89-f48ffb723f58"}
}
```

Response includes ETag for revision 18. Same key/body returns this original command acknowledgement even if the bracket has progressed since; client then refetches current revision. A different opposing command with revision 17 receives 412 after the first commit. A new command against a completed match with the current revision receives 409. An outsider receives 404 without learning the match's readiness.

Correction preview returns `preview_id`, bracket revision, impacted result/assignment IDs, proposed graph summary and expiry. Applying supplies this preview ID, replacement/undo intent and a bounded reason; revalidate permission and graph revision rather than trusting client-provided impact IDs.

## Contract delivery and compatibility

Version breaking changes under a new API major; allow additive optional fields after review and publish deprecation windows before removing fields. Contract schemas generate OpenAPI components and runtime validators from one maintained source during implementation. Tests validate responses against the published contract and verify that public schemas cannot contain private properties. The starter's omitted catalog routes are explicitly planned, not callable or implicitly secured today.
