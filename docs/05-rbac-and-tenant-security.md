# RBAC and tenant security

Phase 1 authorization design. Membership is organization-specific, staff assignment can be tournament/table-specific, and athlete ownership is global identity plus an event relationship. Everything is denied unless an explicit permission and resource scope authorize it. UI visibility is a convenience only.

## Permission matrix

`O` = own organization; `E` = assigned event; `T` = assigned table; `S` = own athlete/registration; `P` = published public fields; `A` = separately authorized, audited platform action. A dash grants nothing. Permissions are named application capabilities and seeded role mappings, not frontend role-name comparisons.

| Capability | Super admin | Owner | Org admin | Director | Scorekeeper/referee | Athlete | Public |
|---|---|---|---|---|---|---|---|
| `platform.manage` / approve/suspend/restore | A | — | — | — | — | — | — |
| `organization.settings.manage` | A | O | — | — | — | — | — |
| `organization.members.invite` | A | O | O, bounded roles | — | — | — | — |
| `organization.owner.transfer` / billing | A | O | — | — | — | — | — |
| `tournament.create` / amend/publish | A | O | O | — | — | — | — |
| `tournament.configure` / divisions/prices | A | O | O | E, event rules only | — | — | — |
| `tournament.staff.assign` | A | O | O | E, event roles only | — | — | — |
| `registration.manage` / eligible move | A | O | O | E | — | S, policy-limited | — |
| `registration.share.manage` / official QR/flyer | A | O | O | E | — | — | — |
| `registration.private.read` | A | O, necessary fields | O, necessary fields | E, necessary fields | — | S | — |
| `checkin.record` / `weighin.record` | A | O | O | E | E, explicit added capability | — | — |
| `bracket.generate` / reset/cancel | A | O | O | E | — | — | — |
| `table.assign` / unassign / call | A | O | O | E | T, explicit added capability | — | — |
| `match.result.record` | A | O | O | E | T or E as assigned | — | — |
| `match.result.correct` / `bracket.reopen` | A | O | O | E | — by default | — | — |
| `results.publish` / finalize | A | O | O | E | — | — | — |
| `tournament.export` | A | O | O | E | — | S, personal export only | — |
| `audit.read` | A | O | O | E, operational subset | — | — | — |
| `athlete.profile.manage` | A, recovery action | — | — | — | — | S | — |
| `public.read` | P | P | P | P | P | P | P |

Promoter admin cannot grant Owner, change billing/ownership or promote platform administrators. Director cannot assign organization-wide roles. Scorekeepers cannot correct completed results by default; a reviewed event capability can be added later. Owner/Admin broad event powers remain explicit seeded permissions and are checked server-side. Super admin does not silently impersonate a promoter: cross-tenant private reads/writes require a privileged action context, reason and audit event. Read access to sensitive data is audited as well.

## Request authorization procedure

1. Authenticate the request cryptographically; reject expired/wrong-issuer/audience tokens. Read current user activation, organization status and membership/assignment from the database for commands. Do not trust user-editable metadata or stale role claims.
2. Resolve route resource and its immutable organization/event ownership through a restricted query. A caller-supplied organization ID must match that ownership. Use indistinguishable 404 responses for inaccessible resources; do not leak their names in errors.
3. Evaluate permission, role scope, table/event assignment, resource phase and recent authentication where required. Athletes additionally require their own registration/profile relationship. Read permissions do not imply write permissions. MFA is deferred and is not an initial authorization prerequisite.
4. Open a transaction under the restricted runtime role. Set verified actor/assurance/request context transaction-locally, then run tenant-scoped repository queries and command constraints. Repeat sensitive status/permission checks under the relevant aggregate lock to close races.
5. Persist allowed changes, idempotency result and audit/outbox records atomically. No success or live notification before commit. Reject unsupported command/resource combinations, even for powerful roles.

All repository entry points accept a validated context and parent IDs. There is no general `getAllRegistrations()` path available to route handlers. Exports, signed-media downloads, background jobs, caches and realtime channels use the same ownership rules.

