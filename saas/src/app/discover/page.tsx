import Link from "next/link";
import { Shell } from "@/components/shell";
import { currentIdentity } from "@/server/identity";
import { eventList } from "@/server/tournament-store";
export const dynamic = "force-dynamic";
// Discovery never lists drafts, unlisted or genuinely private events.
export default async function Discover() {
  const actor = await currentIdentity(),
    events = await eventList(null, true);
  return (
    <Shell actor={actor} title="Find a tournament" eyebrow="COMPETE & FOLLOW">
      <div className="grid two">
        {events.map((event) => (
          <Link
            className="card event-card"
            key={event.id}
            href={`/t/${event.id}`}
          >
            <span className="tag">{event.status.replaceAll("_", " ")}</span>
            <h2>{event.name}</h2>
            <p>{event.promoter}</p>
            <p>
              {new Intl.DateTimeFormat("en-US", {
                timeZone: event.time_zone,
                dateStyle: "medium",
              }).format(new Date(event.starts_at))}{" "}
              · {event.venue}
            </p>
            <strong>View event & register →</strong>
          </Link>
        ))}
        {!events.length && (
          <section className="card">
            <h2>No public events yet</h2>
            <p>
              Ask your promoter for their event link, or check back for
              published tournaments.
            </p>
          </section>
        )}
      </div>
    </Shell>
  );
}
