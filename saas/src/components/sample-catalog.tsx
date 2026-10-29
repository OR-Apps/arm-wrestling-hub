import Link from "next/link";
import { Search, ArrowLeft, ArrowRight } from "lucide-react";
import type { SamplePuller } from "../domain/sample-data";

// Retained puller references stay labeled and separate from accounts, rankings and tournament registration.
export function SamplePullerCatalog({
  rows,
  count,
  page,
  query,
}: {
  rows: SamplePuller[];
  count: number;
  page: number;
  query: string;
}) {
  const base = "/pullers",
    pageUrl = (number: number) =>
      `${base}?${new URLSearchParams({ q: query, page: String(number), view: "samples" })}`;
  return (
    <div className="stack">
      <section className="card sample-intro">
        <span className="tag">REFERENCE SAMPLES</span>
        <h2>Meet the pullers in the sample.</h2>
        <p>
          Names and reported event appearances from the supplied sample. These
          records are separate from login accounts, verified results and
          rankings.
        </p>
        <Link className="button" href="/tournaments">
          Open active tournaments
        </Link>
      </section>
      <form className="catalog-search" method="GET" action={base}>
        <input type="hidden" name="view" value="samples" />
        <div className="directory-search">
          <Search size={18} aria-hidden="true" />
          <input
            name="q"
            aria-label="Search pullers"
            placeholder="Search puller names…"
            defaultValue={query}
            maxLength={100}
          />
        </div>
        <button className="button primary">Search</button>
        {query && (
          <Link className="button" href="/pullers?view=samples">
            Clear
          </Link>
        )}
      </form>
      <p className="muted catalog-count">
        {count} sample pullers{query ? " match your search" : " available"}
      </p>
      <div className="puller-grid">
        {rows.map((row) => (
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
                {row.reported_appearances === 1 ? "appearance" : "appearances"}
              </p>
            </div>
          </Link>
        ))}
      </div>
      {!rows.length && (
        <section className="card directory-empty">
          <h2>{query ? "No matching samples" : "No sample records yet"}</h2>
          <p>
            {query
              ? "Try another name or clear your search."
              : "Reference puller summaries will appear here when available."}
          </p>
        </section>
      )}
      {(page > 1 || page * 24 < count) && (
        <nav className="catalog-pagination" aria-label="Sample catalog pages">
          {page > 1 ? (
            <Link className="button" href={pageUrl(page - 1)}>
              <ArrowLeft size={14} aria-hidden="true" />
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
              <ArrowRight size={14} aria-hidden="true" />
            </Link>
          ) : (
            <span />
          )}
        </nav>
      )}
    </div>
  );
}
