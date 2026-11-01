import { writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { z } from "zod";
import {
  clubWriteSchema,
  clubMembershipSchema,
  clubStatusSchema,
  discoverySearchSchema,
  geoPointSchema,
} from "../src/contracts/clubs";
import { photoSchema } from "../src/contracts/pullers";

// Runtime schemas remain authoritative for payloads; prose records refinements, actor boundaries and private projections.
export function clubsOpenApi() {
  const schema = (value: z.ZodType) =>
    z.toJSONSchema(value, { target: "draft-2020-12", io: "input" });
  const errors = Object.fromEntries(
    [400, 401, 403, 404, 409, 413, 415, 429, 500, 503].map((code) => [
      code,
      {
        description:
          "Validation, missing/inactive actor, denied access, absent club, stale revision/state, request limits or sanitized service failure.",
      },
    ]),
  );
  const actor = [{ SupabaseCookie: [] }];
  const success = (description: string) => ({
    "200": { description },
    ...errors,
  });
  const post = (input: z.ZodType, description: string, anonymous = false) => ({
    description,
    security: anonymous ? [] : actor,
    parameters: [
      {
        name: "Origin",
        in: "header",
        required: true,
        schema: { type: "string", format: "uri" },
        description: "Must match APP_ORIGIN.",
      },
      ...(!anonymous
        ? [
            {
              name: "Idempotency-Key",
              in: "header",
              required: true,
              schema: { type: "string", format: "uuid" },
              description:
                "Actor-bound receipt. Reusing a key with different input conflicts.",
            },
          ]
        : []),
    ],
    requestBody: {
      required: true,
      content: { "application/json": { schema: schema(input) } },
    },
    responses: success(
      "Private/no-store response. Writes return a revision and safe message; create/edit also return the club profile redirect.",
    ),
  });
  const clubId = {
    name: "id",
    in: "path",
    required: true,
    schema: { type: "string", format: "uuid" },
  };
  return {
    openapi: "3.1.0",
    info: {
      title: "Arm Wrestling Hub — clubs discovery",
      version: "0.10.0",
      description:
        "Implemented clubs-only slice. Viewer GPS stays in POST bodies/page memory; no account location tracking. Future entity kinds are rejected. Apple signing keys are server-only; a short-lived domain-scoped mapkit_js token is public. All responses are private/no-store.",
    },
    servers: [{ url: "/api/v1" }],
    components: {
      securitySchemes: {
        SupabaseCookie: {
          type: "apiKey",
          in: "cookie",
          name: "sb-{project-ref}-auth-token",
          description:
            "Provider-verified cookie family; current activation, session and effective support actor are checked.",
        },
      },
      schemas: { PublicPoint: schema(geoPointSchema) },
    },
    paths: {
      "/discovery/search": {
        post: {
          ...post(
            discoverySearchSchema,
            "Anonymous public-only projection even for signed-in members. Center/radius use geography meters; west > east crosses the antimeridian. Page size 24; at most 1,000 markers with mapTruncated/total. Distances/bounds/sorting use public pins only; approximate pins snap to 0.05 degrees. Returns clubs, features, total, mapTruncated; no Auth IDs, contacts, private venue or requests.",
            true,
          ),
        },
      },
      "/maps/token": {
        get: {
          security: [],
          description:
            "Five-minute ES256 MapKit JS token scoped to the configured app hostname, never a caller-selected domain. Returns token/expiresAt. Separate hashed rate bucket; 503 with safe fallback if Apple is not configured. No private key or diagnostics.",
          responses: success(
            "MapKit JS authorization token and expiration timestamp.",
          ),
        },
      },
      "/clubs": {
        get: {
          security: actor,
          parameters: [
            {
              name: "view",
              in: "query",
              schema: { type: "string", enum: ["manage"] },
            },
          ],
          description:
            "Own club/request history, or manage summaries allowed by current effective grants. Administrators manage all clubs. No private practice fields or owner Auth ID.",
          responses: success(
            "Summary array: id/name/city/region/country/status/revision/role, optional membershipStatus or ownerLabel.",
          ),
        },
        post: post(
          clubWriteSchema,
          "Any active eligible account creates and publishes immediately, expectedRevision=0. Server chooses owner. Exact mode requires confirmPublicVenue and identical public/venue points. Approximate public point is independent of private venue. Ownership grants no promoter/platform authority.",
        ),
      },
      "/clubs/{id}": {
        parameters: [clubId],
        get: {
          security: [{}, { SupabaseCookie: [] }],
          description:
            "ClubDetail: club public metadata/status/revision, current membership or null, manage/owner/administer permissions, approved public members using separate profile/membership UUIDs, manager-only requests, and privateVenue or null. Private address/coordinates/instructions require currently approved eligible membership or management. Pending/rejected/removed/deactivated viewers never receive them. Unpublished club detail requires management; ordinary former members can withdraw/leave through their history. No account contacts/Auth IDs.",
          responses: success(
            "Current viewer's explicit ClubDetail projection or 404.",
          ),
        },
        post: post(
          clubWriteSchema,
          "Current club manager/owner or audited platform administrator edits at expectedRevision>0. Archived clubs must first be restored. Club lock serializes concurrent mutations.",
        ),
      },
      "/clubs/{id}/memberships": {
        parameters: [clubId],
        post: post(
          clubMembershipSchema,
          "Request requires public membership consent; intro visible only to managers. User cannot choose a role/identity. Withdraw/leave is self-only; approve/reject/remove require club management. Owner/admin alone can promote/demote/transfer ownership; those operations are denied in support sessions. Last owner cannot leave. Stale revisions and duplicate pending/active membership conflict.",
        ),
      },
      "/clubs/{id}/status": {
        parameters: [clubId],
        post: post(
          clubStatusSchema,
          "Owner/audited platform admin only. Publish/unpublish, archive with exact typed club name, restore to private draft. Retain membership records; archived ordinary members cannot read private detail but may leave.",
        ),
      },
      "/clubs/{id}/photo": {
        parameters: [clubId],
        get: {
          security: [{}, { SupabaseCookie: [] }],
          description:
            "Same visibility as club; metadata-stripped JPEG. No remote source URLs.",
          responses: {
            "200": {
              description: "JPEG bytes, private/no-store.",
              content: {
                "image/jpeg": { schema: { type: "string", format: "binary" } },
              },
            },
            ...errors,
          },
        },
        post: post(
          photoSchema,
          "Current club manager/owner/audited admin, revision-checked. Bounded JPEG/PNG/WebP is decoded/re-encoded without metadata; empty data removes the photo. Raw image storage has no runtime/browser grants.",
        ),
      },
    },
  };
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  await writeFile(
    "api/clubs.openapi.json",
    JSON.stringify(clubsOpenApi(), null, 2) + "\n",
  );
