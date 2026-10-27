import { z } from "zod";
import { uuidSchema } from "./foundation";
import { roadmapStatuses, roadmapDeliveries } from "../domain/roadmap";

// Administrator contracts are closed; callers cannot choose audit identity, revision increments or permanent keys.
export const roadmapItemSchema = z
  .object({
    expectedRevision: z.number().int().min(0),
    phaseId: uuidSchema,
    title: z.string().trim().min(3).max(150),
    summary: z.string().trim().min(5).max(1200),
    status: z.enum(roadmapStatuses),
    delivery: z.enum(roadmapDeliveries),
    priority: z.enum(["high", "medium", "low"]),
    isPublic: z.boolean(),
    sortOrder: z.number().int().min(0).max(10000),
    reason: z.string().trim().min(8).max(500),
  })
  .strict();
export const roadmapPhaseSchema = z
  .object({
    title: z.string().trim().min(2).max(100),
    summary: z.string().trim().max(300),
    sortOrder: z.number().int().min(0).max(10000),
    reason: z.string().trim().min(8).max(500),
  })
  .strict();
