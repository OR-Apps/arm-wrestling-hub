import { z } from "zod";
import { uuidSchema } from "./foundation";
import { scheduleBlockSchema, presetSelectionSchema } from "./event-setup";

// Commands are closed unions: a caller cannot smuggle ownership, roles, graph data or revisions into another action.
const text = z.string().trim();
const reason = text
  .min(8, "Explain the change in at least 8 characters.")
  .max(500);
const optionalNumber = z.preprocess(
  (value) => (value === "" || value === null ? undefined : value),
  z.coerce.number().finite().nonnegative().optional(),
);
const bool = z.preprocess(
  (value) => (value === "true" ? true : value === "false" ? false : value),
  z.boolean(),
);
export const eventStatuses = [
  "draft",
  "published",
  "registration_open",
  "registration_closed",
  "check_in",
  "running",
  "completed",
  "archived",
  "cancelled",
  "postponed",
] as const;
export const eventFields = z
  .object({
    name: text.min(2).max(150),
    description: text.max(4000).default(""),
    venue: text.max(300).default(""),
    startsAt: text.min(10).max(40),
    endsAt: text.max(40).default(""),
    timeZone: text.min(1).max(100),
    registrationClosesAt: text.max(40).default(""),
    visibility: z.enum(["public", "unlisted", "private"]).default("public"),
    tableCount: z.coerce.number().int().min(1).max(20).default(4),
    autoAssign: bool.default(true),
    waiverText: text.max(4000).default(""),
    rulesText: text.max(8000).optional(),
    schedule: z.array(scheduleBlockSchema).max(20).optional(),
  })
  .strict();
export const createTournamentSchema = eventFields
  .extend({
    organizationId: uuidSchema,
    seedDefaults: bool.default(true),
    openRegistration: bool.default(false),
    reason: reason.optional(),
    classPresets: z.array(presetSelectionSchema).max(12).optional(),
  })
  .strict();
export const divisionFields = z
  .object({
    name: text.min(1).max(150),
    divisionName: text.min(1).max(60).optional(),
    category: z
      .enum(["Men", "Women", "Masters", "Kids", "Open", "Custom"])
      .default("Open"),
    skill: z.enum(["Amateur", "Pro", "Open"]).default("Open"),
    minAge: optionalNumber,
    maxAge: optionalNumber,
    minWeight: optionalNumber,
    maxWeight: optionalNumber,
    weightUnit: z.enum(["lb", "kg"]).default("lb"),
    capacity: optionalNumber,
  })
  .strict()
  .superRefine((value, ctx) => {
    for (const key of ["minAge", "maxAge"] as const)
      if (
        value[key] !== undefined &&
        (!Number.isInteger(value[key]) || value[key]! > 120)
      )
        ctx.addIssue({
          code: "custom",
          path: [key],
          message: "Use a whole age from 0 to 120.",
        });
    if (
      value.minAge !== undefined &&
      value.maxAge !== undefined &&
      value.minAge > value.maxAge
    )
      ctx.addIssue({
        code: "custom",
        message: "Minimum age must not exceed maximum age.",
      });
    if (
      value.minWeight !== undefined &&
      value.maxWeight !== undefined &&
      value.minWeight >= value.maxWeight
    )
      ctx.addIssue({
        code: "custom",
        message: "Minimum weight must be below maximum weight.",
      });
    if (
      value.capacity !== undefined &&
      (!Number.isInteger(value.capacity) ||
        value.capacity < 2 ||
        value.capacity > 1024)
    )
      ctx.addIssue({ code: "custom", message: "Capacity must be 2–1024." });
  });
export const registrationSchema = z
  .object({
    displayName: text.min(1).max(150),
    divisionIds: z.array(uuidSchema).min(1).max(100),
    participantId: uuidSchema.optional(),
    publicDisplay: bool,
    waiverAccepted: bool.default(false),
    waiverVersion: z.number().int().positive().optional(),
    guardianConfirmed: bool.default(false),
    guardianName: text.max(150).default(""),
    birthDate: z.union([z.iso.date(), z.literal("")]).default(""),
    weight: optionalNumber,
    weightUnit: z.enum(["lb", "kg"]).default("lb"),
    category: z.enum(["Men", "Women", "Open", "Youth"]).default("Open"),
    allowWaitlist: bool.default(true),
  })
  .strict()
  .refine(
    (value) => new Set(value.divisionIds).size === value.divisionIds.length,
    "Choose each division only once.",
  );
const bracketId = uuidSchema,
  nodeKey = text.regex(/^(W|L|GF1|GF2):[0-9]+:[0-9]+$/);
// Share these exact closed contracts with the implemented registration API documentation.
export const registrationOpenAction = z
  .object({ type: z.literal("registration.open"), reason })
  .strict();
export const registrationAccountAction = z
  .object({
    type: z.literal("registration.account"),
    accountProfileId: uuidSchema,
    registration: registrationSchema,
  })
  .strict();