## Database defense in depth

Keep app tables in a non-exposed application schema, disable/revoke direct browser Data API access to private tables/functions, and explicitly review grants. RLS is enabled for tenant and private identity tables. The runtime role has table privileges necessary for the application, no schema/role mutation, no table ownership and no BYPASSRLS. Migration credentials are separate. Public requests use a narrowly granted read path returning only published projections.

Direct Drizzle queries use transaction-local settings such as `app.actor_id` and `app.assurance`, set only by trusted server code after authentication. Missing context denies private access. Never use session-level settings with a pooled connection; tests must prove request B cannot inherit request A's identity. This bridge means the application server is trusted to assert identity, and RLS primarily protects against missed query scoping; it is not a defense against a compromised server holding runtime credentials.

Illustrative policy shape, not an executable complete policy:

```sql
CREATE POLICY tournament_read ON app.tournaments
  FOR SELECT TO app_runtime
  USING (private.can_access_event(organization_id, id, 'tournament.read'));

CREATE POLICY tournament_change ON app.tournaments
  FOR UPDATE TO app_runtime
  USING (private.can_access_event(organization_id, id, 'tournament.configure'))
  WITH CHECK (private.can_access_event(organization_id, id, 'tournament.configure'));
```

The actual migration must prevent ownership-column changes independently (column privileges/trigger), cover INSERT/DELETE, separate public from private read fields and enforce active organization/user status. Membership policy helpers must be deliberately designed to avoid recursively querying their own protected table. Start with self-readable membership/staff rows and non-recursive permission resolution; if a `SECURITY DEFINER` helper is needed, constrain it to exact scalar permission checks, fix `search_path`, fully qualify tables, revoke default EXECUTE and prohibit arbitrary IDs/query text from becoming privilege escalation. Test helpers under real runtime roles, including nonmember, suspended, revoked and stale contexts.

