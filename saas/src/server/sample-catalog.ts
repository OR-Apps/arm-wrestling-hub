import "server-only";
import { withActor } from "./database";
import type { SampleEvent, SamplePuller } from "../domain/sample-data";
// Only a fixed table/field allowlist enters SQL; search remains a parameter and pages have a strict upper bound.
export async function sampleCatalog(
  kind: "events" | "pullers",
  search: string,
  page: number,
) {
  const query = search.trim().slice(0, 100),
    offset = (Math.max(1, Math.min(page, 1000)) - 1) * 24;
  return withActor(null, null, async (client) => {
    const table =
        kind === "events" ? "app.sample_events" : "app.sample_pullers",
      field = kind === "events" ? "name" : "display_name";
    const count = Number(
      (
        await client.query(
          `select count(*) from ${table} where ${field} ilike '%'||$1||'%'`,
          [query],
        )
      ).rows[0].count,
    );
    const rows =
      kind === "events"
        ? (
            await client.query<SampleEvent>(
              "select id,name,slug,event_date::text,reported_pullers,reported_matches from app.sample_events where name ilike '%'||$1||'%' order by event_date desc nulls last,name,id limit 24 offset $2",
              [query, offset],
            )
          ).rows
        : (
            await client.query<SamplePuller>(
              "select id,display_name,reported_appearances from app.sample_pullers where display_name ilike '%'||$1||'%' order by display_name,id limit 24 offset $2",
              [query, offset],
            )
          ).rows;
    return { rows, count, page: offset / 24 + 1 };
  });
}
export async function sampleEvent(id: string) {
  return withActor(
    null,
    null,
    async (client) =>
      (
        await client.query<SampleEvent>(
          "select id,name,slug,event_date::text,reported_pullers,reported_matches from app.sample_events where id=$1",
          [id],
        )
      ).rows[0],
  );
}
