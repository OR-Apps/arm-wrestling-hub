import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { registrationOpenApi } from "../../scripts/registration-openapi";
import {
  tournamentCommandSchema,
  selfRegistrationSchema,
} from "../../src/contracts/tournaments";
import { registrationAccountSearchSchema } from "../../src/contracts/registration-workflow";
import { registrationOpeningProblem } from "../../src/domain/registration-readiness";

const id = "00000000-0000-4000-8000-000000000011";
// Contracts keep account selection staff-only, preserve audit reasons and bound the global name projection.
describe("registration workflow boundaries", () => {
  it("keeps the implemented OpenAPI slice aligned with the runtime contracts", () =>
    expect(
      JSON.parse(readFileSync("api/registration.openapi.json", "utf8")),
    ).toEqual(registrationOpenApi()));
  it("requires a reason and rejects hidden status/authority fields when opening registration", () => {
    expect(
      tournamentCommandSchema.safeParse({
        expectedRevision: 1,
        command: { type: "registration.open", reason: "Classes reviewed" },
      }).success,
    ).toBe(true);
    for (const extra of [
      { reason: "" },
      { status: "running" },
      { isPlatformAdmin: true },
    ])
      expect(
        tournamentCommandSchema.safeParse({
          expectedRevision: 1,
          command: {
            type: "registration.open",
            reason: "Classes reviewed",
            ...extra,
          },
        }).success,
      ).toBe(false);
  });
  it("uses an explicit opaque account selection and never accepts it in self-registration", () => {
    const registration = {
      displayName: "Selected puller",
      divisionIds: [id],
      publicDisplay: true,
    };
    expect(
      tournamentCommandSchema.safeParse({
        expectedRevision: 1,
        command: {
          type: "registration.account",
          accountProfileId: id,
          registration,
        },
      }).success,
    ).toBe(true);
    expect(
      selfRegistrationSchema.safeParse({
        expectedRevision: 1,
        registration: { ...registration, accountProfileId: id },
      }).success,
    ).toBe(false);
    expect(
      tournamentCommandSchema.safeParse({
        expectedRevision: 1,
        command: {
          type: "registration.account",
          accountProfileId: id,
          userId: id,
          registration,
        },
      }).success,
    ).toBe(false);
  });
  it("bounds name search and rejects email/contact query fields", () => {
    expect(
      registrationAccountSearchSchema.parse({ query: "  Orrin  " }),
    ).toEqual({ query: "Orrin", offset: 0 });
    for (const query of [
      { query: "a" },
      { query: "A".repeat(81) },
      { query: "Orrin", offset: 5001 },
      { query: "Orrin", email: "a@example.invalid" },
    ])
      expect(registrationAccountSearchSchema.safeParse(query).success).toBe(
        false,
      );
  });
  it("blocks empty, expired and invalid-state openings without freezing the other event controls", () => {
    const now = Date.UTC(2026, 9, 27),
      event = { status: "draft", registration_closes_at: null };
    expect(registrationOpeningProblem(event, 2, now)).toBeNull();
    expect(registrationOpeningProblem(event, 0, now)).toContain("class");
    expect(
      registrationOpeningProblem(
        { ...event, registration_closes_at: new Date(now - 1).toISOString() },
        2,
        now,
      ),
    ).toContain("deadline");
    for (const status of ["running", "completed", "archived", "cancelled"])
      expect(
        registrationOpeningProblem({ ...event, status }, 2, now),
      ).not.toBeNull();
    for (const status of [
      "published",
      "registration_closed",
      "check_in",
      "postponed",
    ])
      expect(
        registrationOpeningProblem({ ...event, status }, 2, now),
      ).toBeNull();
  });
});
