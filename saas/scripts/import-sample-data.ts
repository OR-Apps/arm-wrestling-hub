import { readFile, stat } from "node:fs/promises";
import { resolve } from "node:path";
import { createHash } from "node:crypto";
import { pathToFileURL } from "node:url";
import pg from "pg";
import { normalizeSampleData } from "../src/domain/sample-data";
import { postgresOptions } from "../src/server/postgres-options";
// Only puller references remain importable. Retired sample events cannot be recreated by this operator command.
export async function importSampleData(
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
  if ((await stat(pullersPath)).size > 4 * 1024 * 1024)
    throw new Error("Sample files exceed the reviewed size limit.");
  const before = await readFile(pullersPath);
  const data = normalizeSampleData(
    [],
    JSON.parse(before.toString("utf8").replace(/^\uFEFF/, "")),
  );
  const db = new pg.Client(postgresOptions(connectionString));
  await db.connect();
  try {
    await db.query("begin");
    await db.query(
      "select pg_advisory_xact_lock(hashtext('owner-sample-import'))",
    );
    for (const row of data.pullers)
      await db.query(
        "insert into app.sample_pullers(source_key,display_name,reported_appearances) values($1,$2,$3) on conflict(source_key) do update set display_name=excluded.display_name,reported_appearances=excluded.reported_appearances",
        [`aers-puller:${row.athleteId}`, row.name, row.appearances],
      );
    const after = await readFile(pullersPath);
    if (!after.equals(before))
      throw new Error("Source changed during sample import.");
    await db.query("commit");
    return {
      events: 0,
      pullers: data.pullers.length,
      sourceHashes: [createHash("sha256").update(before).digest("hex")],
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
    if (!process.env.MIGRATION_DATABASE_URL || args.includes("--events"))
      throw new Error();
    const result = await importSampleData(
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
      "Puller sample import failed. Event imports are retired; use --pullers and review source format and operator confirmation. Private diagnostics suppressed.",
    );
    process.exitCode = 1;
  }
}