export const tournamentActionSchema = z.discriminatedUnion("type", [
  registrationOpenAction,
  z.object({ type: z.literal("configure"), settings: eventFields, reason }),
  z.object({
    type: z.literal("status"),
    status: z.enum(eventStatuses),
    reason,
  }),
  z.object({
    type: z.literal("division.presets"),
    selections: z.array(presetSelectionSchema).min(1).max(12),
    reason,
  }),
  z.object({
    type: z.literal("division.create"),
    division: divisionFields,
    arms: z
      .array(z.enum(["Right", "Left"]))
      .min(1)
      .max(2),
  }),
  z.object({
    type: z.literal("division.update"),
    divisionId: uuidSchema,
    division: divisionFields,
    bothArms: bool.default(true),
    reason,
  }),
  z.object({
    type: z.literal("division.remove"),
    divisionId: uuidSchema,
    bothArms: bool.default(true),
    reason,
  }),
  z.object({
    type: z.literal("registration.assisted"),
    registration: registrationSchema,
  }),
  registrationAccountAction,
  z.object({
    type: z.literal("registration.cancel"),
    entryId: uuidSchema,
    reason,
  }),
  z.object({
    type: z.literal("registration.move"),
    entryId: uuidSchema,
    divisionId: uuidSchema,
    reason,
  }),
  z.object({
    type: z.literal("registration.checkin"),
    entryId: uuidSchema,
    checkedIn: bool,
    weighedIn: bool,
  }),
  z.object({
    type: z.literal("participant.rename"),
    participantId: uuidSchema,
    displayName: text.min(1).max(150),
    reason,
  }),
  z.object({
    type: z.literal("bracket.start"),
    divisionId: uuidSchema,
    reason,
  }),
  z.object({ type: z.literal("bracket.reset"), bracketId, reason }),
  z.object({ type: z.literal("bracket.reshuffle"), bracketId, reason }),
  z.object({ type: z.literal("bracket.cancel"), bracketId, reason }),
  z.object({ type: z.literal("bracket.finalize"), bracketId, reason }),
  z.object({ type: z.literal("bracket.reopen"), bracketId, reason }),
  z.object({
    type: z.literal("match.score"),
    bracketId,
    nodeKey,
    winnerId: uuidSchema,
  }),
  z.object({
    type: z.literal("match.undo"),
    bracketId,
    nodeKey,
    reason,
    confirmedInvalidated: z.array(nodeKey).max(2048),
  }),
  z.object({
    type: z.literal("table.assign"),
    bracketId,
    nodeKey,
    tableNumber: z.coerce.number().int().min(1).max(20),
  }),
  z.object({ type: z.literal("table.unassign"), assignmentId: uuidSchema }),
  z.object({ type: z.literal("table.start"), assignmentId: uuidSchema }),
  z.object({ type: z.literal("table.resume") }),
  z.object({
    type: z.literal("table.configure"),
    tableCount: z.coerce.number().int().min(1).max(20),
    autoAssign: bool,
    reason,
  }),
  z.object({
    type: z.literal("staff"),
    userId: uuidSchema,
    role: z.enum(["director", "scorekeeper"]),
    tableNumber: optionalNumber,
    status: z.enum(["active", "revoked"]),
    reason,
  }),
]);
// Strictness applies to each union member and to the outer optimistic concurrency envelope.
export const tournamentCommandSchema = z
  .object({
    expectedRevision: z.number().int().positive(),
    command: tournamentActionSchema.options[0]
      .strict()
      .or(
        z.union(
          tournamentActionSchema.options
            .slice(1)
            .map((schema) => schema.strict()),
        ),
      ),
  })
  .strict();
export type TournamentCommand = z.infer<typeof tournamentActionSchema>;
export type EventFields = z.infer<typeof eventFields>;
export type DivisionFields = z.infer<typeof divisionFields>;
export type RegistrationInput = z.infer<typeof registrationSchema>;
export const selfRegistrationSchema = z
  .object({
    expectedRevision: z.number().int().positive(),
    registration: registrationSchema,
  })
  .strict();
export const supportStartSchema = z
  .object({ userId: uuidSchema, reason })
  .strict();
export const userUpdateSchema = z
  .object({
    displayName: text.min(1).max(100),
    status: z.enum(["active", "deactivated"]),
    isPlatformAdmin: bool,
    expectedVersion: z.number().int().positive(),
    reason,
  })
  .strict();
export const membershipSchema = z
  .object({
    organizationId: uuidSchema,
    userId: uuidSchema,
    role: z.enum(["owner", "admin", "director", "scorekeeper"]),
    status: z.enum(["active", "revoked"]),
    reason,
  })
  .strict();
export const capabilities = [
  "tournament.read",
  "tournament.configure",
  "tournament.details",
  "tournament.publish",
  "tournament.delete",
  "tournament.staff",
  "registration.manage",
  "registration.share",
  "bracket.manage",
  "match.record",
  "match.correct",
  "table.manage",
  "results.publish",
  "tournament.export",
] as const;

// Destructive-looking cleanup is recoverable and requires an exact event-name confirmation plus a reason.
export const tournamentTrashSchema = z
  .object({
    expectedRevision: z.number().int().positive(),
    confirmation: text.min(2).max(150),
    reason,
  })
  .strict();
