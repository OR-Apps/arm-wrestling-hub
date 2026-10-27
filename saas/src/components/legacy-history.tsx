import type { EventSnapshot } from "../contracts/tournament-view";

type Historical = {
  divisions: { id: string; name: string; arm: string }[];
  players: { id: string; division_id: string; name: string }[];
  results: {
    id: string;
    division_id: string;
    stage: string;
    round: number;
    p1: string | null;
    p2: string | null;
    winner: string | null;
    bye: boolean;
  }[];
  placements: { division_id: string; player_id: string; place: number }[];
};
// Imported wave results remain readable history; they never run a parallel writable competition engine.
export function LegacyHistory({
  archive,
}: {
  archive: NonNullable<EventSnapshot["legacy"]>;
}) {
  const history = archive as Historical,
    names = new Map(history.players.map((player) => [player.id, player.name]));
  return (
    <section className="card">
      <h2>Imported historical results</h2>
      <p className="muted">
        This archived tournament is read-only. Its original class entries, match
        history and placements are preserved.
      </p>
      {history.divisions.map((division) => (
        <details key={division.id}>
          <summary>
            {division.name} · {division.arm}
          </summary>
          <h3>Competitors</h3>
          <p>
            {history.players
              .filter((player) => player.division_id === division.id)
              .map((player) => player.name)
              .join(", ") || "No entries"}
          </p>
          <h3>Historical matches</h3>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Stage</th>
                  <th>Round</th>
                  <th>Competitors</th>
                  <th>Result</th>
                </tr>
              </thead>
              <tbody>
                {history.results
                  .filter((result) => result.division_id === division.id)
                  .map((result) => (
                    <tr key={result.id}>
                      <td>{result.stage}</td>
                      <td>{result.round}</td>
                      <td>
                        {names.get(result.p1 ?? "") ?? "—"} vs{" "}
                        {names.get(result.p2 ?? "") ?? "—"}
                      </td>
                      <td>
                        {result.winner
                          ? `${names.get(result.winner) ?? "Competitor"}${result.bye ? " · bye" : ""}`
                          : "Pending in source"}
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
          <h3>Recorded placements</h3>
          <ol>
            {history.placements
              .filter((place) => place.division_id === division.id)
              .sort((a, b) => a.place - b.place)
              .map((place) => (
                <li key={place.player_id}>
                  Place {place.place}: {names.get(place.player_id)}
                </li>
              ))}
          </ol>
        </details>
      ))}
    </section>
  );
}
