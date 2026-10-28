import { describe, it, expect } from "vitest";
import {
  tournamentAvailability,
  tournamentTransitions,
} from "../../src/domain/tournament-lifecycle";
import { tournamentTrashSchema } from "../../src/contracts/tournaments";

// Exercise distinct publication/entry states and deletion boundaries rather than the visual implementation.
describe("tournament publication and recoverable cleanup", () => {
  const event = {
    status: "draft",
    visibility: "public",
    published_at: null as string | null,
    registration_closes_at: null as string | null,
  };
  it("keeps an unpublished draft visibly closed", () => {
    expect(tournamentAvailability(event, 100).open).toBe(false);
    expect(tournamentAvailability(event, 100).publication).toContain(
      "not published",
    );
  });
  it("distinguishes a live public page from open registration", () => {
    const live = { ...event, status: "published", published_at: "2026-10-28" };
    expect(tournamentAvailability(live, 100).publication).toContain("Live");
    expect(tournamentAvailability(live, 100).open).toBe(false);
    expect(
      tournamentAvailability({ ...live, status: "registration_open" }, 100)
        .open,
    ).toBe(true);
  });
  it("keeps private entry and unlisted discovery distinct", () => {
    const live = {
      ...event,
      status: "registration_open",
      published_at: "2026-10-28",
    };
    expect(
      tournamentAvailability({ ...live, visibility: "private" }, 100).open,
    ).toBe(false);
    expect(
      tournamentAvailability({ ...live, visibility: "private" }, 100)
        .registration,
    ).toBe("Staff entry only");
    expect(
      tournamentAvailability({ ...live, visibility: "unlisted" }, 100)
        .publication,
    ).toBe("Live · link only");
  });
  it("closes exactly at the registration deadline", () => {
    const live = {
      ...event,
      status: "registration_open",
      published_at: "2026-10-28",
      registration_closes_at: new Date(1000).toISOString(),
    };
    expect(tournamentAvailability(live, 999).open).toBe(true);
    expect(tournamentAvailability(live, 1000).open).toBe(false);
  });
  it("preserves the server lifecycle rather than allowing arbitrary status jumps", () => {
    expect(tournamentTransitions.running).not.toContain("draft");
    expect(tournamentTransitions.archived).toEqual([]);
  });
  it("requires bounded reasons, exact-name input and a revision without caller authority", () => {
    const command = {
      expectedRevision: 1,
      confirmation: "Test tournament",
      reason: "Remove a test event",
    };
    expect(tournamentTrashSchema.safeParse(command).success).toBe(true);
    expect(
      tournamentTrashSchema.safeParse({ ...command, reason: "" }).success,
    ).toBe(false);
    expect(
      tournamentTrashSchema.safeParse({ ...command, userId: "forged" }).success,
    ).toBe(false);
  });
});
