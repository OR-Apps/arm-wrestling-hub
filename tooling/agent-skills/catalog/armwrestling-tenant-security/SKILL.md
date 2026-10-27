---
name: armwrestling-tenant-security
description: Preserve Arm Wrestling Hub promoter, tournament, table and athlete access boundaries when changing authorization, private projections, database transactions, support sessions or permission-sensitive caching.
---

# Arm Wrestling tenant security

Use the current implementation as the access contract. This skill does not authorize hosted database changes, identity provisioning or a security redesign.

## Find the boundary being changed

From the repository root, read `AGENTS.md` and the applicable parts of `docs/20-tournament-implementation.md`, `docs/21-tournament-api-and-import.md` and `docs/23-roadmap-and-samples.md`. `docs/05-rbac-and-tenant-security.md` is design history: resolve differences against current SQL, contracts and checkpoint evidence.

Trace the caller through `saas/src/server/identity.ts`, `actor-context.ts`, `database.ts` and the affected API/service into `saas/db/migrations/`. Record which promoter, tournament, table or owned registration authorizes the operation. Customer copy says Promoter; compatible organization identifiers remain internal.

## Preserve these implementation boundaries

- Ordinary queries use restricted `app_runtime`, RLS and parameterized SQL. Use `withIdentity` for verified effective actors and `withActor` only at its existing verified/anonymous boundaries. All work inside the callback uses its transaction client. `set_config(..., true)` makes actor/reason/support/session context transaction-local; never use session-wide pooled identity or caller-supplied actor IDs as authority.
- Recheck current activation, promoter status, membership and event/table assignments for private operations. A visible button, cached role, JWT user metadata, source ownership flag or request intent header is not authorization. Platform administration and athlete self-service are distinct capabilities.
- Preserve both real and effective support actors, the hashed session-bound grant, current target permissions and expiry. An expired/revoked support cookie must not silently recover administrator powers. Keep explicit exit and stale-tab rejection; preserve existing prohibitions on nested/admin targets and account-security/platform-role changes.
- Public projections exclude contact phone/email, birth dates, measured weights, guardian details, global account IDs, role grants and support secrets. Samples stay separate from Auth, registrations, results and inferred affiliations. Review exports and public live payloads as well as pages.
- Do not introduce cross-request caching of identity, role decisions or support state. For other private caches, document tenant/actor/permission scope and invalidation before implementation; request-local `React.cache` is a different mechanism.
- Preserve the permission-aware ETag in `saas/src/server/tournament-api.ts`: actor, support session and current capabilities affect conditional responses even when tournament revision is unchanged. Check authorization before returning 304; membership/table changes and support expiry must not leave a stale privileged view valid.
- SQL changes use a new operator-applied migration. Never edit an applied migration, widen browser grants or switch to an owner/service key to fix a denial. Read the PostgreSQL skill before authoring SQL or RLS tests.

## Verify the changed boundary

Extend the relevant local suite in `saas/tests/integration/` when behavior changes. Choose cases that exercise the risk: another promoter's resource ID; another tournament/table in the same promoter; anonymous/athlete access; revoked membership/deactivated actor; pooled transactions after success and rollback; stale support grants; private fields in public responses. Include the authorized success path so a blanket denial cannot pass as isolation.

Use the repository's local-service runner and synthetic fixtures; remote integrations are forbidden. Report actual checks, affected permission boundaries and remaining limits. Do not claim a production penetration test from local regression results.
