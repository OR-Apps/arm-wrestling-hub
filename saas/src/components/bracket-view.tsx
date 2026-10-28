"use client";
import { useMemo, useState } from "react";
import type {
  Bracket,
  Participant,
  TableCall,
} from "../contracts/tournament-view";
import type { MatchNode } from "../domain/bracket";
import { ParticipantLink } from "./puller-identity";

type Position = { x: number; y: number };
// Persisted graph edges drive the drawing. Stage/round grouping never invents advancement from visual placement.
export function BracketView({
  bracket,
  participants,
  tables,
  onScore,
  onUndo,
  canScore,
}: {
  bracket: Bracket;
  participants: Participant[];
  tables: TableCall[];
  onScore?: (node: MatchNode, winner: string) => void;
  onUndo?: (node: MatchNode) => void;
  canScore?: (node: MatchNode) => boolean;
}) {
  const [mode, setMode] = useState<"graph" | "list">("graph"),
    [trace, setTrace] = useState(""),
    [showInactive, setShowInactive] = useState(false);
  const names = useMemo(
    () =>
      new Map(participants.map((person) => [person.id, person.display_name])),
    [participants],
  );
  const graph = bracket.graph,
    nodes = graph.nodes.filter(
      (node) => showInactive || node.state !== "inactive",
    );
  const roundCount = Math.max(
    ...graph.nodes
      .filter((node) => node.stage === "W" || node.stage === "L")
      .map((node) => node.round),
  );
  const maxW = Math.max(
      1,
      graph.nodes.filter((node) => node.stage === "W" && node.round === 1)
        .length,
    ),
    maxL = Math.max(
      1,
      graph.nodes.filter((node) => node.stage === "L" && node.round === 1)
        .length,
    );
  const winnersHeight = maxW * 136 + 70,
    losersHeight = maxL * 136 + 70,
    width = (roundCount + 1) * 230 + 270,
    height = winnersHeight + losersHeight + 70;
  const positions = new Map<string, Position>();
  for (const node of graph.nodes) {
    const count = graph.nodes.filter(
      (other) => other.stage === node.stage && other.round === node.round,
    ).length;
    if (node.stage === "W")
      positions.set(node.id, {
        x: 20 + (node.round - 1) * 230,
        y: 60 + (((node.slot + 0.5) * maxW) / count) * 136,
      });
    else if (node.stage === "L")
      positions.set(node.id, {
        x: 20 + (node.round - 1) * 230,
        y: winnersHeight + 70 + (((node.slot + 0.5) * maxL) / count) * 136,
      });
    else
      positions.set(node.id, {
        x: 20 + roundCount * 230,
        y: winnersHeight - 20 + (node.stage === "GF2" ? 120 : 0),
      });
  }
  const text = (person: string | null) =>
    person ? (names.get(person) ?? "Competitor") : "Awaiting opponent";
  function card(node: MatchNode) {
    const table = tables.find(
      (call) => call.bracket_id === bracket.id && call.node_key === node.id,
    );
    return (
      <>
        <div className="match-caption">
          <span>
            {node.stage === "GF1"
              ? "Grand final"
              : node.stage === "GF2"
                ? "Reset final"
                : `${node.stage === "W" ? "Winners" : "Losers"} R${node.round}`}{" "}
            · #{node.slot + 1}
          </span>
          <span>
            {table?.table_number ? `Table ${table.table_number}` : node.state}
          </span>
        </div>
        {([node.p1, node.p2] as const).map((person, index) => (
          <div
            key={index}
            className={`match-person${person === node.winner ? " match-winner" : ""}${trace && person === trace ? " match-traced" : ""}`}
          >
            {person ? (
              <ParticipantLink id={person}>{text(person)}</ParticipantLink>
            ) : (
              <span className="person-name">{text(person)}</span>
            )}
            {person && (
              <button
                type="button"
                className="trace-person"
                aria-label={`Highlight ${text(person)} through the bracket`}
                onClick={() => setTrace(person === trace ? "" : person)}
              >
                Trace
              </button>
            )}
            {person &&
              node.state === "ready" &&
              onScore &&
              canScore?.(node) &&
              !bracket.finalized && (
                <button
                  type="button"
                  className="win-button"
                  aria-label={`Record ${text(person)} as winner of ${node.id}`}
                  onClick={() => onScore(node, person)}
                >
                  Win
                </button>
              )}
          </div>
        ))}
        {node.state === "completed" && onUndo && !bracket.finalized && (
          <button
            className="undo-link"
            type="button"
            onClick={() => onUndo(node)}
          >
            Review undo
          </button>
        )}
      </>
    );
  }
  return (
    <div className="stack">
      <div className="toolbar">
        <button
          className={`button${mode === "graph" ? " primary" : ""}`}
          onClick={() => setMode("graph")}
        >
          Bracket graph
        </button>
        <button
          className={`button${mode === "list" ? " primary" : ""}`}
          onClick={() => setMode("list")}
        >
          Match list
        </button>
        <label>
          <input
            type="checkbox"
            checked={showInactive}
            onChange={(event) => setShowInactive(event.target.checked)}
          />
          Show unused matches
        </label>
        {trace && (
          <button className="button quiet" onClick={() => setTrace("")}>
            Clear athlete path
          </button>
        )}
      </div>
      {bracket.finalized && (
        <p className="notice">
          Results finalized. Reopen explicitly before making corrections.
        </p>
      )}
      {(graph.completed ||
        graph.nodes.some(
          (n) => n.stage === "GF1" && n.state === "completed",
        )) && (
        <section className="standings">
          <h3>
            {graph.completed
              ? "Placements"
              : "Standings will appear after the required final"}
          </h3>
          {graph.completed && (
            <ol>
              {graph.standings.map((place) => (
                <li
                  key={place.participantId}
                  className={
                    place.place <= 3
                      ? `podium-place podium-${place.place}`
                      : undefined
                  }
                >
                  <strong>
                    {place.place === 1
                      ? "🥇 "
                      : place.place === 2
                        ? "🥈 "
                        : place.place === 3
                          ? "🥉 "
                          : ""}
                    <ParticipantLink id={place.participantId}>
                      {names.get(place.participantId) ?? "Competitor"}
                    </ParticipantLink>
                  </strong>
                  <span>Place {place.place}</span>
                </li>
              ))}
            </ol>
          )}
          {!graph.completed &&
            graph.nodes.some(
              (node) => node.stage === "GF1" && node.state === "completed",
            ) && (
              <p className="notice">
                Reset final required. This bracket is still running.
              </p>
            )}
        </section>
      )}
      {mode === "graph" ? (
        <div
          className="bracket-scroll"
          aria-label="Winners and losers bracket graph"
        >
          <div className="bracket-canvas" style={{ width, height }}>
            <div className="bracket-lane-label" style={{ top: 12 }}>
              WINNERS BRACKET
            </div>
            <div
              className="bracket-lane-label"
              style={{ top: winnersHeight + 20 }}
            >
              LOSERS BRACKET
            </div>
            <svg
              width={width}
              height={height}
              className="bracket-connectors"
              aria-hidden="true"
            >
              {graph.edges.map((edge, index) => {
                const source = graph.nodes.find(
                    (node) => node.id === edge.source,
                  )!,
                  destination = graph.nodes.find(
                    (node) => node.id === edge.destination,
                  )!;
                if (
                  !showInactive &&
                  (source.state === "inactive" ||
                    destination.state === "inactive")
                )
                  return null;
                const a = positions.get(source.id)!,
                  b = positions.get(destination.id)!,
                  highlight =
                    !!trace &&
                    [source.p1, source.p2].includes(trace) &&
                    [destination.p1, destination.p2].includes(trace);
                return (
                  <path
                    key={index}
                    d={`M${a.x + 200},${a.y + 18} H${a.x + 215} V${b.y + (edge.slot === 1 ? 0 : 30)} H${b.x}`}
                    fill="none"
                    stroke={
                      highlight
                        ? "#f5cb62"
                        : edge.kind === "loser"
                          ? "#8c658e"
                          : "#647287"
                    }
                    strokeWidth={highlight ? 3 : 1}
                    opacity={trace && !highlight ? 0.15 : 0.65}
                    strokeDasharray={edge.kind === "loser" ? "4 4" : undefined}
                  />
                );
              })}
            </svg>
            {nodes.map((node) => {
              const position = positions.get(node.id)!;
              return (
                <article
                  key={node.id}
                  className={`match-card ${node.state}`}
                  style={{ left: position.x, top: position.y - 20 }}
                >
                  {card(node)}
                </article>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="match-list">
          {nodes.map((node) => (
            <article key={node.id} className="match-card list-card">
              {card(node)}
            </article>
          ))}
        </div>
      )}
      <section className="card">
        <h3>Competitor losses</h3>
        <p className="muted">
          Two losses eliminate a competitor. Select a name to follow their
          bracket path.
        </p>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Competitor</th>
                <th>Losses</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {bracket.draw
                .filter((person): person is string => person !== null)
                .map((person) => {
                  // Derive this public roster only from completed matches; pending and automatic byes never count as losses.
                  const losses = graph.nodes.filter(
                    (node) =>
                      node.state === "completed" &&
                      node.winner !== person &&
                      (node.p1 === person || node.p2 === person),
                  ).length;
                  const champion =
                    graph.completed &&
                    graph.standings.some(
                      (place) =>
                        place.participantId === person && place.place === 1,
                    );
                  return (
                    <tr key={person}>
                      <td>
                        <ParticipantLink id={person}>
                          {text(person)}
                        </ParticipantLink>
                      </td>
                      <td>{losses}</td>
                      <td>
                        {champion
                          ? "Champion"
                          : losses >= 2
                            ? "Eliminated"
                            : "In competition"}
                      </td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
