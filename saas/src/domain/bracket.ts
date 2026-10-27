import { createHash } from "node:crypto";

export type Stage = "W" | "L" | "GF1" | "GF2";
export type MatchNode = {
  id: string;
  stage: Stage;
  round: number;
  slot: number;
  order: number;
  p1: string | null;
  p2: string | null;
  winner: string | null;
  state: "pending" | "ready" | "completed" | "bye" | "inactive";
};
export type Edge = {
  source: string;
  destination: string;
  slot: 1 | 2;
  kind: "winner" | "loser";
};
export type Decision = { node: string; p1: string; p2: string; winner: string };
export type BracketGraph = {
  engine: "fixed-de-1";
  draw: (string | null)[];
  nodes: MatchNode[];
  edges: Edge[];
  decisions: Decision[];
  standings: { participantId: string; place: number }[];
  completed: boolean;
};
export class CompetitionError extends Error {}

// Draw creation is deterministic for an explicit seed; persist actual positions rather than relying on PRNG replay.
export function createDraw(entrantIds: string[], seed: string) {
  if (
    entrantIds.length < 2 ||
    entrantIds.length > 1024 ||
    new Set(entrantIds).size !== entrantIds.length
  )
    throw new CompetitionError("Use 2–1024 distinct entrants.");
  const entrants = [...entrantIds];
  let counter = 0;
  for (let i = entrants.length - 1; i > 0; i--) {
    const ceiling = Math.floor(0x100000000 / (i + 1)) * (i + 1);
    let value: number;
    do {
      value = createHash("sha256")
        .update(`${seed}:${counter++}`)
        .digest()
        .readUInt32BE(0);
    } while (value >= ceiling);
    const j = value % (i + 1);
    [entrants[i], entrants[j]] = [entrants[j], entrants[i]];
  }
  const size = 2 ** Math.ceil(Math.log2(entrants.length));
  let positions = [1, 2];
  while (positions.length < size) {
    const sum = positions.length * 2 + 1;
    positions = positions.flatMap((position) => [position, sum - position]);
  }
  return positions.map((position) => entrants[position - 1] ?? null);
}

