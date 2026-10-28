import { z } from "zod";
import { weightPresetIds } from "../domain/tournament-classes";

// Schedule input uses explicit event-local date/time values; services validate and store UTC instants.
export const scheduleBlockSchema = z
  .object({
    title: z.string().trim().min(2).max(120),
    startsAt: z.string().min(10).max(40),
    endsAt: z.string().min(10).max(40),
  })
  .strict();
export const presetSelectionSchema = z
  .object({
    divisionName: z.string().trim().min(1).max(60),
    presetId: z.enum(weightPresetIds),
    arms: z
      .array(z.enum(["Right", "Left"]))
      .min(1)
      .max(2)
      .refine((a) => new Set(a).size === a.length, "Choose each arm once."),
  })
  .strict();
export type ScheduleBlock = {
  title: string;
  starts_at: string;
  ends_at: string;
};
