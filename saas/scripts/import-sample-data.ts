import { readFile, stat } from "node:fs/promises";
import { resolve } from "node:path";
import { createHash } from "node:crypto";
import { pathToFileURL } from "node:url";
import pg from "pg";
import { normalizeSampleData } from "../src/domain/sample-data";
import { postgresOptions } from "../src/server/postgres-options";
// Operator import reads ignored files. No accounts, memberships, rosters, ratings or event/puller joins are created.
export async function importSampleData(
  eventsPath: string,
  pullersPath: string,
  connectionString: string,
) {
  let local = false;
  try {
    local = ["127.0.0.1", "localhost"].includes(
      new URL(connectionString).hostname,
    );
  } catch {
    throw new Error("Invalid sample operator connection.");
  }
  if (!local && process.env.CONFIRM_HOSTED_SAMPLE_IMPORT !== "yes")
    throw new Error("Hosted sample import requires explicit confirmation.");
  for (const file of [eventsPath, pullersPath])
    if ((await stat(file)).size > 4 * 1024 * 1024)
      throw new Error("Sample files exceed the reviewed size limit.");
  const before = await Promise.all([
    readFile(eventsPath),
    readFile(pullersPath),
  ]);
  const data = normalizeSampleData(
    JSON.parse(before[0].toString("utf8").replace(/^\uFEFF/, "")),
    JSON.parse(before[1].toString("utf8").replace(/^\uFEFF/, "")),
  );
  const db = new pg.Client(postgresOptions(connectionString));
  await db.connect();
  try {
    await db.query("begin");
    await db.query(
      "select pg_advisory_xact_lock(hashtext('owner-sample-import'))",
    );
    for (const row of data.events)
      await db.query(
        "insert into app.sample_events(source_key,name,slug,event_date,reported_pullers,reported_matches) values($1,$2,$3,$4,$5,$6) on conflict(source_key) do update set name=excluded.name,slug=excluded.slug,event_date=excluded.event_date,reported_pullers=excluded.reported_pullers,reported_matches=excluded.reported_matches",
        [
          `aers-event:${row.id}`,
          row.name,
          row.slug,
          row.date.slice(0, 10),
          row.pullerCount,
          row.matchCount,
        ],
      );
    for (const row of data.pullers)
      await db.query(
        "insert into app.sample_pullers(source_key,display_name,reported_appearances) values($1,$2,$3) on conflict(source_key) do update set display_name=excluded.display_name,reported_appearances=excluded.reported_appearances",
        [`aers-puller:${row.athleteId}`, row.name, row.appearances],
      );
    const after = await Promise.all([
      readFile(eventsPath),
      readFile(pullersPath),
    ]);
    if (!after.every((bytes, index) => bytes.equals(before[index])))
      throw new Error("Source changed during sample import.");
    await db.query("commit");
    return {
      events: data.events.length,
      pullers: data.pullers.length,
      identicalEventDuplicates: data.duplicates,
      sourceHashes: before.map((bytes) =>
        createHash("sha256").update(bytes).digest("hex"),
      ),
    };
  } catch (error) {
    await db.query("rollback");
    throw error;
  } finally {
    await db.end();
  }
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const args = process.argv.slice(2),
    value = (flag: string, fallback: string) =>
      args.includes(flag) ? args[args.indexOf(flag) + 1] : fallback;
  try {
    if (!process.env.MIGRATION_DATABASE_URL) throw new Error();
    const result = await importSampleData(
      resolve(value("--events", "../additional_AW_data/events_2026.json")),
      resolve(
        value("--pullers", "../additional_AW_data/pullers_from_events.json"),
      ),
      process.env.MIGRATION_DATABASE_URL,
    );
    console.log(
      JSON.stringify({ ...result, accountsCreated: 0, rostersCreated: 0 }),
    );
  } catch {
    console.error(
      "Sample import failed. Review source format, duplicate conflicts and local/hosted confirmation; private diagnostics suppressed.",
    );
    process.exitCode = 1;
  }
}
