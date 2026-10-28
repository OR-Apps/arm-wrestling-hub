import { describe, it, expect } from "vitest";
import {
  safeSocialUrl,
  pullerProfileSchema,
  challengeSchema,
  affiliationSchema,
  photoSchema,
} from "../../src/contracts/pullers";
import { signUpSchema, authDestination } from "../../src/contracts/foundation";
import { readFileSync } from "node:fs";
import { pullerOpenApi } from "../../scripts/puller-openapi";

// Closed contracts reject account claims and authority fields before any database work.
describe("puller identity and challenge contracts", () => {
  it("keeps the committed API slice synchronized with its runtime schemas", () =>
    expect(
      JSON.parse(readFileSync("api/pullers.openapi.json", "utf8")),
    ).toEqual(pullerOpenApi()));
  it.each([
    "javascript:alert(1)",
    "http://instagram.com/me",
    "https://instagram.com.evil.test/me",
    "https://user:pass@instagram.com/me",
    "https://instagram.com:444/me",
  ])("rejects unsafe platform link %s", (value) =>
    expect(safeSocialUrl(value, "instagram")).toBe(false),
  );
  it.each([
    "https://instagram.com/puller",
    "https://www.instagram.com/puller",
    "",
  ])("accepts an optional valid platform link %s", (value) =>
    expect(safeSocialUrl(value, "instagram")).toBe(true),
  );
  it("allows ordinary websites without fetching them", () =>
    expect(safeSocialUrl("https://example.test/puller", "website")).toBe(true));
  const profile = {
    expectedRevision: 1,
    displayName: "Example Puller",
    nickname: "The Sample",
    state: "MO",
    country: "US",
    bio: "",
    socials: { instagram: "https://instagram.com/example" },
    listed: true,
    acceptsChallenges: true,
  };
  it("accepts public profile preferences", () =>
    expect(pullerProfileSchema.safeParse(profile).success).toBe(true));
  it("accepts profile saves from new and older clients", () => {
    const { listed: _obsolete, ...current } = profile;
    expect(_obsolete).toBe(true);
    expect(pullerProfileSchema.safeParse(current).success).toBe(true);
    expect(
      pullerProfileSchema.safeParse({ ...current, listed: false }).success,
    ).toBe(true);
  });
  it.each(["userId", "isPlatformAdmin", "organizationId", "id"])(
    "rejects profile authority field %s",
    (key) =>
      expect(
        pullerProfileSchema.safeParse({ ...profile, [key]: "forged" }).success,
      ).toBe(false),
  );
  it("rejects unknown social keys and malformed countries", () => {
    expect(
      pullerProfileSchema.safeParse({
        ...profile,
        socials: { email: "secret@example.test" },
      }).success,
    ).toBe(false);
    expect(
      pullerProfileSchema.safeParse({ ...profile, country: "USA" }).success,
    ).toBe(false);
  });
  it("limits requests to challenges, not scheduling or scoring", () => {
    const input = {
      action: "request",
      recipientId: "00000000-0000-4000-8000-000000000099",
      expectedRevision: 0,
      arm: "Left",
      message: "Meet me at the table.",
    };
    expect(challengeSchema.safeParse(input).success).toBe(true);
    expect(
      challengeSchema.safeParse({ ...input, winnerId: input.recipientId })
        .success,
    ).toBe(false);
    expect(challengeSchema.safeParse({ ...input, bestOf: 5 }).success).toBe(
      false,
    );
  });
  it("cannot use affiliations to request a staff role", () =>
    expect(
      affiliationSchema.safeParse({
        action: "request",
        organizationId: "00000000-0000-4000-8000-000000000099",
        expectedRevision: 0,
        role: "owner",
      }).success,
    ).toBe(false));
  it("rejects oversized and non-base64 photographs", () => {
    expect(
      photoSchema.safeParse({ expectedRevision: 1, data: "<svg/>" }).success,
    ).toBe(false);
    expect(
      photoSchema.safeParse({ expectedRevision: 1, data: "A".repeat(28001) })
        .success,
    ).toBe(false);
  });
  it("keeps signup profile preferences optional and nonprivileged", () => {
    const signup = {
      email: "sample@example.test",
      password: "Long-example-password-123!",
      displayName: "Example",
      cellNumber: "+14175550123",
    };
    expect(signUpSchema.safeParse(signup).success).toBe(true);
    expect(
      signUpSchema.safeParse({
        ...signup,
        nickname: "Sample",
        state: "MO",
        country: "US",
        visibility: "public",
      }).success,
    ).toBe(true);
    expect(signUpSchema.safeParse({ ...signup, role: "admin" }).success).toBe(
      false,
    );
  });
  it("retains only local profile/challenge sign-in destinations", () => {
    expect(authDestination("/challenges")).toBe("/challenges");
    expect(
      authDestination("/pullers/00000000-0000-4000-8000-000000000099"),
    ).toContain("/pullers/");
    expect(authDestination("//evil.test/pullers")).toBe("/dashboard");
  });
});
