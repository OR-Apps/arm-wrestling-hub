import pg from "pg";
import { roadmapSeed, roadmapPhaseSeed } from "../data/roadmap-seed";
import { postgresOptions } from "../src/server/postgres-options";

// Idempotent product-content seed: preserve all administrator edits and never infer completion from deployment.
const url = process.env.MIGRATION_DATABASE_URL;
let local = false;
try {
  local = !!url && ["127.0.0.1", "localhost"].includes(new URL(url).hostname);
} catch {
  throw new Error("Invalid roadmap operator connection.");
}
if (!url || (!local && process.env.CONFIRM_HOSTED_ROADMAP_SEED !== "yes"))
  throw new Error(
    "Roadmap seed needs an operator connection and explicit hosted confirmation.",
  );
// The shared TLS helper verifies hosted trust; no service credentials enter browser code.
const db = new pg.Client(postgresOptions(url));
await db.connect();
try {
  await db.query("begin");
  await db.query(
    "select pg_advisory_xact_lock(hashtext('roadmap-content-seed'))",
  );
  for (const [index, [key, title, summary]] of roadmapPhaseSeed.entries())
    await db.query(
      "insert into app.roadmap_phases(phase_key,title,summary,sort_order) values($1,$2,$3,$4) on conflict(phase_key) do nothing",
      [key, title, summary, index * 10],
    );
  for (const [
    index,
    [phase, key, title, summary, status, delivery],
  ] of roadmapSeed.entries())
    await db.query(
      "insert into app.roadmap_items(item_key,phase_id,title,summary,status,delivery,sort_order) select $1,id,$2,$3,$4,$5,$6 from app.roadmap_phases where phase_key=$7 on conflict(item_key) do nothing",
      [key, title, summary, status, delivery, index * 10, phase],
    );
  await db.query("commit");
  console.log(
    `Roadmap ready: ${roadmapSeed.length} seed items; administrator edits preserved.`,
  );
} catch {
  await db.query("rollback");
  throw new Error("Roadmap seed failed; private diagnostics suppressed.");
} finally {
  await db.end();
}
