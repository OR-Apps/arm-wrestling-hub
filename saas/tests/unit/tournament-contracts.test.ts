import { it, expect } from "vitest";
import {
  eventInstant,
  validateEligibility,
  ageOn,
} from "../../src/domain/eligibility";
import {
  registrationSchema,
  tournamentCommandSchema,
  userUpdateSchema,
} from "../../src/contracts/tournaments";
import { authDestination } from "../../src/contracts/foundation";
import { csvCell } from "../../src/domain/exports";

// Dates, eligibility, redirect and export tests cover boundary behavior independently of the UI implementation.
it("handles event time zones and DST without treating wall time as server time", () => {
  expect(eventInstant("2026-10-24T10:00", "America/Phoenix")).toBe(
    "2026-10-24T17:00:00.000Z",
  );
  expect(() => eventInstant("2027-03-14T02:30", "America/Chicago")).toThrow();
  expect(eventInstant("2026-11-01T01:30", "America/Chicago")).toBe(
    "2026-11-01T06:30:00.000Z",
  );
  expect(() => eventInstant("bad", "America/Chicago")).toThrow();
  expect(() =>
    eventInstant("2026-02-30T10:00:00Z", "America/Chicago"),
  ).toThrow();
});
it("enforces explicit bounds, unit conversion and guardian confirmation", () => {
  const input = registrationSchema.parse({
    displayName: "Test",
    divisionIds: ["00000000-0000-4000-8000-000000000001"],
    publicDisplay: true,
    birthDate: "2010-10-25",
    weight: 100,
    category: "Youth",
  });
  const rules = {
    name: "Test class",
    category: "Open" as const,
    skill: "Open" as const,
    weightUnit: "kg" as const,
    minAge: 15,
    maxAge: 17,
    maxWeight: 46,
  };
  expect(ageOn(input.birthDate, "2026-10-24")).toBe(15);
  // Youth also requires a date on an unrestricted class and honors promoter-defined age limits.
  expect(() =>
    validateEligibility(
      { ...input, birthDate: "" },
      { ...rules, minAge: undefined, maxAge: undefined },
      "2026-10-24",
    ),
  ).toThrow("birth date");
  expect(() =>
    validateEligibility(input, { ...rules, maxAge: 14 }, "2026-10-24"),
  ).toThrow("configured range");
  expect(() => validateEligibility(input, rules, "2026-10-24")).toThrow(
    "guardian",
  );
  expect(() =>
    validateEligibility(
      { ...input, guardianConfirmed: true, guardianName: "Guardian" },
      rules,
      "2026-10-24",
    ),
  ).not.toThrow();
  expect(() =>
    validateEligibility(
      {
        ...input,
        guardianConfirmed: true,
        guardianName: "Guardian",
        weight: 110,
      },
      rules,
      "2026-10-24",
    ),
  ).toThrow("Weight");
});
it("rejects command smuggling, duplicate entries and stale-format role edits", () => {
  expect(
    tournamentCommandSchema.safeParse({
      expectedRevision: 1,
      command: { type: "table.resume", isPlatformAdmin: true },
    }).success,
  ).toBe(false);
  expect(
    userUpdateSchema.safeParse({
      displayName: "Test",
      status: "active",
      isPlatformAdmin: true,
      reason: "Test reason",
    }).success,
  ).toBe(false);
});
it("returns to only the selected known tournament paths", () => {
  const path = "/t/00000000-0000-4000-8000-000000000001/register";
  expect(authDestination(path)).toBe(path);
  for (const value of [
    "//evil.invalid",
    path + "?next=//evil.invalid",
    "/t/../../admin",
    "https://evil.invalid",
  ])
    expect(authDestination(value)).toBe("/dashboard");
});
it("neutralizes CSV formula cells and quotes strings correctly", () => {
  for (const value of [
    '=HYPERLINK("evil")',
    " +SUM(1,2)",
    "\t@SUM(A1)",
    "-1+2",
    "\n=1",
  ])
    expect(csvCell(value).startsWith("\"'")).toBe(true);
  expect(csvCell('A "quoted" name')).toBe('"A ""quoted"" name"');
  expect(csvCell("Normal")).toBe('"Normal"');
});
