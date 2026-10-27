import Link from "next/link";
import {
  CalendarDays,
  UsersRound,
  Search,
  ArrowLeft,
  ArrowRight,
} from "lucide-react";
import type { SampleEvent, SamplePuller } from "../domain/sample-data";
// Reference data stays visibly separate from operational tournaments and verified athlete records.
export function SampleCatalog({
  kind,
  rows,
  count,
  page,
  query,
}: {
  kind: "events" | "pullers";
  rows: (SampleEvent | SamplePuller)[];
  count: number;
  page: number;
  query: string;
}) {
  const base = kind === "events" ? "/events" : "/pullers",
    pageUrl = (number: number) =>
      `${base}?${new URLSearchParams({ q: query, page: String(number), ...(kind === "pullers" ? { view: "samples" } : {}) })}`;
  return (
    <div className="stack">
      <section className="card sample-intro">
        <span className="tag">REFERENCE SAMPLES</span>
        <h2>
          {kind === "events"
            ? "Explore the event archive."
            : "Meet the pullers in the sample."}
        </h2>
        <p>
          {kind === "events"
            ? "Imported event summaries with their reported puller and match counts. These are reference records, separate from active registrations and brackets."
            : "Names and reported event appearances from the supplied sample. These records are separate from login accounts, verified results and rankings."}
        </p>
        <Link className="button" href="/tournaments">
          Open active tournaments
        </Link>
      </section>
      <form className="catalog-search" method="GET" action={base}>
        {kind === "pullers" && (
          <input type="hidden" name="view" value="samples" />
        )}
        <div className="directory-search">
          <Search size={18} />
          <input
            name="q"
            aria-label={
              kind === "events" ? "Search sample events" : "Search pullers"
            }
            placeholder={
              kind === "events" ? "Search event names…" : "Search puller names…"
            }
            defaultValue={query}
            maxLength={100}
          />
        </div>
        <button className="button primary">Search</button>
        {query && (
          <Link
            className="button"
            href={kind === "pullers" ? "/pullers?view=samples" : base}
          >
            Clear
          </Link>
        )}
      </form>
      <p className="muted catalog-count">
        {count} {kind === "events" ? "sample events" : "sample pullers"}
        {query ? " match your search" : " available"}
      </p>
      <div className={kind === "events" ? "sample-event-grid" : "puller-grid"}>
        {rows.map((row) =>
          "name" in row ? (
            <Link
              key={row.id}
              className="card sample-event-card"
              href={`/events/${row.id}`}
            >
              <div className="sample-date">
                <CalendarDays size={18} />
                {row.event_date
                  ? new Intl.DateTimeFormat("en-US", {
                      timeZone: "UTC",
                      dateStyle: "medium",
                    }).format(new Date(row.event_date + "T00:00:00Z"))
                  : "Date not supplied"}
              </div>
              <span className="profile-kicker">Sample event</span>
              <h3>{row.name}</h3>
              <div className="sample-counts">
                <span>
                  <UsersRound size={15} />
                  {row.reported_pullers ?? "—"} reported pullers
                </span>
                <span>{row.reported_matches ?? "—"} reported matches</span>
              </div>
              <strong>View summary →</strong>
            </Link>
          ) : (
            <Link
              className="card puller-card"
              key={row.id}
              href={`/pullers/samples/${row.id}`}
            >
              <div className="puller-avatar" aria-hidden="true">
                {row.display_name
                  .split(/\s+/)
                  .slice(0, 2)
                  .map((name) => name[0])
                  .join("")}
              </div>
              <div>
                <span className="profile-kicker">Sample puller</span>
                <h3>{row.display_name}</h3>
                <p>
                  {row.reported_appearances ?? "—"} reported event{" "}
                  {row.reported_appearances === 1
                    ? "appearance"
                    : "appearances"}
                </p>
              </div>
            </Link>
          ),
        )}
      </div>
      {!rows.length && (
        <section className="card directory-empty">
          <h2>{query ? "No matching samples" : "No sample records yet"}</h2>
          <p>
            {query
              ? "Try another name or clear your search."
              : "Reference event and puller summaries will appear here when available."}
          </p>
        </section>
      )}
      {(page > 1 || page * 24 < count) && (
        <nav className="catalog-pagination" aria-label="Sample catalog pages">
          {page > 1 ? (
            <Link className="button" href={pageUrl(page - 1)}>
              <ArrowLeft size={14} />
              Previous
            </Link>
          ) : (
            <span />
          )}
          <span>
            Page {page} of {Math.max(1, Math.ceil(count / 24))}
          </span>
          {page * 24 < count ? (
            <Link className="button" href={pageUrl(page + 1)}>
              Next
              <ArrowRight size={14} />
            </Link>
          ) : (
            <span />
          )}
        </nav>
      )}
    </div>
  );
}
