import "server-only";
import { withActor } from "./database";
import type { SamplePuller } from "../domain/sample-data";

// Only the retained puller reference catalog is queryable; sample events have no application read path.
export async function samplePullerCatalog(search: string, page: number) {
  const query = search.trim().slice(0, 100),
    offset = (Math.max(1, Math.min(page, 1000)) - 1) * 24;
  return withActor(null, null, async (client) => {
    const count = Number(
      (
        await client.query(
          "select count(*) from app.sample_pullers where display_name ilike '%'||$1||'%'",
          [query],
        )
      ).rows[0].count,
    );
    const rows = (
      await client.query<SamplePuller>(
        "select id,display_name,reported_appearances from app.sample_pullers where display_name ilike '%'||$1||'%' order by display_name,id limit 24 offset $2",
        [query, offset],
      )
    ).rows;
    return { rows, count, page: offset / 24 + 1 };
  });
}
