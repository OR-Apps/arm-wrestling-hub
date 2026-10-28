import { readFile, writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { z } from "zod";
import { registrationAccountSearchSchema } from "../src/contracts/registration-workflow";
import {
  registrationOpenAction,
  registrationAccountAction,
} from "../src/contracts/tournaments";

// Document only these implemented additions, deriving canonical validated JSON from the same closed runtime schemas.
export function registrationOpenApi() {
  const schema = (value: z.ZodType) =>
    z.toJSONSchema(value, { target: "draft-2020-12", io: "output" });
  const parameters = [
    {
      name: "eventId",
      in: "path",
      required: true,
      schema: { type: "string", format: "uuid" },
    },
    {
      name: "Origin",
      in: "header",
      required: true,
      description: "Must equal APP_ORIGIN. Use the current browser session.",
      schema: { type: "string", format: "uri" },
    },
  ];
  const responses = Object.fromEntries(
    [400, 401, 403, 404, 409, 412, 413, 415, 429].map((code) => [
      code,
      {
        description:
          "Validation, authentication, permission, state, stale revision, request size/type or rate-limit failure. Private diagnostics are suppressed.",
        content: {
          "application/json": {
            schema: {
              type: "object",
              required: ["error"],
              properties: { error: { type: "string" } },
            },
          },
        },
      },
    ]),
  );
  const operation = (
    operationId: string,
    body: z.ZodType,
    description: string,
  ) => ({
    operationId,
    description,
    security: [{ SupabaseCookie: [] }],
    parameters,
    requestBody: {
      required: true,
      content: { "application/json": { schema: schema(body) } },
    },
    responses: {
      ...responses,
      200: {
        description: "Current authorized data or committed command receipt.",
      },
      500: {
        description: "Unexpected failure; private diagnostics suppressed.",
      },
    },
  });
  return {
    openapi: "3.1.0",
    info: {
      title: "Arm Wrestling Hub — registration workflow additions",
      version: "0.5.0",
      description:
        "Implemented slice, not the complete tournament API. Schemas show canonical validated JSON including defaults; runtime also accepts legacy boolean strings and numeric form values. Current SQL authority and support-session checks apply on every request.",
    },
    servers: [{ url: "/api/v1" }],
    components: {
      securitySchemes: {
        SupabaseCookie: {
          type: "apiKey",
          in: "cookie",
          name: "sb-{project-ref}-auth-token",
          description:
            "Provider-managed HttpOnly cookie family; project name and optional .0/.1 chunks vary. Caller-supplied account/role headers grant no authority.",
        },
      },
    },
    paths: {
      "/tournaments/{eventId}/registration-accounts/search": {
        post: operation(
          "searchRegistrationAccounts",
          registrationAccountSearchSchema,
          "Requires registration.manage for this event. Searches eligible active account names, 20 results per page plus hasMore and offset; each result contains selectionId, displayName, public-only nickname/state/country and nullable existing participantId/participantName. No contact or Auth IDs. No-store; 60 searches/minute/effective actor. Query text is excluded from audit logs. Idempotency-Key is not required.",
        ),
      },
      "/tournaments/{eventId}/commands": {
        post: {
          ...operation(
            "registrationWorkflowCommand",
            z
              .object({
                expectedRevision: z.number().int().positive(),
                command: z.union([
                  registrationOpenAction,
                  registrationAccountAction,
                ]),
              })
              .strict(),
            "This slice documents registration.open and registration.account only. Opening requires tournament.publish, an allowed lifecycle, active class and unexpired configured deadline; publishes and opens once. Account entry requires registration.manage, explicit eligible opaque selection, consent/current waiver and class eligibility; participantId cannot accompany account selection. Uses existing capacity, waitlist and roster locks. No name-based walk-in linking or staff grant. Refresh after a receipt; never auto-retry stale work with a new key.",
          ),
          parameters: [
            ...parameters,
            {
              name: "Idempotency-Key",
              in: "header",
              required: true,
              schema: { type: "string", format: "uuid" },
              description:
                "Reuse the exact key and payload after uncertain delivery.",
            },
          ],
        },
      },
    },
  };
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const path = "api/registration.openapi.json",
    output = JSON.stringify(registrationOpenApi(), null, 2) + "\n";
  if (process.argv.includes("--check")) {
    if ((await readFile(path, "utf8")) !== output)
      throw Error("Regenerate the registration OpenAPI contract.");
    console.log("Registration OpenAPI contract matches runtime schemas.");
  } else {
    await writeFile(path, output);
    console.log("Registration OpenAPI contract generated.");
  }
}
