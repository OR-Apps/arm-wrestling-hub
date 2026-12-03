import { writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { z } from "zod";
import {
  profileBirthDateSchema,
  profileSchema,
  signUpSchema,
} from "../src/contracts/foundation";

// This implemented slice derives request shapes from runtime schemas; future-date checks remain documented runtime validation.
export function profileOpenApi() {
  const schema = (value: z.ZodType) =>
    z.toJSONSchema(value, { target: "draft-2020-12", io: "input" });
  const errors = Object.fromEntries(
    [400, 401, 403, 413, 415, 429, 500].map((code) => [
      code,
      {
        description:
          "Validation, inactive/missing identity, support restriction, request size/type, rate limit or sanitized server failure.",
      },
    ]),
  );
  const post = (value: z.ZodType) => ({
    parameters: [
      {
        name: "Origin",
        in: "header",
        required: true,
        schema: { type: "string", format: "uri" },
        description:
          "Must equal APP_ORIGIN; existing session/support guards apply.",
      },
    ],
    requestBody: {
      required: true,
      content: { "application/json": { schema: schema(value) } },
    },
    responses: {
      "200": {
        description:
          "Saved or existing safe signup response; no private birth date is returned.",
      },
      ...errors,
    },
  });
  return {
    openapi: "3.1.0",
    info: {
      title: "Arm Wrestling Hub — private account birth dates",
      version: "0.9.0",
      description:
        "Implemented account slice only. ISO date or empty string; profile dates cannot be in the future. Omitted profile birthDate preserves its value; empty clears it. Account settings are self-only, unavailable during support, and never rewrite event records. Signup needs a real active provider session before collection; duplicates do not authorize changes.",
    },
    servers: [{ url: "/api/v1" }],
    components: {
      securitySchemes: {
        SupabaseCookie: {
          type: "apiKey",
          in: "cookie",
          name: "sb-{project-ref}-auth-token",
          description:
            "Provider-managed HttpOnly cookie family, including project-specific names/chunks.",
        },
      },
    },
    paths: {
      "/profile": {
        get: {
          security: [{ SupabaseCookie: [] }],
          description:
            "The active caller's birth date only. No target account parameter. Private no-store response; support denied.",
          responses: {
            "200": {
              description: "Own saved date or empty string.",
              content: {
                "application/json": {
                  schema: {
                    type: "object",
                    additionalProperties: false,
                    required: ["birthDate"],
                    properties: { birthDate: schema(profileBirthDateSchema) },
                  },
                },
              },
            },
            ...errors,
          },
        },
        post: { security: [{ SupabaseCookie: [] }], ...post(profileSchema) },
      },
      "/auth/sign-up": { post: { security: [], ...post(signUpSchema) } },
      "/profile/password-recovery": {
        post: {
          security: [{ SupabaseCookie: [] }],
          ...post(z.object({}).strict()),
          description:
            "Request a reset link for the signed-in user's own email. Support sessions are denied. Open the link in the requesting browser to complete PKCE recovery.",
        },
      },
    },
  };
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  await writeFile(
    "api/profile.openapi.json",
    JSON.stringify(profileOpenApi(), null, 2) + "\n",
  );
