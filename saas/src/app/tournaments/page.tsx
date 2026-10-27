import Link from "next/link";
import { Shell } from "@/components/shell";
import { currentIdentity } from "@/server/identity";
import { eventList, creatablePromoters } from "@/server/tournament-store";

export const dynamic = "force-dynamic";
// Authenticated users see their events; public discovery lists only explicitly published public tournaments.
export default async function Tournaments({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const actor = await currentIdentity(),
    query = await searchParams;
  const events = await eventList(actor),
    promoters = actor ? await creatablePromoters(actor) : [];
  const selected =
    typeof query.promoter === "string" ? query.promoter : undefined;
  const filtered = selected
    ? events.filter((event) => event.organization_id === selected)
    : events;
  return (
    <Shell actor={actor} title="Tournaments" eyebrow="YOUR NEXT MATCH">
      <div className="stack">
        <div className="toolbar">
          <Link className="button" href="/events">
            Browse sample events
          </Link>
          {promoters.length > 0 && (
            <Link
              className="button primary"
              href={`/tournaments/new${selected ? `?promoter=${selected}` : ""}`}
            >
              Create tournament
            </Link>
          )}
          {actor && (
            <Link className="button" href="/discover">
              Discover public tournaments
            </Link>
          )}
        </div>
        <div className="grid two">
          {filtered.map((event) => (
            <Link
              key={event.id}
              href={actor ? `/tournaments/${event.id}` : `/t/${event.id}`}
              className="card event-card"
            >
              <span className="tag">{event.status.replaceAll("_", " ")}</span>
              <h2>{event.name}</h2>
              <p>{event.promoter}</p>
              <p className="muted">
                {new Intl.DateTimeFormat("en-US", {
                  timeZone: event.time_zone,
                  dateStyle: "medium",
                  timeStyle: "short",
                }).format(new Date(event.starts_at))}{" "}
                · {event.time_zone}
              </p>
              <p>{event.venue}</p>
              <strong>Open tournament →</strong>
            </Link>
          ))}
        </div>
        {!filtered.length && (
          <section className="card">
            <h2>No tournaments here yet</h2>
            <p>
              {actor
                ? "Create an event for a promoter you manage, or discover a public tournament to register."
                : "Published public tournaments will appear here."}
            </p>
            {actor && (
              <Link className="button" href="/discover">
                Find tournaments
              </Link>
            )}
          </section>
        )}
      </div>
    </Shell>
  );
}
