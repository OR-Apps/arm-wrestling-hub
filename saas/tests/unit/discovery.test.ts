import { describe, expect, it } from "vitest";
import {
  publicClubPoint,
  distanceLabel,
  withinBounds,
  regionBounds,
} from "../../src/domain/discovery";
import {
  clubWriteSchema,
  clubMembershipSchema,
  discoverySearchSchema,
} from "../../src/contracts/clubs";
import { clubInput } from "../fixtures/clubs";
import { authDestination } from "../../src/contracts/foundation";

// Synthetic independent public/private points exercise privacy and world-coordinate behavior without real locations or provider calls.

describe("club discovery privacy and geometry", () => {
  it("converts map regions across the dateline and clamps worldwide camera bounds", () => {
    expect(regionBounds({ latitude: 0, longitude: 179 }, 20, 10)).toEqual({
      west: 174,
      east: -176,
      south: -10,
      north: 10,
    });
    expect(regionBounds({ latitude: 85, longitude: -10 }, 30, 360)).toEqual({
      west: -180,
      east: 180,
      south: 70,
      north: 90,
    });
  });
  it("preserves known club return paths and rejects external or injected destinations", () => {
    const id = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
    for (const path of [
      "/discover",
      "/clubs",
      "/clubs/new",
      `/clubs/${id}`,
      `/clubs/${id}/edit`,
    ])
      expect(authDestination(path)).toBe(path);
    for (const path of [
      "//evil.example/clubs",
      "/clubs/new?next=https://evil.example",
      "/clubs/not-a-uuid/edit",
      "/clubs/../users",
      "https://evil.example/clubs",
    ])
      expect(authDestination(path)).toBe("/dashboard");
  });
  it("keeps the chosen approximate area independent from the private venue", () => {
    const input = clubInput(),
      point = publicClubPoint(input.publicLocation, true);
    expect(point).toEqual({ latitude: 38.1, longitude: -92.1 });
    expect(point).not.toEqual(input.venue.location);
    expect(input.publicLocation.latitude).toBe(38.123456);
  });
  it("preserves a deliberately public exact point", () => {
    const point = { latitude: -33.8688, longitude: 151.2093 };
    expect(publicClubPoint(point, false)).toEqual(point);
  });
  it("converts units using the international mile and keeps unknown distance empty", () => {
    expect(distanceLabel(1609.344, "mi")).toBe("1.0 mi");
    expect(distanceLabel(1609.344, "km")).toBe("1.6 km");
    expect(distanceLabel(null, "mi")).toBe("");
  });
  it("recognizes both sides of an antimeridian viewport", () => {
    const bounds = { west: 170, east: -170, south: -30, north: 30 };
    expect(withinBounds({ latitude: -10, longitude: 175 }, bounds)).toBe(true);
    expect(withinBounds({ latitude: 10, longitude: -175 }, bounds)).toBe(true);
    expect(withinBounds({ latitude: 10, longitude: 0 }, bounds)).toBe(false);
    expect(withinBounds({ latitude: 50, longitude: 175 }, bounds)).toBe(false);
  });
  it("accepts a minimal club with no social accounts or phone dependency", () => {
    expect(clubWriteSchema.safeParse(clubInput()).success).toBe(true);
  });
  it("requires explicit consent and matching venue coordinates for an exact public pin", () => {
    const input = { ...clubInput(), locationMode: "exact" };
    expect(clubWriteSchema.safeParse(input).success).toBe(false);
    expect(
      clubWriteSchema.safeParse({
        ...input,
        confirmPublicVenue: true,
        publicLocation: input.venue.location,
      }).success,
    ).toBe(true);
  });
  it("rejects forged account/role fields and unsafe social URLs", () => {
    expect(
      clubWriteSchema.safeParse({ ...clubInput(), ownerId: "forged" }).success,
    ).toBe(false);
    expect(
      clubWriteSchema.safeParse({
        ...clubInput(),
        socials: { instagram: "https://instagram.example.invalid/club" },
      }).success,
    ).toBe(false);
    expect(
      clubMembershipSchema.safeParse({
        action: "request",
        expectedRevision: 1,
        message: "",
        confirmPublicMembership: true,
        role: "owner",
      }).success,
    ).toBe(false);
  });
  it("rejects impossible coordinates, invalid time zones and unsupported discovery types", () => {
    expect(
      clubWriteSchema.safeParse({ ...clubInput(), timeZone: "Not/AZone" })
        .success,
    ).toBe(false);
    const query = {
      kind: "club",
      text: "",
      center: null,
      bounds: null,
      radiusKm: null,
    };
    expect(discoverySearchSchema.safeParse(query).success).toBe(true);
    expect(
      discoverySearchSchema.safeParse({ ...query, kind: "puller" }).success,
    ).toBe(false);
    expect(
      discoverySearchSchema.safeParse({ ...query, radiusKm: 50 }).success,
    ).toBe(false);
    expect(
      discoverySearchSchema.safeParse({
        ...query,
        center: { latitude: 91, longitude: 0 },
      }).success,
    ).toBe(false);
  });
});
