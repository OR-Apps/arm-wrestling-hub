import type { ReadyMatch } from "../domain/ready-matches";
import { ParticipantLink } from "./puller-identity";

// The venue screen uses plain names so a spectator cannot navigate away by selecting a puller.
export function ReadyMatchList({
  matches,
  linkProfiles = false,
}: {
  matches: ReadyMatch[];
  linkProfiles?: boolean;
}) {
  function name(person: ReadyMatch["first"]) {
    return linkProfiles && person.id ? (
      <ParticipantLink id={person.id}>{person.name}</ParticipantLink>
    ) : (
      person.name
    );
  }
  if (!matches.length)
    return <p className="muted">No matches are waiting for a table.</p>;
  return (
    <ol className="queue-list">
      {matches.map((match) => (
        <li key={match.key}>
          {name(match.first)} <span className="muted">vs</span>{" "}
          {name(match.second)}
          <small>{match.detail}</small>
        </li>
      ))}
    </ol>
  );
}
