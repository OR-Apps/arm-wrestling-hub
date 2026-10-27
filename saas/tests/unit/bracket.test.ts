import { readFileSync } from "node:fs";
import { describe, it, expect } from "vitest";
import {
  createDraw,
  generateGraph,
  recordWinner,
  correction,
  lossCounts,
  type BracketGraph,
  type Edge,
} from "../../src/domain/bracket";

const fixtures = JSON.parse(
  readFileSync(
    new URL("../fixtures/legacy-fixed.json", import.meta.url),
    "utf8",
  ),
) as {
  cases: {
    count: number;
    seed: number;
    reset: boolean;
    draw: (string | null)[];
    initial: unknown[];
    edges: Edge[];
    decisions: { node: string; winner: string }[];
    final: unknown[];
    standings: unknown[];
  }[];
};
const projection = (graph: BracketGraph) =>
  graph.nodes.map(({ id, p1, p2, winner, state }) => ({
    id,
    p1,
    p2,
    winner,
    state,
  }));
// Frozen outputs come from independently executed, unchanged Python functions, not this implementation.
describe("fixed double elimination legacy parity", () => {
  for (const fixture of fixtures.cases)
    it(`${fixture.count} entrants seed ${fixture.seed} reset ${fixture.reset}`, () => {
      let graph = generateGraph(fixture.draw);
      expect(projection(graph)).toEqual(fixture.initial);
      expect(graph.edges).toEqual(fixture.edges);
      for (const decision of fixture.decisions)
        graph = recordWinner(graph, decision.node, decision.winner);
      expect(projection(graph)).toEqual(fixture.final);
      expect(graph.standings).toEqual(fixture.standings);
      expect(graph.decisions).toHaveLength(
        2 * fixture.count - (fixture.reset ? 1 : 2),
      );
      expect(graph.completed).toBe(true);
      const losses = lossCounts(graph),
        champion = graph.standings[0].participantId;
      for (const [person, count] of losses)
        expect(count).toBe(person === champion ? (fixture.reset ? 1 : 0) : 2);
    });
  it("freezes deterministic draws and rejects invalid fields or results", () => {
    expect(createDraw(["a", "b", "c"], "seed")).toEqual(
      createDraw(["a", "b", "c"], "seed"),
    );
    expect(() => createDraw(["a", "a"], "seed")).toThrow();
    expect(() => generateGraph(["a", null])).toThrow();
    const graph = generateGraph(["a", "b"]);
    expect(() => recordWinner(graph, "GF1:1:0", "a")).toThrow();
    expect(() => recordWinner(graph, "W:1:0", "foreign")).toThrow();
  });
  it("previews descendant correction and retains unrelated results", () => {
    let graph = generateGraph(["a", "b", "c", "d", "e", "f", "g", "h"]);
    for (const match of ["W:1:0", "W:1:1", "W:1:2", "W:1:3", "W:2:0"]) {
      const node = graph.nodes.find((n) => n.id === match)!;
      graph = recordWinner(graph, match, node.p1!);
    }
    const change = correction(graph, "W:1:0");
    expect(change.invalidated).toEqual(["W:1:0", "W:2:0"]);
    expect(change.graph.decisions.map((d) => d.node)).toEqual([
      "W:1:1",
      "W:1:2",
      "W:1:3",
    ]);
    expect(change.graph.draw).toEqual(graph.draw);
    expect(graph.decisions).toHaveLength(5);
  });
});