A service key can bypass RLS and is not suitable for ordinary user queries. Store privileged Auth administration credentials only in server secret configuration and use them in narrow invitation/recovery workflows with independently verified application authorization. [Supabase RLS and grants](https://supabase.com/docs/guides/database/postgres/row-level-security).

## Authentication and account lifecycle

Supabase supports Google, Facebook and Microsoft through Azure OAuth. Each needs its own provider application, approved redirect URLs/scopes and environment secrets; support in an SDK does not mean our app's providers are configured or approved. [Google](https://supabase.com/docs/guides/auth/social-sign-in/auth-google), [Facebook](https://supabase.com/docs/guides/auth/social-sign-in/auth-facebook), [Microsoft](https://supabase.com/docs/guides/auth/social-sign-in/auth-azure).

Provide a first-class nonsocial signup collecting email address, cell phone number and password. Sign-in uses email and password; cell number is private contact information, not a login identifier, recovery factor or proof of identity. Store normalized international phone number/country code in the private user contact table, not public athlete data, logs or token metadata. Do not impose phone uniqueness: families may share contact numbers. Marketing/SMS consent is separate; entering a cell number does not grant it. Password storage/verification stays with Supabase Auth; no application password column.

Require email confirmation, expiring email password recovery, allowlisted redirects, PKCE/state on applicable OAuth flows and rate limits. Email/password registration must remain usable without a social provider account. Validate identity on the server using provider-supported verified claims/user calls; never trust a session object's user fields without verification. [Password-based Auth](https://supabase.com/docs/guides/auth/passwords), [Supabase server authentication guidance](https://supabase.com/docs/guides/auth/server-side/creating-a-client).

Prefer a server-controlled session boundary with Secure, HttpOnly refresh cookies and CSRF protection for cookie-authenticated commands. Any access token needed for Realtime is short-lived and held in memory; do not store privileged credentials in browser storage. Phase 2 must verify the chosen Supabase SDK/session adapter refreshes correctly with these cookie choices, multi-tab use and OAuth callbacks. If standard browser-managed sessions are selected instead, document token exposure and revise the threat model explicitly; do not claim HttpOnly while relying on browser refresh-token reads.

**MFA is deferred by the user's 26 October 2026 decision.** Do not implement enrollment/challenge screens, TOTP/SMS second-factor checks, `aal2` policy requirements or MFA release gates now, including for platform staff. Retain server-side permissions, tenant isolation, verified email, session protection, rate limits, audit trails and recent primary authentication for ownership/billing actions. The session adapter can preserve provider assurance metadata for a future opt-in project, but a valid ordinary authenticated session must not be rejected for lacking MFA. Email confirmation establishes account ownership; it is not a second factor at every sign-in.

Supabase documents verified-email automatic linking and signed-in manual linking (currently documented as beta). Use authenticated, recent-auth linking through the provider flow; never merge identities based on user-supplied email/name. Require a surviving verified login method before unlinking; test conflicts and duplicate-account resolution. [Identity linking](https://supabase.com/docs/guides/auth/auth-identity-linking).

Deactivation changes current application user status, revokes memberships/session refresh and blocks commands even if an access token has not expired. Suspending an organization also denies its staff commands, exports and private reads; public event behavior follows an explicit platform policy. Restoration is audited. Realtime sends minimized invalidations rather than private rows; revocation/reconnect checks must not allow a previously authorized subscription to reveal ongoing private information.

## Onboarding, invitations and claims

Application submission stores a pending request. Approval under a platform reviewer lock creates/activates the org and owner membership in one transaction and records the decision; rejection creates no role. An idempotent retry cannot create two organizations. Future subscription provisioning is a separate lifecycle step, not an implicit authorization grant.

Invitations use hashed random tokens, expiry, intended verified recipient, explicit org/role/event scope and single-use acceptance. Recheck inviter authority and org status at acceptance; prohibit owners being removed concurrently. A participant claim links one event-local entrant after verified evidence/organizer approval; prohibit taking over an already linked record, swapping result identities silently or learning other promoters' participants through a search endpoint.

## Threat model

| Threat | Required control | Required test |
|---|---|---|
| Cross-tenant UUID substitution | Scoped queries, composite FKs, RLS, scoped cache/object/channel IDs. | Missouri staff cannot read/write/export/subscribe to Texas private data via any identifier permutation. |
| Role escalation | Server-owned grants; bounded invitations; current DB roles; no editable role claims. | Athlete cannot self-approve; admin cannot grant Owner/platform; scope forged in body is rejected. |
| Conflicting scores | Event/bracket lock, revisions, idempotency, immutable result records. | Concurrent opposing winners produce one accepted outcome and a visible conflict; no duplicate advancement. |
| Fraudulent/duplicate registration | Unique active entries, capacity locks, server eligibility/fees and verified consent. | Parallel final-seat registration cannot oversell; unverified identity cannot claim another participant. |
| Payment manipulation | Server prices, signed verified webhooks, provider/account mapping, replay-safe inbox. | Fake success redirect and edited price never confirm payment; foreign org webhook mapping fails. |
| Upload abuse | Private buckets; signed upload ownership; MIME decoding/re-encode, size/dimension caps; no executable SVG/HTML; restrictive download headers. | Foreign paths, spoofed MIME, oversized/decompression payloads and public PII files rejected. |
| CSRF/XSS/session abuse | Origin/CSRF checks, secure cookies, output escaping/CSP, bounded sessions and rate limits. | Cross-site mutation fails; unsafe URLs/HTML cannot execute; deactivated accounts fail immediately. |
| Privileged abuse | Explicit audited elevation, reason, recent primary authentication for sensitive account actions, minimized PII; append-only audit permissions. | Ordinary owner cannot change audit history; privileged action creates attributable audit even for reads. |

Use persistent/shared rate limits by actor/IP and action; never depend on one function's memory. Choose provider controls or a small PostgreSQL counter implementation first and measure contention. Structured logs contain request/resource IDs and error codes, not tokens, DOB, legal names or raw payment/waiver bodies. Retention and jurisdiction-specific policies require a separate product/legal decision; this is a technical design, not legal guidance.
