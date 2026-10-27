import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { createHash } from "node:crypto";
import { readLegacy } from "../../scripts/legacy-reader";
import { applyLegacy } from "../../scripts/import-legacy";
import pg from "pg";

// Synthetic source files and a loopback-only target exercise read-only dry-run, apply, mapping and idempotent replay.
const connectionString = process.env.MIGRATION_DATABASE_URL!;
if (!["127.0.0.1", "localhost"].includes(new URL(connectionString).hostname))
  throw new Error("Legacy import tests require local services.");
const fixture = JSON.parse(
  await readFile("../.local/e2e-fixture.json", "utf8"),
);
const directory = await mkdtemp(resolve("../.local/legacy-import-test-")),
  source = resolve(directory, "tournament.db");
const db = new DatabaseSync(source);
db.exec(
  "create table divisions(id integer,name text,arm text);create table players(id integer,division_id integer,name text);create table results(id integer,division_id integer,stage text,round integer,slot integer,p1 integer,p2 integer,winner integer,bye integer);create table placements(division_id integer,player_id integer,place integer);insert into divisions values(1,'Legacy Open','Left');insert into players values(1,1,'Synthetic A'),(2,1,'Synthetic B');insert into results values(1,1,'Grand Final',1,0,1,2,1,0);insert into placements values(1,1,1),(1,2,2);",
);
db.close();
const before = createHash("sha256")
    .update(await readFile(source))
    .digest("hex"),
  data = readLegacy(source);
assert.equal(data.hash, before);
assert.equal(data.entries.length, 2);
assert.equal(data.archive.results.length, 1);
assert.equal(data.divisions[0].arm, "Left");
const options = {
  connectionString,
  promoterId: fixture.orgA,
  actorId: fixture.users.find((user: { name: string }) => user.name === "admin")
    .id,
  name: "Synthetic archived import",
  startsAt: "2025-10-01T10:00",
  timeZone: "America/Chicago",
};
const result = await applyLegacy(data, options),
  repeat = await applyLegacy(readLegacy(source), options);
assert.equal(result.id, repeat.id);
assert.equal(repeat.reused, true);
const client = new pg.Client({ connectionString });
await client.connect();
try {
  const event = (
    await client.query(
      "select status,visibility from app.tournaments where id=$1",
      [result.id],
    )
  ).rows[0];
  assert.equal(event.status, "archived");
  assert.equal(event.visibility, "private");
  const map = (
    await client.query(
      "select source_map from app.legacy_archives where tournament_id=$1",
      [result.id],
    )
  ).rows[0].source_map;
  assert.equal(Object.keys(map.players).length, 2);
} finally {
  await client.end();
}
assert.equal(
  createHash("sha256")
    .update(await readFile(source))
    .digest("hex"),
  before,
);
// Reconcile a fixed graph against the independently frozen Python final, including the original draw and placements.
const cases = JSON.parse(
  await readFile("tests/fixtures/legacy-fixed.json", "utf8"),
).cases as {
  count: number;
  reset: boolean;
  final: {
    id: string;
    p1: string | null;
    p2: string | null;
    winner: string | null;
    state: string;
  }[];
  standings: { participantId: string; place: number }[];
}[];
const fixedCase = cases.find((c) => c.count === 5 && c.reset)!,
  fixedSource = resolve(directory, "fixed.db"),
  fixed = new DatabaseSync(fixedSource);
fixed.exec(
  "create table divisions(id integer,name text,arm text);create table players(id integer,division_id integer,name text);create table bracket_nodes(id integer,division_id integer,stage text,round integer,slot integer,sort_order integer,p1 integer,p2 integer,winner integer,bye integer,inactive integer);insert into divisions values(1,'Fixed historical class','Right');",
);
for (let id = 1; id <= 5; id++)
  fixed.prepare("insert into players values(?,1,?)").run(id, `Synthetic ${id}`);
const originalId = (value: string | null) =>
  value ? Number(value.slice(2)) : null;
fixedCase.final.forEach((node, index) => {
  const [stage, round, slot] = node.id.split(":");
  fixed
    .prepare("insert into bracket_nodes values(?,1,?,?,?,?,?,?,?,?,?)")
    .run(
      index + 1,
      stage,
      Number(round),
      Number(slot),
      index + 1,
      originalId(node.p1),
      originalId(node.p2),
      originalId(node.winner),
      Number(node.state === "bye"),
      Number(node.state === "inactive"),
    );
});
fixed.close();
const fixedData = readLegacy(fixedSource);
assert.equal(fixedData.brackets.length, 1);
assert.equal(fixedData.brackets[0].graph.completed, true);
const reverse = new Map(
  Object.entries(fixedData.sourceMap.players).map(([original, id]) => [
    id,
    `p-${original}`,
  ]),
);
assert.deepEqual(
  fixedData.brackets[0].graph.standings.map((place) => ({
    ...place,
    participantId: reverse.get(place.participantId),
  })),
  fixedCase.standings,
);
await applyLegacy(fixedData, { ...options, name: "Synthetic fixed import" });
await writeFile(
  "../docs/evidence/legacy-import-results.json",
  JSON.stringify(
    {
      sourceReadOnly: true,
      dryRun: true,
      applyCountsReconciled: true,
      repeatIdempotent: true,
      privateArchived: true,
      scope:
        "Synthetic wave-engine SQLite fixture; real customer data not supplied",
    },
    null,
    2,
  ) + "\n",
);
console.log(
  "Legacy SQLite dry-run, archived apply, source maps, counts, idempotency and unchanged-source checks passed.",
);
