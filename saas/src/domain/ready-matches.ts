import type { EventSnapshot } from "../contracts/tournament-view";

// Match keys are unique within a bracket; the same round can be ready in both arms.
export function readyMatches(snapshot: EventSnapshot) {
  const assigned = new Set(
    snapshot.tables.map((call) => `${call.bracket_id}:${call.node_key}`),
  );
  for (const hold of snapshot.queueHolds ?? [])
    assigned.add(`${hold.bracket_id}:${hold.node_key}`);
  const names = new Map(
    snapshot.participants.map((p) => [p.id, p.display_name]),
  );
  const divisions = new Map(snapshot.divisions.map((d) => [d.id, d]));
  function opponent(id: string | null) {
    return {
      id,
      name: id ? (names.get(id) ?? "Competitor") : "Awaiting opponent",
    };
  }
  return snapshot.brackets.flatMap((bracket) => {
    const division = divisions.get(bracket.division_id);
    return bracket.graph.nodes
      .filter(
        (node) =>
          node.state === "ready" && !assigned.has(`${bracket.id}:${node.id}`),
      )
      .map((node) => ({
        key: `${bracket.id}:${node.id}`,
        first: opponent(node.p1),
        second: opponent(node.p2),
        detail: [division?.name, division?.arm, node.id]
          .filter(Boolean)
          .join(" · "),
      }));
  });
}
export type ReadyMatch = ReturnType<typeof readyMatches>[number];
export type ReadyBoard = { tournament: string; matches: ReadyMatch[] };
