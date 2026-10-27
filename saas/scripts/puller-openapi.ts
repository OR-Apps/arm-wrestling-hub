import { readFile, writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { z } from "zod";
import {
  pullerProfileSchema,
  photoSchema,
  challengeSchema,
  affiliationSchema,
} from "../src/contracts/pullers";

// Generate only implemented puller endpoints from their closed runtime contracts; no production credentials or client tokens belong here.
export function pullerOpenApi() {
  const schema = (value: z.ZodType) =>
    z.toJSONSchema(value, { target: "draft-2020-12" });
  const error = {
    description:
      "A bounded validation, authentication, permission, duplicate or stale-revision error.",
    content: {
      "application/json": {
        schema: {
          type: "object",
          required: ["error"],
          properties: { error: { type: "string" } },
        },
      },
    },
  };
  const responses = {
    200: {
      description:
        "Current authorized data or committed command acknowledgement.",
    },
    400: error,
    401: error,
    403: error,
    404: error,
    409: error,
    412: error,
    413: error,
    415: error,
    500: {
      description: "Unexpected failure with private diagnostics suppressed.",
    },
  };
  const write = (operationId: string, body: object, description: string) => ({
    operationId,
    description,
    security: [{ SupabaseCookie: [] }],
    parameters: [
      {
        name: "Origin",
        in: "header",
        required: true,
        schema: { type: "string", format: "uri" },
        description: "Must equal APP_ORIGIN.",
      },
      {
        name: "Idempotency-Key",
        in: "header",
        required: true,
        schema: { type: "string", format: "uuid" },
        description:
          "Reuse the same key and exact payload after an uncertain acknowledgement.",
      },
    ],
    requestBody: {
      required: true,
      content: { "application/json": { schema: body } },
    },
    responses,
  });
  return {
    openapi: "3.1.0",
    info: {
      title: "Arm Wrestling Hub — puller profiles and requests",
      version: "0.4.0",
      description:
        "Implemented profile/challenge/affiliation slice only. Cookie sessions, Origin and current SQL authority are required for mutations. Scheduling and supermatch scoring are excluded.",
    },
    servers: [{ url: "/api/v1" }],
    components: {
      securitySchemes: {
        SupabaseCookie: {
          type: "apiKey",
          in: "cookie",
          name: "sb-{project-ref}-auth-token",
          description:
            "Provider-managed HttpOnly cookie family. The configured Supabase project determines the actual name; large sessions may use .0/.1 chunks. Use browser credentials, not a caller-supplied user or role.",
          "x-cookie-name-template": "sb-{project-ref}-auth-token[.chunk]",
        },
      },
    },
    paths: {
      "/pullers/me": {
        get: {
          operationId: "ownPullerProfile",
          description:
            "Own opt-in profile, including revision and visibility. Contains no phone/email.",
          security: [{ SupabaseCookie: [] }],
          responses,
        },
        post: write(
          "saveOwnPullerProfile",
          schema(pullerProfileSchema),
          "Update only the effective account’s public profile. Social links require HTTPS and expected platform hosts. Unknown properties are rejected.",
        ),
      },
      "/pullers/me/photo": {
        post: write(
          "saveOwnPullerPhoto",
          schema(photoSchema),
          "Base64 JPG/PNG/WebP, at most28000 characters. The server limits decompression, crops192px, re-encodes JPEG and strips metadata. null explicitly removes the photo. Revision and support audit rules apply.",
        ),
      },
      "/pullers/{profileId}": {
        parameters: [
          {
            name: "profileId",
            in: "path",
            required: true,
            schema: { type: "string", format: "uuid" },
            description:
              "Public profile ID, never an Auth ID or event participant ID.",
          },
        ],
        get: {
          operationId: "pullerProfile",
          description:
            "Published active/confirmed profile plus safe public activity; an owner can privately preview their own unpublished profile. Hidden/unavailable profiles return404. Pending messages, contact and eligibility data are excluded.",
          security: [{}, { SupabaseCookie: [] }],
          responses,
        },
      },
      "/pullers/{profileId}/photo": {
        parameters: [
          {
            name: "profileId",
            in: "path",
            required: true,
            schema: { type: "string", format: "uuid" },
          },
        ],
        get: {
          operationId: "pullerPhoto",
          description:
            "Same current visibility as the profile. private,no-store response; no redirect, external URL or mutable-file dependency.",
          security: [{}, { SupabaseCookie: [] }],
          responses: {
            ...responses,
            200: {
              description: "Sanitized bounded JPEG.",
              content: {
                "image/jpeg": { schema: { type: "string", format: "binary" } },
              },
            },
          },
        },
      },
      "/challenges": {
        get: {
          operationId: "ownChallenges",
          description:
            "At most100 received/sent challenges for the effective puller. Pending messages are private to the parties.",
          security: [{ SupabaseCookie: [] }],
          responses,
        },
        post: write(
          "challengeCommand",
          schema(challengeSchema),
          "Request requires both active published profiles open to challenges. At most one pending request per pair in either direction; ten new requests per day. Only recipient accepts/declines. Sender cancels pending; either party withdraws accepted. Accepted public activity is an agreement, never a score.",
        ),
      },
      "/affiliations": {
        get: {
          operationId: "affiliationInbox",
          description:
            "At most200 own or currently manageable promoter affiliation requests. No Auth IDs or private account contacts.",
          security: [{ SupabaseCookie: [] }],
          responses,
        },
        post: write(
          "affiliationCommand",
          schema(affiliationSchema),
          "Pullers request a currently public, non-sample promoter association; owner/admin or platform administrator approves/declines/revokes. The puller may withdraw. Platform decisions require reasons. Never creates a membership or staff grant.",
        ),
      },
    },
  };
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const output = JSON.stringify(pullerOpenApi(), null, 2) + "\n",
    path = "api/pullers.openapi.json";
  if (process.argv.includes("--check")) {
    if ((await readFile(path, "utf8")) !== output)
      throw Error("Regenerate the puller OpenAPI contract.");
    console.log("Puller OpenAPI contract matches runtime schemas.");
  } else {
    await writeFile(path, output);
    console.log("Puller OpenAPI contract generated.");
  }
}
