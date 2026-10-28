import { readFile, writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { z } from "zod";
import {
  createTournamentSchema,
  tournamentActionSchema,
  tournamentTrashSchema,
} from "../src/contracts/tournaments";

// Generate the implemented setup slice from current runtime contracts; application authorization/transaction guards remain authoritative.
export function eventSetupOpenApi() {
  const schema = (value: z.ZodType) =>
    z.toJSONSchema(value, { target: "draft-2020-12", io: "output" });
  const actions = tournamentActionSchema.options
    .filter((a) =>
      [
        "configure",
        "division.create",
        "division.update",
        "division.presets",
        "bracket.reshuffle",
      ].includes(a.shape.type.value),
    )
    .map((a) => a.strict());
  const parameters = [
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
        "Retry identical uncertain delivery with the exact original key/payload; never silently reissue stale commands.",
    },
  ];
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
      200: { description: "Committed draft or command receipt." },
      400: {
        description: "Invalid body, presets, rules or event-local schedule.",
      },
      401: { description: "Missing verified current session." },
      404: {
        description: "Event/promoter unavailable or current authority denied.",
      },
      409: {
        description:
          "Conflicting class rules, begun competition, locked roster or uncertain actor/support context.",
      },
      412: { description: "Stale revision; review current committed state." },
      413: { description: "Body exceeds32KiB." },
      415: { description: "JSON required." },
      500: { description: "Private diagnostics suppressed." },
    },
  });
  return {
    openapi: "3.1.0",
    info: {
      title: "Arm Wrestling Hub — tournament setup",
      version: "0.7.0",
      description:
        "Implemented setup slice only. Schemas show canonical validated JSON; runtime retains compatible form coercions. New optional fields omitted by older clients preserve existing settings. Default competitive divisions are separate from compatible legacy category/skill eligibility.",
    },
    servers: [{ url: "/api/v1" }],
    components: {
      securitySchemes: {
        SupabaseCookie: {
          type: "apiKey",
          in: "cookie",
          name: "sb-{project-ref}-auth-token",
          description:
            "Provider-managed HttpOnly cookie family; actual name/chunks vary by configured project. Caller account/role fields are not authority.",
        },
      },
    },
    paths: {
      "/tournaments": {
        post: operation(
          "createTournamentWithPresets",
          createTournamentSchema,
          "Current promoter owner/admin or platform administrator creates an atomic draft, or publishes and opens registration when openRegistration=true. Opening requires active classes and a future/omitted deadline; failures roll back the entire creation. Private events stay staff-entry only. Explicit classPresets override seedDefaults; empty selections create no classes. Existing weight, age, schedule and waiver validation is preserved. Platform administrators require a reason.",
        ),
      },
      "/tournaments/trash": {
        get: {
          operationId: "tournamentTrash",
          description:
            "Scoped list of recoverably deleted events for current promoter owners/admins and platform administrators. No private entrants or contacts.",
          security: [{ SupabaseCookie: [] }],
          responses: {
            200: { description: "Authorized trash list." },
            401: { description: "Sign in required." },
          },
        },
      },
      "/tournaments/{eventId}/trash": {
        post: operation(
          "trashTournament",
          tournamentTrashSchema,
          "Exact event-name confirmation, reason, UUID idempotency key and current revision required. Current promoter owner/admin or platform administrator may hide an event and release its table calls; entrant/bracket/result history is retained. No hard deletion.",
        ),
      },
      "/tournaments/{eventId}/restore": {
        post: operation(
          "restoreTournament",
          tournamentTrashSchema,
          "Restore only an authorized trashed event after exact-name confirmation and revision validation. Previously open/check-in/running events restore with registration closed; tables do not restart automatically.",
        ),
      },
      "/tournaments/{eventId}/commands": {
        post: {
          ...operation(
            "tournamentSetupCommand",
            z
              .object({
                expectedRevision: z.number().int().positive(),
                command: z.union(actions),
              })
              .strict(),
            "This slice covers configure, custom division create/update, division.presets and bracket.reshuffle. Capabilities, event lock, reasons, revision/idempotency/audit, existing eligibility, capacity and roster locks apply. Presets insert once/preserve identical classes and roll back all conflicting batches. Reshuffle requires no recorded match start/score anywhere in immutable tournament history, preserves the previous draw/version, creates a changed unplayed draw and reschedules tables safely. Undo does not restore reshuffle permission. Omitted rulesText/schedule/divisionName preserve configured values; explicit empty rules/schedule clear them.",
          ),
          parameters: [
            ...parameters,
            {
              name: "eventId",
              in: "path",
              required: true,
              schema: { type: "string", format: "uuid" },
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
  const path = "api/event-setup.openapi.json",
    output = JSON.stringify(eventSetupOpenApi(), null, 2) + "\n";
  if (process.argv.includes("--check")) {
    if ((await readFile(path, "utf8")) !== output)
      throw Error("Regenerate the event setup API contract.");
    console.log("Event setup OpenAPI matches runtime contracts.");
  } else {
    await writeFile(path, output);
    console.log("Event setup OpenAPI generated.");
  }
}
