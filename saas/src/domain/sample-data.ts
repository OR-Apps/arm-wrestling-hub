import { z } from "zod";
// Reference IDs never become Auth identities. Identical event duplicates collapse; conflicting identities require review.
const count = z.number().int().min(0).max(10000000);
const date = z
  .string()
  .regex(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d$/)
  .refine((value) => {
    const d = new Date(value.slice(0, 10) + "T00:00:00Z");
    return (
      Number.isFinite(d.getTime()) &&
      d.toISOString().slice(0, 10) === value.slice(0, 10)
    );
  }, "Invalid sample date.");
const event = z
  .object({
    id: z.number().int().positive(),
    slug: z
      .string()
      .min(1)
      .max(250)
      .regex(/^[a-zA-Z0-9-]+$/),
    name: z.string().trim().min(1).max(200),
    date,
    pullerCount: count,
    matchCount: count,
  })
  .strict();
const puller = z
  .object({
    athleteId: z.string().min(1).max(150),
    name: z.string().trim().min(1).max(150),
    appearances: count,
  })
  .strict();
export function normalizeSampleData(events: unknown, pullers: unknown) {
  const sourceEvents = z.array(event).max(5000).parse(events),
    sourcePullers = z.array(puller).max(20000).parse(pullers);
  const uniqueEvents = new Map<number, z.infer<typeof event>>(),
    uniquePullers = new Map<string, z.infer<typeof puller>>();
  let duplicates = 0;
  for (const row of sourceEvents) {
    const old = uniqueEvents.get(row.id);
    if (old) {
      if (JSON.stringify(old) !== JSON.stringify(row))
        throw new Error("Conflicting records share an event source ID.");
      duplicates++;
    } else uniqueEvents.set(row.id, row);
  }
  for (const row of sourcePullers) {
    if (uniquePullers.has(row.athleteId))
      throw new Error("Duplicate puller source IDs need review.");
    uniquePullers.set(row.athleteId, row);
  }
  return {
    events: [...uniqueEvents.values()],
    pullers: [...uniquePullers.values()],
    duplicates,
  };
}
export type SampleEvent = {
  id: string;
  name: string;
  slug: string;
  event_date: string | null;
  reported_pullers: number | null;
  reported_matches: number | null;
};
export type SamplePuller = {
  id: string;
  display_name: string;
  reported_appearances: number | null;
};
