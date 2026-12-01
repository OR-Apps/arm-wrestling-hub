# Implemented API slices

`pullers.openapi.json` is generated from the actual closed request schemas using `node --import tsx scripts/puller-openapi.ts`. Run with `--check` to detect drift. JSON has no comments; this file explains its scope and generation. The document covers implemented puller profiles, sanitized photographs, supermatch challenge/acceptance and promoter affiliations only. Existing tournament endpoints remain documented in guide21; this is not a claim that the entire proposed architecture API exists.

Cookie authentication uses Supabase's project-specific HttpOnly cookie family, sometimes chunked. OpenAPI records the name template in its security scheme; browser calls use credentials automatically. It is not a bearer-token endpoint and does not accept an actor/role supplied by the caller. Input schemas describe structural bounds; the runtime additionally validates platform hosts, current consent, visibility, permissions and revisions. Expected command messages are bounded and diagnostics stay private. Photos and private/public profile responses use no-store headers.

User-management password resets are described in `admin-password-reset.openapi.json`. The administrator submits one method at a time. The email destination is resolved from the selected account on the server. The direct method accepts a write-only password.
