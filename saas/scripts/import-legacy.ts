import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { randomUUID } from "node:crypto";
import pg from "pg";
import {
  readLegacy,
  LegacyImportError,
  type LegacyData,
} from "./legacy-reader";
import { postgresOptions } from "../src/server/postgres-options";
import { eventInstant } from "../src/domain/eligibility";

// Explicit operator import is archived/private by default and reconciles source counts in the same transaction.
export async function applyLegacy(
  data: LegacyData,
  options: {
    connectionString: string;
    promoterId: string;
    actorId: string;
    name: string;
    startsAt: string;
    timeZone: string;
  },
) {
  const client = new pg.Client(postgresOptions(options.connectionString));
  await client.connect();
  try {
    await client.query("begin");
    await client.query("select pg_advisory_xact_lock(hashtextextended($1,0))", [
      `${options.promoterId}:${data.hash}`,
    ]);
    const authorized = (
      await client.query(
        "select exists(select 1 from app.users where id=$1 and is_platform_admin and status='active') administrator,exists(select 1 from app.organizations where id=$2) promoter",
        [options.actorId, options.promoterId],
      )
    ).rows[0];
    if (!authorized.administrator || !authorized.promoter)
      throw new LegacyImportError(
        "Select an active administrator and existing promoter.",
      );
    const existing = (
      await client.query(
        "select tournament_id from app.legacy_archives where organization_id=$1 and source_hash=$2",
        [options.promoterId, data.hash],
      )
    ).rows[0];
    if (existing) {
      await client.query("rollback");
      return { id: existing.tournament_id, reused: true };
    }
    const eventId = randomUUID();
    await client.query(
      "insert into app.tournaments(id,organization_id,name,starts_at,time_zone,status,visibility,table_count,auto_assign,created_by) values($1,$2,$3,$4,$5,'archived','private',$6,false,$7)",
      [
        eventId,
        options.promoterId,
        options.name,
        eventInstant(options.startsAt, options.timeZone),
        options.timeZone,
        data.tableCount,
        options.actorId,
      ],
    );
    for (const d of data.divisions)
      await client.query(
        "insert into app.divisions(id,organization_id,tournament_id,name,arm,category,skill) values($1,$2,$3,$4,$5,$6,$7)",
        [d.id, options.promoterId, eventId, d.name, d.arm, d.category, d.skill],
      );
    for (const p of data.participants)
      await client.query(
        "insert into app.event_participants(id,organization_id,tournament_id,display_name,created_by) values($1,$2,$3,$4,$5)",
        [p.id, options.promoterId, eventId, p.displayName, options.actorId],
      );
    for (const e of data.entries)
      await client.query(
        "insert into app.registration_entries(id,organization_id,tournament_id,participant_id,division_id) values($1,$2,$3,$4,$5)",
        [e.id, options.promoterId, eventId, e.participantId, e.divisionId],
      );
    for (const b of data.brackets)
      await client.query(
        "insert into app.brackets(id,organization_id,tournament_id,division_id,version,status,draw,graph,ruleset_snapshot) values($1,$2,$3,$4,1,$5,$6,$7,$8)",
        [
          b.id,
          options.promoterId,
          eventId,
          b.divisionId,
          b.graph.completed ? "completed" : "running",
          JSON.stringify(b.draw),
          JSON.stringify(b.graph),
          JSON.stringify(data.divisions.find((d) => d.id === b.divisionId)),
        ],
      );
    await client.query(
      "insert into app.legacy_archives(organization_id,tournament_id,snapshot,source_hash,source_map) values($1,$2,$3,$4,$5)",
      [
        options.promoterId,
        eventId,
        JSON.stringify(data.archive),
        data.hash,
        JSON.stringify(data.sourceMap),
      ],
    );
    const counts = (
      await client.query(
        "select (select count(*)::int from app.divisions where tournament_id=$1) divisions,(select count(*)::int from app.event_participants where tournament_id=$1) participants,(select count(*)::int from app.registration_entries where tournament_id=$1) entries",
        [eventId],
      )
    ).rows[0];
    if (
      counts.divisions !== data.divisions.length ||
      counts.participants !== data.participants.length ||
      counts.entries !== data.entries.length
    )
      throw new LegacyImportError("Target counts did not reconcile.");
    await client.query(
      "insert into app.audit_events(actor_id,organization_id,tournament_id,action,reason,details) values($1,$2,$3,'legacy.imported','Explicit read-only archived source import',$4)",
      [
        options.actorId,
        options.promoterId,
        eventId,
        JSON.stringify({
          sourceHash: data.hash,
          ...counts,
          brackets: data.brackets.length,
          unlinkedNames: data.unlinkedNames,
        }),
      ],
    );
    await client.query("commit");
    return { id: eventId, reused: false };
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    await client.end();
  }
}

async function main() {
  const arguments_ = process.argv.slice(2),
    value = (flag: string) => arguments_[arguments_.indexOf(flag) + 1];
  if (!arguments_.includes("--source"))
    throw new LegacyImportError(
      "Provide --source with a consistent SQLite backup. Dry-run is the default.",
    );
  const map = arguments_.includes("--identity-map")
    ? JSON.parse(await readFile(value("--identity-map"), "utf8"))
    : {};
  const data = readLegacy(resolve(value("--source")), map);
  console.log(
    JSON.stringify({
      dryRun: !arguments_.includes("--apply"),
      sourceHash: data.hash,
      divisions: data.divisions.length,
      participants: data.participants.length,
      entries: data.entries.length,
      fixedBrackets: data.brackets.length,
      historicalWaveResults: data.archive.results.length,
      unlinkedNames: data.unlinkedNames,
    }),
  );
  if (!arguments_.includes("--apply")) return;
  const connectionString = process.env.MIGRATION_DATABASE_URL;
  if (!connectionString)
    throw new LegacyImportError(
      "A private operator migration connection is required.",
    );
  if (
    !["localhost", "127.0.0.1"].includes(new URL(connectionString).hostname) &&
    process.env.CONFIRM_HOSTED_IMPORT !== "yes"
  )
    throw new LegacyImportError(
      "Hosted import requires CONFIRM_HOSTED_IMPORT=yes.",
    );
  for (const flag of [
    "--promoter",
    "--actor",
    "--name",
    "--starts-at",
    "--time-zone",
  ])
    if (!arguments_.includes(flag))
      throw new LegacyImportError(
        "Apply needs --promoter, --actor, --name, --starts-at and --time-zone.",
      );
  for (const id of [value("--promoter"), value("--actor")])
    if (!/^[0-9a-f-]{36}$/i.test(id))
      throw new LegacyImportError("Use valid promoter and actor identifiers.");
  if (value("--name").length < 2 || value("--name").length > 150)
    throw new LegacyImportError("Use a tournament name of 2–150 characters.");
  const result = await applyLegacy(data, {
    connectionString,
    promoterId: value("--promoter"),
    actorId: value("--actor"),
    name: value("--name"),
    startsAt: value("--starts-at"),
    timeZone: value("--time-zone"),
  });
  console.log(
    JSON.stringify({
      imported: true,
      ...result,
      visibility: "private",
      status: "archived",
    }),
  );
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  main().catch((error) => {
    console.error(
      error instanceof LegacyImportError
        ? error.message
        : "Import failed. Private database diagnostics suppressed.",
    );
    process.exitCode = 1;
  });
