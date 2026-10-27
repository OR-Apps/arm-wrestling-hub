import { DatabaseSync } from "node:sqlite";
import { readFileSync, existsSync, statSync } from "node:fs";
import { createHash, randomUUID } from "node:crypto";
import {
  generateGraph,
  recordWinner,
  type BracketGraph,
} from "../src/domain/bracket";

type Row = Record<string, unknown>;
export class LegacyImportError extends Error {}
const integer = (value: unknown) => {
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 1)
    throw new LegacyImportError("Invalid legacy identifier.");
  return parsed;
};
const label = (value: unknown) => {
  if (typeof value !== "string" || !value.trim() || value.trim().length > 150)
    throw new LegacyImportError(
      "A legacy name is missing or exceeds 150 characters.",
    );
  return value.trim();
};
// Whitelisted read-only SQLite access imports data, never old shared passwords, settings secrets or filesystem state.
export function readLegacy(
  filename: string,
  identityMap: Record<string, string> = {},
) {
  if (statSync(filename).size > 128 * 1024 * 1024)
    throw new LegacyImportError(
      "Use a reviewed import for databases larger than 128 MB.",
    );
  if (existsSync(filename + "-wal") && statSync(filename + "-wal").size)
    throw new LegacyImportError(
      "Use a consistent SQLite backup with its WAL checkpointed. The source is never modified.",
    );
  const original = readFileSync(filename),
    hash = createHash("sha256").update(original).digest("hex");
  const db = new DatabaseSync(filename, {
    readOnly: true,
    allowExtension: false,
  });
  try {
    db.exec("begin");
    const tables = new Set(
      (
        db
          .prepare("select name from sqlite_master where type='table'")
          .all() as Row[]
      ).map((row) => String(row.name)),
    );
    const read = (table: string) => {
      if (!tables.has(table)) return [];
      const rows = db
        .prepare(`select * from ${table} limit 100001`)
        .all() as Row[];
      if (rows.length > 100000)
        throw new LegacyImportError(
          "A source table exceeds the reviewed row limit.",
        );
      return rows;
    };
    const sourceDivisions = read("divisions"),
      sourcePlayers = read("players"),
      sourceNodes = read("bracket_nodes"),
      sourceResults = read("results"),
      sourcePlacements = read("placements");
    if (!sourceDivisions.length)
      throw new LegacyImportError("No legacy divisions were found.");
    const divisionMap = new Map(
      sourceDivisions.map((row) => [integer(row.id), randomUUID()]),
    );
    const divisions = sourceDivisions.map((row) => {
      const name = label(row.name),
        arm = row.arm ?? "Right";
      if (!["Right", "Left"].includes(String(arm)))
        throw new LegacyImportError("Invalid legacy arm.");
      return {
        id: divisionMap.get(integer(row.id))!,
        legacyId: integer(row.id),
        name,
        arm: String(arm),
        category:
          name === "Kids"
            ? "Kids"
            : name.startsWith("Men ")
              ? "Men"
              : name.startsWith("Women ")
                ? "Women"
                : name.startsWith("Masters")
                  ? "Masters"
                  : "Custom",
        skill: name.includes(" Amateur")
          ? "Amateur"
          : name.includes(" Pro")
            ? "Pro"
            : "Open",
      };
    });
    const playerMap = new Map<number, string>(),
      people = new Map<string, { id: string; displayName: string }>(),
      groups = new Map<string, string>();
    for (const row of sourcePlayers) {
      const sourceId = integer(row.id),
        group = identityMap[String(sourceId)] ?? `source-${sourceId}`,
        name = label(row.name);
      if (!divisionMap.has(integer(row.division_id)))
        throw new LegacyImportError(
          "An entrant references a missing division.",
        );
      if (typeof group !== "string" || group.length > 150)
        throw new LegacyImportError("Invalid explicit identity mapping.");
      let id = groups.get(group);
      if (!id) {
        id = randomUUID();
        groups.set(group, id);
        people.set(id, { id, displayName: name });
      }
      if (
        people.get(id)!.displayName.toLocaleLowerCase() !==
        name.toLocaleLowerCase()
      )
        throw new LegacyImportError(
          "Mapped legacy identities have conflicting names. Review the identity map.",
        );
      playerMap.set(sourceId, id);
    }
    const participant = (value: unknown) =>
      value === null || value === undefined
        ? null
        : (playerMap.get(integer(value)) ??
          (() => {
            throw new LegacyImportError(
              "A result references a missing entrant.",
            );
          })());
    const entries = sourcePlayers.map((row) => ({
      id: randomUUID(),
      participantId: participant(row.id)!,
      divisionId: divisionMap.get(integer(row.division_id))!,
    }));
    if (
      new Set(
        entries.map((entry) => entry.divisionId + ":" + entry.participantId),
      ).size !== entries.length
    )
      throw new LegacyImportError(
        "Identity mapping creates duplicate entries in the same division.",
      );
    const brackets: {
      id: string;
      divisionId: string;
      draw: (string | null)[];
      graph: BracketGraph;
    }[] = [];
    for (const division of divisions) {
      const nodes = sourceNodes
        .filter((row) => integer(row.division_id) === division.legacyId)
        .sort((a, b) => Number(a.sort_order) - Number(b.sort_order));
      if (!nodes.length) continue;
      const first = nodes
        .filter((row) => row.stage === "W" && Number(row.round) === 1)
        .sort((a, b) => Number(a.slot) - Number(b.slot));
      const draw = first.flatMap((row) => [
        participant(row.p1),
        participant(row.p2),
      ]);
      let graph = generateGraph(draw);
      for (const row of nodes.filter(
        (row) => row.winner !== null && row.winner !== undefined && !row.bye,
      )) {
        const key = `${row.stage}:${row.round}:${row.slot}`,
          node = graph.nodes.find((node) => node.id === key);
        if (
          !node ||
          node.p1 !== participant(row.p1) ||
          node.p2 !== participant(row.p2)
        )
          throw new LegacyImportError(
            "Legacy fixed graph does not reconcile with the source draw.",
          );
        graph = recordWinner(graph, key, participant(row.winner)!);
      }
      for (const row of nodes) {
        const node = graph.nodes.find(
          (node) => node.id === `${row.stage}:${row.round}:${row.slot}`,
        );
        if (
          !node ||
          node.p1 !== participant(row.p1) ||
          node.p2 !== participant(row.p2) ||
          node.winner !== participant(row.winner)
        )
          throw new LegacyImportError(
            "Legacy graph output does not reconcile.",
          );
      }
      brackets.push({ id: randomUUID(), divisionId: division.id, draw, graph });
    }
    const archive = {
      divisions: divisions.map((d) => ({ id: d.id, name: d.name, arm: d.arm })),
      players: sourcePlayers.map((row) => ({
        id: participant(row.id),
        division_id: divisionMap.get(integer(row.division_id)),
        name: label(row.name),
      })),
      results: sourceResults.map((row) => ({
        id: `wave-${integer(row.id)}`,
        division_id: divisionMap.get(integer(row.division_id)),
        stage: String(row.stage ?? "Historical").slice(0, 100),
        round: Number(row.round),
        slot: Number(row.slot),
        p1: participant(row.p1),
        p2: participant(row.p2),
        winner: participant(row.winner),
        bye: Boolean(row.bye),
      })),
      placements: sourcePlacements.map((row) => ({
        division_id: divisionMap.get(integer(row.division_id)),
        player_id: participant(row.player_id),
        place: integer(row.place),
      })),
    };
    if (
      archive.results.some((row) => !row.division_id) ||
      archive.placements.some((row) => !row.division_id)
    )
      throw new LegacyImportError(
        "Historical results reference a missing division.",
      );
    // Select only the non-secret table setting; do not load unrelated historical settings into the importer.
    const tableSetting = tables.has("app_settings")
      ? (db
          .prepare(
            "select value from app_settings where key='table_count' limit 1",
          )
          .get() as Row | undefined)
      : undefined;
    const count = Number(tableSetting?.value ?? 4);
    if (!Number.isInteger(count) || count < 1 || count > 20)
      throw new LegacyImportError("Invalid legacy table count.");
    db.exec("rollback");
    if (
      createHash("sha256").update(readFileSync(filename)).digest("hex") !== hash
    )
      throw new LegacyImportError(
        "Source changed during import. Use a consistent backup.",
      );
    return {
      hash,
      divisions,
      participants: [...people.values()],
      entries,
      brackets,
      archive,
      tableCount: count,
      sourceMap: {
        divisions: Object.fromEntries(divisionMap),
        players: Object.fromEntries(playerMap),
      },
      unlinkedNames: [
        ...new Set(
          sourcePlayers.map((row) => label(row.name).toLocaleLowerCase()),
        ),
      ].filter(
        (name) =>
          sourcePlayers.filter(
            (row) => label(row.name).toLocaleLowerCase() === name,
          ).length > 1,
      ).length,
    };
  } finally {
    db.close();
  }
}
export type LegacyData = ReturnType<typeof readLegacy>;
