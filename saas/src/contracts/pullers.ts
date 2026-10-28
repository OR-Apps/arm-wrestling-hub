import { z } from "zod";
import { socialPlatforms } from "../domain/pullers";
import { uuidSchema } from "./foundation";

const hosts: Record<string, string[]> = {
  facebook: ["facebook.com", "fb.com"],
  instagram: ["instagram.com"],
  youtube: ["youtube.com", "youtu.be"],
  tiktok: ["tiktok.com"],
  x: ["x.com", "twitter.com"],
  twitch: ["twitch.tv"],
  threads: ["threads.net", "threads.com"],
  snapchat: ["snapchat.com"],
  linkedin: ["linkedin.com"],
};
// Never fetch submitted URLs. Public links allow HTTPS and expected platform domains, without embedded credentials.
export function safeSocialUrl(value: string, platform: string) {
  if (!value) return true;
  try {
    const url = new URL(value);
    return (
      url.protocol === "https:" &&
      !url.username &&
      !url.password &&
      (!url.port || url.port === "443") &&
      !/[\u0000-\u0020\u007f]/.test(value) &&
      (!hosts[platform] ||
        hosts[platform].some(
          (host) => url.hostname === host || url.hostname.endsWith("." + host),
        ))
    );
  } catch {
    return false;
  }
}
const socialShape = Object.fromEntries(
  socialPlatforms.map((key) => [
    key,
    z
      .string()
      .trim()
      .max(500)
      .refine(
        (value) => safeSocialUrl(value, key),
        `Use a valid HTTPS ${key} link.`,
      )
      .optional(),
  ]),
);
export const pullerProfileSchema = z
  .object({
    expectedRevision: z.number().int().min(1),
    displayName: z.string().trim().min(1).max(100),
    nickname: z.string().trim().max(60),
    state: z.string().trim().max(80),
    country: z.string().regex(/^[A-Z]{2}$/, "Use a two-letter country code."),
    bio: z.string().trim().max(1500),
    socials: z.object(socialShape).strict(),
    // Accept older clients' flag without using it to change the public profile policy.
    listed: z.boolean().optional(),
    acceptsChallenges: z.boolean(),
  })
  .strict();
export const photoSchema = z
  .object({
    expectedRevision: z.number().int().min(1),
    data: z
      .string()
      .max(28000)
      .regex(/^[A-Za-z0-9+/]*={0,2}$/)
      .nullable(),
  })
  .strict();
export const challengeSchema = z.discriminatedUnion("action", [
  z
    .object({
      action: z.literal("request"),
      recipientId: uuidSchema,
      expectedRevision: z.literal(0),
      arm: z.enum(["Left", "Right"]),
      message: z.string().trim().min(5).max(500),
    })
    .strict(),
  z
    .object({
      action: z.enum(["accept", "decline", "cancel"]),
      id: uuidSchema,
      expectedRevision: z.number().int().min(1),
    })
    .strict(),
]);
export const affiliationSchema = z.discriminatedUnion("action", [
  z
    .object({
      action: z.literal("request"),
      organizationId: uuidSchema,
      expectedRevision: z.literal(0),
    })
    .strict(),
  z
    .object({
      action: z.enum(["approve", "decline", "withdraw", "revoke"]),
      id: uuidSchema,
      expectedRevision: z.number().int().min(1),
      reason: z.string().trim().min(8).max(500).optional(),
    })
    .strict(),
]);
