import Link from "next/link";
import { Shell } from "@/components/shell";
import { TournamentTrashList } from "@/components/tournament-trash";
import { currentIdentity } from "@/server/identity";
import { eventList, creatablePromoters } from "@/server/tournament-store";
import { tournamentTrash } from "@/server/tournament-trash";
import { tournamentAvailability } from "@/domain/tournament-lifecycle";
import { managerMode } from "@/server/workspace-navigation";

export const dynamic = "force-dynamic";
// Browse is the default for every account; private staff/entry lists and recoverable Trash remain explicit scopes.
export default async function Tournaments({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const actor = await currentIdentity(),
    query = await searchParams;
  const managing = await managerMode(actor);
  const scope =
    managing && query.scope !== "trash"
      ? "manage"
      : actor &&
          ["all", "entries", "manage", "trash"].includes(String(query.scope))
        ? String(query.scope)
        : "browse";
  const [events, promoters, trashed] = await Promise.all([
    scope === "trash"
      ? Promise.resolve([])
      : eventList(scope === "browse" ? null : actor, scope === "browse"),
    actor ? creatablePromoters(actor) : Promise.resolve([]),
    actor && scope === "trash" ? tournamentTrash(actor) : Promise.resolve([]),
  ]);
  const selected =
    typeof query.promoter === "string" ? query.promoter : undefined;
  // This force-dynamic server page evaluates deadlines once per request, without cross-request caching.
  // eslint-disable-next-line react-hooks/purity
  const now = Date.now();
  const filtered = events.filter(
    (event) =>
      (!selected || event.organization_id === selected) &&
      (scope !== "entries" || event.viewer_has_registration) &&
      (scope !== "manage" || event.viewer_is_staff) &&
      (scope !== "browse" ||
        query.registration !== "open" ||
        tournamentAvailability(event, now).open),
  );
  const lists = [
    ["browse", "Browse tournaments"],
    ...(actor
      ? [
          ["all", "My tournaments"],
          ["entries", "My registrations"],
          ["manage", "Staff workspaces"],
          ...(promoters.length ? [["trash", "Trash"]] : []),
        ]
      : []),
  ];
  return (
    <Shell actor={actor} title="Tournaments" eyebrow="YOUR NEXT MATCH">
      <div className="stack">
        <nav className="toolbar" aria-label="Tournament lists">
          {lists
            .filter(
              ([value]) => !managing || value === "manage" || value === "trash",
            )
            .map(([value, label]) => (
              <Link
                key={value}
                className={`button ${scope === value ? "primary" : "quiet"}`}
                aria-current={scope === value ? "page" : undefined}
                href={`/tournaments?scope=${value}${selected ? `&promoter=${selected}` : ""}`}
              >
                {label}
              </Link>
            ))}
        </nav>
        {promoters.length > 0 && (
          <div className="toolbar">
            <Link
              className="button primary"
              href={`/tournaments/new${selected ? `?promoter=${selected}` : ""}`}
            >
              Create tournament
            </Link>
          </div>
        )}
        {scope === "trash" ? (
          <TournamentTrashList events={trashed} />
        ) : (
          <>
            {scope === "browse" && (
              <section className="card">
                <h2>Find your next tournament</h2>
                <p>
                  Published public tournaments appear here for every account.
                  Use an unlisted event&apos;s direct link; drafts and private
                  events are not shown.
                </p>
                <nav className="toolbar" aria-label="Public tournament filters">
                  <Link
                    className={`button ${query.registration !== "open" ? "primary" : "quiet"}`}
                    href="/tournaments?scope=browse"
                  >
                    All public tournaments
                  </Link>
                  <Link
                    className={`button ${query.registration === "open" ? "primary" : "quiet"}`}
                    href="/tournaments?scope=browse&registration=open"
                  >
                    Registration open
                  </Link>
                </nav>
              </section>
            )}
            <div className="grid two">
              {filtered.map((event) => {
                const availability = tournamentAvailability(event, now),
                  staff = !!event.viewer_is_staff;
                return (
                  <Link
                    key={event.id}
                    href={
                      scope === "browse" || !actor
                        ? `/t/${event.id}`
                        : `/tournaments/${event.id}`
                    }
                    className="card event-card"
                  >
                    <span className="tag">{availability.status}</span>
                    <h2>{event.name}</h2>
                    <p>{event.promoter}</p>
                    <p>{availability.publication}</p>
                    <p className={availability.open ? "entry-open" : "muted"}>
                      {availability.registration}
                    </p>
                    {event.viewer_has_registration && (
                      <p className="tag">
                        Your registration · {event.viewer_entry_count ?? 0}{" "}
                        active class entries
                      </p>
                    )}
                    <p className="muted">
                      {new Intl.DateTimeFormat("en-US", {
                        timeZone: event.time_zone,
                        dateStyle: "medium",
                        timeStyle: "short",
                      }).format(new Date(event.starts_at))}{" "}
                      · {event.time_zone}
                    </p>
                    <p>{event.venue}</p>
                    <strong>
                      {staff
                        ? "Manage tournament →"
                        : availability.open
                          ? "View event & register →"
                          : event.viewer_has_registration
                            ? "View my registration →"
                            : "Open tournament →"}
                    </strong>
                  </Link>
                );
              })}
            </div>
            {!filtered.length && (
              <section className="card">
                <h2>
                  {managing
                    ? "No staff tournaments here yet"
                    : scope === "browse"
                      ? query.registration === "open"
                        ? "No tournaments with open registration"
                        : "No public tournaments yet"
                      : "No tournaments here yet"}
                </h2>
                <p>
                  {managing
                    ? "Tournaments you are assigned to manage appear in Staff workspaces."
                    : scope === "browse"
                      ? "Promoters must publish an event and open registration before pullers can join. Unlisted tournaments use a direct registration link."
                      : "Create an event for a promoter you manage, or browse public tournaments to register."}
                </p>
                {!managing && scope !== "browse" && (
                  <Link className="button" href="/tournaments?scope=browse">
                    Find tournaments
                  </Link>
                )}
              </section>
            )}
          </>
        )}
      </div>
    </Shell>
  );
}
