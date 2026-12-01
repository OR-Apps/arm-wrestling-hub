import { z } from "zod";
import { passwordSchema } from "./foundation";

// Each method accepts only the fields used by that operation.
const common = {
  expectedVersion: z.number().int().positive(),
  reason: z.string().trim().min(8).max(500),
};
export const adminPasswordResetSchema = z.discriminatedUnion("method", [
  z.object({ ...common, method: z.literal("email") }).strict(),
  z
    .object({
      ...common,
      method: z.literal("direct"),
      password: passwordSchema.meta({ writeOnly: true, format: "password" }),
    })
    .strict(),
]);