// A topological graph gives every slot one source; empty completed paths are byes, unresolved paths are not.
export function generateGraph(
  draw: (string | null)[],
  decisions: Decision[] = [],
): BracketGraph {
  const roster = draw.filter((id): id is string => id !== null);
  if (
    draw.length < 2 ||
    draw.length > 1024 ||
    (draw.length & (draw.length - 1)) !== 0 ||
    roster.length < 2 ||
    new Set(roster).size !== roster.length
  )
    throw new CompetitionError("Invalid frozen draw.");
  const nodes: MatchNode[] = [],
    edges: Edge[] = [];
  const key = (stage: Stage, round: number, slot: number) =>
    `${stage}:${round}:${slot}`;
  const add = (stage: Stage, round: number, slot: number) =>
    nodes.push({
      id: key(stage, round, slot),
      stage,
      round,
      slot,
      order: nodes.length,
      p1: null,
      p2: null,
      winner: null,
      state: "pending",
    });
  const link = (
    source: string,
    destination: string,
    slot: 1 | 2,
    kind: "winner" | "loser",
  ) => edges.push({ source, destination, slot, kind });
  const size = draw.length,
    k = Math.log2(size);
  for (let r = 1; r <= k; r++)
    for (let j = 0; j < size / 2 ** r; j++) add("W", r, j);
  for (let r = 1; r <= 2 * k - 2; r++)
    for (let j = 0; j < size / 2 ** (Math.floor((r + 1) / 2) + 1); j++)
      add("L", r, j);
  add("GF1", 1, 0);
  add("GF2", 1, 0);
  for (let r = 2; r <= k; r++)
    for (let j = 0; j < size / 2 ** r; j++) {
      link(key("W", r - 1, 2 * j), key("W", r, j), 1, "winner");
      link(key("W", r - 1, 2 * j + 1), key("W", r, j), 2, "winner");
    }
  if (k === 1) {
    link(key("W", 1, 0), key("GF1", 1, 0), 1, "winner");
    link(key("W", 1, 0), key("GF1", 1, 0), 2, "loser");
  } else {
    for (let j = 0; j < size / 4; j++) {
      link(key("W", 1, 2 * j), key("L", 1, j), 1, "loser");
      link(key("W", 1, 2 * j + 1), key("L", 1, j), 2, "loser");
    }
    for (let r = 2; r <= 2 * k - 2; r++) {
      const count = size / 2 ** (Math.floor((r + 1) / 2) + 1);
      for (let j = 0; j < count; j++) {
        if (r % 2 === 0) {
          link(key("L", r - 1, j), key("L", r, j), 1, "winner");
          link(key("W", r / 2 + 1, count - 1 - j), key("L", r, j), 2, "loser");
        } else {
          link(key("L", r - 1, 2 * j), key("L", r, j), 1, "winner");
          link(key("L", r - 1, 2 * j + 1), key("L", r, j), 2, "winner");
        }
      }
    }
    link(key("W", k, 0), key("GF1", 1, 0), 1, "winner");
    link(key("L", 2 * k - 2, 0), key("GF1", 1, 0), 2, "winner");
  }
  link(key("GF1", 1, 0), key("GF2", 1, 0), 1, "winner");
  link(key("GF1", 1, 0), key("GF2", 1, 0), 2, "loser");
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const results = new Map(
    decisions.map((decision) => [decision.node, decision]),
  );
  const inbound = new Map<string, Edge[]>();
  for (const edge of edges)
    inbound.set(edge.destination, [
      ...(inbound.get(edge.destination) ?? []),
      edge,
    ]);
  if (
    results.size !== decisions.length ||
    decisions.some((decision) => !byId.has(decision.node))
  )
    throw new CompetitionError("Invalid decision history.");
  for (const node of nodes) {
    const firstFinal = byId.get(key("GF1", 1, 0))!;
    const inactiveFinal =
      node.stage === "GF2" &&
      firstFinal.winner &&
      firstFinal.winner === firstFinal.p1;
    const incoming = inbound.get(node.id) ?? [];
    let unresolved = false;
    if (node.stage === "W" && node.round === 1) {
      node.p1 = draw[2 * node.slot];
      node.p2 = draw[2 * node.slot + 1];
    }
    for (const edge of incoming) {
      const source = byId.get(edge.source)!;
      if (["pending", "ready"].includes(source.state)) {
        unresolved = true;
        continue;
      }
      const person =
        edge.kind === "winner"
          ? source.winner
          : source.p1 && source.p2 && source.winner
            ? source.winner === source.p1
              ? source.p2
              : source.p1
            : null;
      if (edge.slot === 1) node.p1 = person;
      else node.p2 = person;
    }
    if (inactiveFinal) node.state = "inactive";
    else if (unresolved) node.state = "pending";
    else if (node.p1 && node.p2) {
      if (node.p1 === node.p2)
        throw new CompetitionError("A participant cannot face themselves.");
      node.state = "ready";
    } else if (node.p1 || node.p2) {
      node.winner = node.p1 || node.p2;
      node.state = "bye";
    } else node.state = "inactive";
    const decision = results.get(node.id);
    if (decision) {
      if (
        node.state !== "ready" ||
        node.p1 !== decision.p1 ||
        node.p2 !== decision.p2 ||
        ![node.p1, node.p2].includes(decision.winner)
      )
        throw new CompetitionError("Decision does not match the frozen paths.");
      node.winner = decision.winner;
      node.state = "completed";
    }
  }
  // GF2 is conditional: a resolved first final alone does not necessarily mean the bracket is complete.
  const first = byId.get(key("GF1", 1, 0))!,
    reset = byId.get(key("GF2", 1, 0))!;
  const final =
    first.winner === first.p1 && first.winner
      ? first
      : reset.winner
        ? reset
        : null;
  const standings: BracketGraph["standings"] = [];
  if (final) {
    standings.push(
      { participantId: final.winner!, place: 1 },
      {
        participantId: final.winner === final.p1 ? final.p2! : final.p1!,
        place: 2,
      },
    );
    for (const node of nodes
      .filter((n) => n.stage === "L" && n.state === "completed")
      .reverse()) {
      const loser = node.winner === node.p1 ? node.p2! : node.p1!;
      if (!standings.some((item) => item.participantId === loser))
        standings.push({ participantId: loser, place: standings.length + 1 });
    }
    if (standings.length !== roster.length)
      throw new CompetitionError("Incomplete placement projection.");
  }
  return {
    engine: "fixed-de-1",
    draw: [...draw],
    nodes,
    edges,
    decisions: [...decisions],
    standings,
    completed: !!final,
  };
}

export function recordWinner(
  graph: BracketGraph,
  nodeId: string,
  winner: string,
) {
  const node = graph.nodes.find((item) => item.id === nodeId);
  if (
    !node ||
    node.state !== "ready" ||
    !node.p1 ||
    !node.p2 ||
    ![node.p1, node.p2].includes(winner)
  )
    throw new CompetitionError("This match is not ready for that result.");
  return generateGraph(graph.draw, [
    ...graph.decisions,
    { node: nodeId, p1: node.p1, p2: node.p2, winner },
  ]);
}

// Corrections invalidate only descendants, retaining independent decisions and the original draw.
export function correction(graph: BracketGraph, nodeId: string) {
  if (!graph.decisions.some((item) => item.node === nodeId))
    throw new CompetitionError("This match has no recorded result to undo.");
  const affected = new Set([nodeId]);
  for (const node of graph.nodes)
    if (
      graph.edges.some(
        (edge) => edge.destination === node.id && affected.has(edge.source),
      )
    )
      affected.add(node.id);
  const invalidated = graph.decisions
    .filter((item) => affected.has(item.node))
    .map((item) => item.node);
  return {
    graph: generateGraph(
      graph.draw,
      graph.decisions.filter((item) => !affected.has(item.node)),
    ),
    affected: [...affected],
    invalidated,
  };
}

export function lossCounts(graph: BracketGraph) {
  const losses = new Map(
    graph.draw.filter((id): id is string => !!id).map((id) => [id, 0]),
  );
  for (const decision of graph.decisions) {
    const loser = decision.winner === decision.p1 ? decision.p2 : decision.p1;
    losses.set(loser, losses.get(loser)! + 1);
  }
  return losses;
}
