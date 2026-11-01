import { z } from "zod";

// Strict schemas reject caller-supplied roles, organization ownership and unknown fields.
export const emailSchema = z
  .email()
  .max(254)
  .transform((value) => value.trim().toLowerCase());
export const phoneSchema = z
  .string()
  .regex(
    /^\+[1-9]\d{7,14}$/,
    "Use international format, for example +14175550123.",
  );
export const passwordSchema = z
  .string()
  .min(12, "Use at least 12 characters.")
  .max(128);
export const signInSchema = z
  .object({ email: emailSchema, password: z.string().min(1).max(128) })
  .strict();
// Calendar validation is authoritative on the server; browser constraints are a convenience, not an access boundary.
export const profileBirthDateSchema = z.union([
  z.iso
    .date()
    .refine(
      (value) =>
        value >= "0001-01-01" && value <= new Date().toISOString().slice(0, 10),
      "Enter a birth date that is not in the future.",
    ),
  z.literal(""),
]);
export const signUpSchema = z
  .object({
    email: emailSchema,
    password: passwordSchema,
    displayName: z.string().trim().min(1).max(100),
    cellNumber: z.union([phoneSchema, z.literal("")]).optional(),
    birthDate: profileBirthDateSchema.optional(),
    nickname: z.string().trim().max(60).optional(),
    state: z.string().trim().max(80).optional(),
    country: z
      .string()
      .regex(/^[A-Z]{2}$/)
      .optional(),
    // Accepted for older clients only; signup no longer uses this field to set profile visibility.
    visibility: z.enum(["private", "public"]).optional(),
  })
  .strict();
export const applicationSchema = z
  .object({
    organizationName: z.string().trim().min(2).max(150),
    description: z.string().trim().min(10).max(2000),
  })
  .strict();
export const reviewSchema = z
  .object({ approve: z.boolean(), reason: z.string().trim().min(8).max(500) })
  .strict();
export const profileSchema = z
  .object({
    displayName: z.string().trim().min(1).max(100),
    cellNumber: z.union([phoneSchema, z.literal("")]).optional(),
    birthDate: profileBirthDateSchema.optional(),
  })
  .strict();
export const organizationSchema = z
  .object({
    name: z.string().trim().min(2).max(150),
    status: z.enum(["active", "suspended"]),
    reason: z.string().trim().min(8).max(500),
  })
  .strict();
export const uuidSchema = z.uuid();
// Auth redirects allow only known local destinations, never arbitrary absolute or protocol-relative URLs.
export function authDestination(value: string | null) {
  if (
    value === "/reset-password" ||
    value === "/tournaments" ||
    value === "/organizations" ||
    value === "/profile" ||
    value === "/challenges" ||
    value === "/discover" ||
    value === "/clubs" ||
    value === "/clubs/new" ||
    (value &&
      /^\/clubs\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}(?:\/edit)?$/i.test(
        value,
      )) ||
    (value && /^\/pullers\/[0-9a-f-]{36}$/.test(value)) ||
    (value && /^\/promoters\/[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value))
  )
    return value;
  return value &&
    /^\/t\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}(?:\/register)?$/i.test(
      value,
    )
    ? value
    : "/dashboard";
}
