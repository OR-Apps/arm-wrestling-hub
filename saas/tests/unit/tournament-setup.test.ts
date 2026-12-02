import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { eventSetupOpenApi } from "../../scripts/event-setup-openapi";
import {
  presetClasses,
  classRange,
  classWeight,
  competitionDivision,
  weightPresets,
} from "../../src/domain/tournament-classes";
import {
  registrationSchema,
  createTournamentSchema,
  tournamentCommandSchema,
} from "../../src/contracts/tournaments";
import {
  validateEligibility,
  validateEventDates,
} from "../../src/domain/eligibility";
import { createDraw, generateGraph } from "../../src/domain/bracket";
import { reshuffledDraw } from "../../src/domain/reshuffle";

// Verify real boundary behavior and compatibility rather than snapshots of the preset implementation.
describe("tournament setup and divisions", () => {
  it("keeps the generated implemented API slice aligned with its closed runtime contracts", () =>
    expect(
      JSON.parse(readFileSync("api/event-setup.openapi.json", "utf8")),
    ).toEqual(eventSetupOpenApi()));
  it("uses the supplied ceilings with contiguous exact-weight eligibility and whole-pound labels", () => {
    const classes = presetClasses({
      divisionName: "Pro/Open",
      presetId: "detailed",
      arms: ["Right", "Left"],
    });
    expect(classes).toHaveLength(8);
    expect(classes.map((c) => c.maxWeight)).toEqual([
      154,
      165,
      176,
      187,
      198,
      220,
      242,
      undefined,
    ]);
    expect(classes[2].name).toBe("Pro/Open — 176 lb");
    expect(classRange(classes[2])).toBe("166–176 lb");
    for (const weight of [
      1, 154, 154.1, 165, 165.5, 176, 176.1, 187, 220, 220.5, 242, 242.1, 300,
    ]) {
      const registration = registrationSchema.parse({
        displayName: "Boundary",
        divisionIds: ["00000000-0000-4000-8000-000000000001"],
        publicDisplay: true,
        weight,
      });
      const eligible = classes.filter((c) => {
        try {
          validateEligibility(registration, c, "2026-10-28");
          return true;
        } catch {
          return false;
        }
      });
      expect(eligible).toHaveLength(1);
    }
    expect(classRange(classes[7])).toBe("243+ lb");
  });
  it("retains both supplied six-class sets and restricted division choices", () => {
    expect(
      presetClasses({
        divisionName: "Amateur",
        presetId: "standard-154",
        arms: ["Left"],
      }).map((c) => c.maxWeight),
    ).toEqual([154, 176, 198, 220, 242, undefined]);
    expect(
      presetClasses({
        divisionName: "Amateur",
        presetId: "standard-155",
        arms: ["Right"],
      }).map((c) => c.maxWeight),
    ).toEqual([155, 172, 190, 210, 230, undefined]);
    expect(() =>
      presetClasses({
        divisionName: "Masters",
        presetId: "detailed",
        arms: ["Right"],
      }),
    ).toThrow();
    expect(weightPresets.find((p) => p.id === "semi-pro")?.ceilings).toEqual([
      165, 176, 198, 242,
    ]);
  });
  it.each(["Pro/Open", "Amateur"])(
    "offers the men's six-class set for %s",
    (divisionName) => {
      const classes = presetClasses({
        divisionName,
        presetId: "mens-155-176",
        arms: ["Right", "Left"],
      });
      expect(classes.map(classRange)).toEqual([
        "0–155 lb",
        "156–176 lb",
        "177–190 lb",
        "191–210 lb",
        "211–231 lb",
        "232+ lb",
      ]);
      expect(
        classes.every(
          (c) =>
            c.category === "Men" &&
            c.skill === (divisionName === "Amateur" ? "Amateur" : "Pro"),
        ),
      ).toBe(true);
    },
  );
  it("applies the Masters 45+ cutoff on the tournament date", () => {
    const classes = presetClasses({
      divisionName: "Masters",
      presetId: "masters-45-two",
      arms: ["Left"],
    });
    expect(classes.map(classRange)).toEqual(["0–198 lb", "199+ lb"]);
    const entry = registrationSchema.parse({
      displayName: "Boundary",
      divisionIds: ["00000000-0000-4000-8000-000000000001"],
      publicDisplay: true,
      weight: 198,
      birthDate: "1981-12-02",
    });
    expect(() =>
      validateEligibility(entry, classes[0], "2026-12-02"),
    ).not.toThrow();
    expect(() => validateEligibility(entry, classes[0], "2026-12-01")).toThrow(
      /Age/,
    );
    expect(() =>
      validateEligibility(
        { ...entry, weight: 198.5 },
        classes[1],
        "2026-12-02",
      ),
    ).not.toThrow();
    expect(() =>
      validateEligibility({ ...entry, weight: 199 }, classes[1], "2026-12-01"),
    ).toThrow(/Age/);
  });
  it("makes Masters40+ explicit, keeps Youth ages configurable and enforces Woman eligibility", () => {
    const master = presetClasses({
        divisionName: "Masters",
        presetId: "masters-two",
        arms: ["Right"],
      })[0],
      youth = presetClasses({
        divisionName: "Youth",
        presetId: "youth-open",
        arms: ["Left"],
      })[0],
      woman = presetClasses({
        divisionName: "Woman",
        presetId: "woman-two",
        arms: ["Left"],
      })[0];
    expect(master.minAge).toBe(40);
    expect(youth.minAge).toBeUndefined();
    expect(youth.maxAge).toBeUndefined();
    const registration = registrationSchema.parse({
      displayName: "Adult",
      divisionIds: ["00000000-0000-4000-8000-000000000001"],
      publicDisplay: true,
      birthDate: "2000-01-01",
      weight: 140,
      category: "Men",
    });
    expect(() =>
      validateEligibility(registration, master, "2026-10-28"),
    ).toThrow(/Age/);
    expect(() =>
      validateEligibility(registration, woman, "2026-10-28"),
    ).toThrow(/Women/);
  });
  it("maps historical group labels without changing legacy eligibility and labels custom decimal units accurately", () => {
    expect(competitionDivision({ category: "Men", skill: "Pro" })).toBe(
      "Pro/Open",
    );
    expect(competitionDivision({ category: "Women" })).toBe("Woman");
    expect(competitionDivision({ category: "Kids" })).toBe("Youth");
    expect(
      competitionDivision({ division_name: "Adaptive", category: "Open" }),
    ).toBe("Adaptive");
    expect(
      classWeight({
        name: "Custom",
        min_weight: 72.5,
        max_weight: null,
        weight_unit: "kg",
      }),
    ).toBe(">72.5 kg");
  });
  it("validates prior-day schedules and rejects nonexistent DST times and backwards blocks", () => {
    const settings = createTournamentSchema.parse({
      name: "Schedule",
      organizationId: "00000000-0000-4000-8000-000000000001",
      startsAt: "2026-10-28T12:00",
      timeZone: "America/Chicago",
      schedule: [
        {
          title: "Tournament",
          startsAt: "2026-10-28T12:00",
          endsAt: "2026-10-28T18:00",
        },
        {
          title: "Early weigh-in",
          startsAt: "2026-10-27T18:00",
          endsAt: "2026-10-27T20:00",
        },
      ],
    });
    const dates = validateEventDates(settings);
    expect(dates.agenda?.[0].title).toBe("Early weigh-in");
    expect(dates.agenda?.[0].starts_at).toBe("2026-10-27T23:00:00.000Z");
    expect(() =>
      validateEventDates({
        ...settings,
        schedule: [
          {
            title: "Invalid",
            startsAt: "2026-03-08T02:30",
            endsAt: "2026-03-08T04:00",
          },
        ],
      }),
    ).toThrow(/does not exist/);
    expect(() =>
      validateEventDates({
        ...settings,
        schedule: [
          {
            title: "Invalid",
            startsAt: "2026-10-28T10:00",
            endsAt: "2026-10-28T09:00",
          },
        ],
      }),
    ).toThrow(/end/);
  });
  it("keeps omitted setup metadata optional and rejects authority fields in new commands", () => {
    const settings = createTournamentSchema.parse({
      name: "Old client",
      organizationId: "00000000-0000-4000-8000-000000000001",
      startsAt: "2026-10-28T12:00",
      timeZone: "America/Chicago",
    });
    expect(settings.rulesText).toBeUndefined();
    expect(settings.schedule).toBeUndefined();
    expect(settings.classPresets).toBeUndefined();
    expect(
      tournamentCommandSchema.safeParse({
        expectedRevision: 1,
        command: {
          type: "bracket.reshuffle",
          bracketId: "00000000-0000-4000-8000-000000000001",
          reason: "Review new draw",
          isAdmin: true,
        },
      }).success,
    ).toBe(false);
  });
  it.each([2, 3, 5, 8])(
    "changes an unplayed %i-person draw while retaining every entrant and valid padded byes",
    (size) => {
      const people = Array.from({ length: size }, (_, i) => "p" + i),
        previous = createDraw(people, "same"),
        next = reshuffledDraw(people, previous, "same");
      expect(next).not.toEqual(previous);
      expect(next.filter(Boolean).sort()).toEqual(people.sort());
      expect(next.filter((p) => p === null)).toHaveLength(
        previous.filter((p) => p === null).length,
      );
      expect(generateGraph(next).decisions).toHaveLength(0);
    },
  );
});
