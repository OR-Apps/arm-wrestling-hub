import { z } from "zod";
import { uuidSchema } from "./foundation";
import { safeSocialUrl } from "./pullers";
import { socialPlatforms, type SocialPlatform } from "../domain/pullers";
import type { GeoPoint, DiscoveryFeature } from "../domain/discovery";

// Coordinates use named axes across API/provider boundaries; PostGIS alone converts them to longitude/latitude order.
export const geoPointSchema = z
  .object({
    latitude: z.number().min(-90).max(90),
    longitude: z.number().min(-180).max(180),
  })
  .strict();
export const geoBoundsSchema = z
  .object({
    west: z.number().min(-180).max(180),
    south: z.number().min(-90).max(90),
    east: z.number().min(-180).max(180),
    north: z.number().min(-90).max(90),
  })
  .strict()
  .refine((bounds) => bounds.south <= bounds.north, "Review the map area.");

// The public search is bounded and read-only. Future entity kinds must be added deliberately with their own authorization adapters.
export const discoverySearchSchema = z
  .object({
    kind: z.literal("club"),
    text: z.string().trim().max(100).default(""),
    center: geoPointSchema.nullable(),
    bounds: geoBoundsSchema.nullable(),
    radiusKm: z.number().positive().max(20040).nullable(),
    offset: z.number().int().min(0).max(24000).default(0),
    beginnersOnly: z.boolean().default(false),
    withTableOnly: z.boolean().default(false),
  })
  .strict()
  .refine(
    (query) => query.radiusKm === null || query.center !== null,
    "Choose a location before filtering by distance.",
  );

const socialsSchema = z
  .partialRecord(z.enum(socialPlatforms), z.string().trim().max(500))
  .refine(
    (socials) =>
      Object.entries(socials).every(([key, value]) =>
        safeSocialUrl(value, key),
      ),
    "Use HTTPS social links for the selected platform.",
  );
const timeZoneSchema = z
  .string()
  .max(100)
  .refine((value) => {
    try {
      new Intl.DateTimeFormat("en", { timeZone: value });
      return true;
    } catch {
      return false;
    }
  }, "Choose a valid practice time zone.");

// Address and arrival instructions are private venue data; public publication is an explicit separate choice.
const clubFields = {
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(2000),
  city: z.string().trim().min(1).max(100),
  region: z.string().trim().max(100),
  country: z.string().regex(/^[A-Z]{2}$/, "Use a two-letter country code."),
  publicLocation: geoPointSchema,
  locationMode: z.enum(["exact", "approximate"]),
  confirmPublicVenue: z.boolean(),
  venue: z
    .object({
      address: z.string().trim().max(500),
      location: geoPointSchema.nullable(),
      instructions: z.string().trim().max(1500),
    })
    .strict(),
  practiceSchedule: z.string().trim().max(1000),
  timeZone: timeZoneSchema,
  socials: socialsSchema,
  welcomesBeginners: z.boolean(),
  hasTable: z.boolean(),
};
export const clubWriteSchema = z
  .object({
    ...clubFields,
    expectedRevision: z.number().int().min(0),
  })
  .strict()
  .superRefine((club, context) => {
    if (club.locationMode === "exact") {
      if (!club.confirmPublicVenue)
        context.addIssue({
          code: "custom",
          path: ["confirmPublicVenue"],
          message: "Confirm that this exact practice location is public.",
        });
      if (
        !club.venue.location ||
        club.publicLocation.latitude !== club.venue.location.latitude ||
        club.publicLocation.longitude !== club.venue.location.longitude
      )
        context.addIssue({
          code: "custom",
          path: ["publicLocation"],
          message: "Review the exact practice pin before publishing it.",
        });
    }
  });

// A joining user cannot select their target account, approval state or role. Management identifies a club-scoped membership ID.
export const clubMembershipSchema = z.discriminatedUnion("action", [
  z
    .object({
      action: z.literal("request"),
      expectedRevision: z.number().int().min(1),
      message: z.string().trim().max(500),
      confirmPublicMembership: z.literal(true),
    })
    .strict(),
  z
    .object({
      action: z.enum(["withdraw", "leave"]),
      expectedRevision: z.number().int().min(1),
    })
    .strict(),
  z
    .object({
      action: z.enum([
        "approve",
        "reject",
        "remove",
        "make-manager",
        "make-member",
        "transfer-owner",
      ]),
      membershipId: uuidSchema,
      expectedRevision: z.number().int().min(1),
    })
    .strict(),
]);
export const clubStatusSchema = z
  .object({
    action: z.enum(["publish", "unpublish", "archive", "restore"]),
    expectedRevision: z.number().int().min(1),
    confirmation: z.string().trim().max(120),
  })
  .strict();

export type ClubPublic = {
  distanceMeters?: number | null;
  id: string;
  name: string;
  description: string;
  city: string;
  region: string;
  country: string;
  location: GeoPoint;
  locationMode: "exact" | "approximate";
  address: string | null;
  practiceSchedule: string;
  timeZone: string;
  socials: Partial<Record<SocialPlatform, string>>;
  welcomesBeginners: boolean;
  hasTable: boolean;
  memberCount: number;
  hasPhoto: boolean;
};
export type ClubMembership = {
  id: string;
  role: "owner" | "manager" | "member";
  status: "active" | "pending" | "rejected" | "withdrawn" | "removed";
};
export type ClubDetail = {
  club: ClubPublic & {
    revision: number;
    status: "published" | "draft" | "archived";
  };
  membership: ClubMembership | null;
  permissions: { manage: boolean; owner: boolean; administer: boolean };
  privateVenue: {
    address: string;
    location: GeoPoint | null;
    instructions: string;
  } | null;
  members: {
    id: string;
    profileId: string;
    displayName: string;
    role: "owner" | "manager" | "member";
  }[];
  requests: {
    id: string;
    profileId: string;
    displayName: string;
    message: string;
  }[];
};
export type DiscoveryResults = {
  clubs: ClubPublic[];
  features: DiscoveryFeature[];
  total: number;
  mapTruncated: boolean;
};

export type MyClubSummary = {
  id: string;
  name: string;
  city: string;
  region: string;
  country: string;
  status: "published" | "draft" | "archived";
  revision: number;
  role: "owner" | "manager" | "member" | "administrator";
  membershipStatus?:
    "active" | "pending" | "rejected" | "withdrawn" | "removed";
  ownerLabel?: string;
};
