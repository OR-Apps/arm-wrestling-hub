import { readdir, readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import pg from "pg";

// Run only as an operator with migration credentials; the web runtime never imports this module.
export function canonicalMigrationSource(source: string) {
  // Git commits LF SQL. Windows CRLF checkouts must produce the same immutable migration fingerprint.
  return source.replace(/\r\n/g, "\n");
}
export async function migrate(
  connectionString = process.env.MIGRATION_DATABASE_URL,
) {
  if (!connectionString)
    throw new Error(
      "Set MIGRATION_DATABASE_URL in the ignored operator environment.",
    );
  const client = new pg.Client({ connectionString });
  await client.connect();
  try {
    await client.query(
      "select pg_advisory_lock(hashtext('arm-hub-migrations'))",
    );
    await client.query("create schema if not exists private");
    await client.query(
      "create table if not exists private.schema_migrations(version text primary key, sha256 text not null, applied_at timestamptz not null default now())",
    );
    for (const filename of (await readdir("db/migrations"))
      .filter((name) => name.endsWith(".sql"))
      .sort()) {
      const source = canonicalMigrationSource(
        await readFile(`db/migrations/${filename}`, "utf8"),
      );
      const digest = createHash("sha256").update(source).digest("hex");
      const existing = await client.query(
        "select sha256 from private.schema_migrations where version=$1",
        [filename],
      );
      if (existing.rowCount) {
        if (existing.rows[0].sha256 !== digest)
          throw new Error(`Applied migration changed: ${filename}`);
        continue;
      }
      await client.query("begin");
      try {
        await client.query(source);
        await client.query(
          "insert into private.schema_migrations(version,sha256) values($1,$2)",
          [filename, digest],
        );
        await client.query("commit");
      } catch (error) {
        await client.query("rollback");
        throw error;
      }
      console.log(`Applied ${filename}`);
    }
  } finally {
    await client.end();
  }
}

// Explicit execution keeps importing the migration helper free of database side effects.
if (process.argv[1]?.endsWith("migrate.ts")) await migrate();
