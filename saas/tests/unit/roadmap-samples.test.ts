import { it, expect } from "vitest";
import { roadmapProgress, roadmapPhaseStatus } from "../../src/domain/roadmap";
import { normalizeSampleData } from "../../src/domain/sample-data";
import { roadmapItemSchema } from "../../src/contracts/roadmap";

// Boundaries check honest progress and reference identity handling without needing the owner's ignored files.
it("counts active-plan completion without treating backlog/future as unfinished active commitments", () => {
  expect(
    roadmapProgress([
      { status: "complete" },
      { status: "planned" },
      { status: "backlog" },
      { status: "future" },
    ]),
  ).toEqual({ complete: 1, total: 2, percent: 50 });
  expect(roadmapProgress([])).toEqual({ complete: 0, total: 0, percent: 0 });
});
const event = {
  id: 1,
  slug: "sample-event",
  name: "Sample event",
  date: "2026-10-24T00:00:00",
  pullerCount: 2,
  matchCount: 3,
};
it("deduplicates identical events and preserves distinct people with equal names", () => {
  const data = normalizeSampleData(
    [event, event],
    [
      { athleteId: "source-1", name: "Same name", appearances: 1 },
      { athleteId: "source-2", name: "Same name", appearances: 2 },
    ],
  );
  expect(data.events).toHaveLength(1);
  expect(data.duplicates).toBe(1);
  expect(data.pullers).toHaveLength(2);
});
it("rejects conflicting source IDs, impossible dates and authority injection", () => {
  expect(() =>
    normalizeSampleData([event, { ...event, matchCount: 9 }], []),
  ).toThrow("Conflicting");
  expect(() =>
    normalizeSampleData([{ ...event, date: "2026-02-30T00:00:00" }], []),
  ).toThrow();
  expect(
    roadmapItemSchema.safeParse({
      title: "Injected",
      updatedBy: "forged",
      status: "shipped",
    }).success,
  ).toBe(false);
});

it("labels the milestone from remaining work rather than inventing in-progress status", () => {
  expect(
    roadmapPhaseStatus([{ status: "complete" }, { status: "planned" }]),
  ).toBe("planned");
  expect(
    roadmapPhaseStatus([{ status: "complete" }, { status: "backlog" }]),
  ).toBe("backlog");
});
