import { z } from "zod";
import { uuidSchema } from "./foundation";

// Public social URLs are navigation links, never HTML/embed code, credentials, redirects or arbitrary URI schemes.
export function safePromoterUrl(
  value: string,
  platform?: "facebook" | "instagram" | "youtube",
) {
  if (!value) return true;
  try {
    const url = new URL(value);
    if (
      !["https:", "http:"].includes(url.protocol) ||
      url.username ||
      url.password ||
      url.port ||
      /[\r\n]/.test(value)
    )
      return false;
    if (platform && url.protocol !== "https:") return false;
    const domains =
      platform === "youtube"
        ? ["youtube.com", "youtu.be"]
        : platform
          ? [`${platform}.com`]
          : [];
    return (
      !platform ||
      domains.some(
        (domain) =>
          url.hostname === domain || url.hostname.endsWith(`.${domain}`),
      )
    );
  } catch {
    return false;
  }
}
const link = (platform?: "facebook" | "instagram" | "youtube") =>
  z
    .string()
    .trim()
    .max(1000)
    .refine(
      (value) => safePromoterUrl(value, platform),
      "Enter a valid public website or matching social-platform URL.",
    );
export const promoterProfileSchema = z
  .object({
    expectedRevision: z.number().int().min(0),
    slug: z
      .string()
      .trim()
      .min(2)
      .max(100)
      .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
    contactName: z.string().trim().max(150),
    location: z.string().trim().max(150),
    description: z.string().trim().max(2000),
    website: link(),
    facebook: link("facebook"),
    instagram: link("instagram"),
    youtube: link("youtube"),
    listed: z.boolean(),
    reason: z.string().trim().min(8).max(500).optional(),
  })
  .strict();
export const followPromoterSchema = z
  .object({ following: z.boolean() })
  .strict();
export const promoterUpdateSchema = z
  .object({
    kind: z.enum(["event", "announcement"]),
    title: z.string().trim().min(3).max(150),
    body: z.string().trim().min(10).max(4000),
    reason: z.string().trim().min(8).max(500).optional(),
  })
  .strict();
export const optoutSchema = z
  .object({ token: z.string().regex(/^[A-Za-z0-9_-]{43}$/) })
  .strict();
export const promoterIdSchema = uuidSchema;
export type PublicPromoter = {
  organization_id: string;
  name: string;
  slug: string;
  contact_name: string;
  location: string;
  description: string;
  website: string;
  facebook: string;
  instagram: string;
  youtube: string;
  logo_path: string;
  listed: boolean;
  is_sample: boolean;
  revision: number;
  following: boolean;
  follower_count: number;
  can_manage: boolean;
};
export type PromoterUpdate = {
  id: string;
  kind: "event" | "announcement";
  title: string;
  body: string;
  created_at: string;
};
export type PromoterTournament = {
  id: string;
  name: string;
  starts_at: string;
  time_zone: string;
  venue: string;
  status: string;
};
