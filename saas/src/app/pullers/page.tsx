import Link from "next/link";
import { Search, UserRound } from "lucide-react";
import { Shell } from "@/components/shell";
import { PullerCard } from "@/components/puller-identity";
import { SampleCatalog } from "@/components/sample-catalog";
import { currentIdentity } from "@/server/identity";
import { sampleCatalog } from "@/server/sample-catalog";
import { pullerDirectory } from "@/server/pullers";
export const dynamic = "force-dynamic";
// Published accounts and reference samples have different tabs, identifiers, counts and capabilities.
export default async function Pullers({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; page?: string; view?: string }>;
}) {
  const query = await searchParams,
    q = (typeof query.q === "string" ? query.q : "").slice(0, 100),
    number = Number(query.page),
    page =
      Number.isSafeInteger(number) && number > 0 ? Math.min(number, 1000) : 1,
    samples = query.view === "samples",
    actor = await currentIdentity();
  const base = (n: number) =>
    `/pullers?${new URLSearchParams({ q, page: String(n) })}`;
  if (samples) {
    const data = await sampleCatalog("pullers", q, page);
    return (
      <Shell actor={actor} title="Sample pullers">
        <div className="stack">
          <nav className="toolbar" aria-label="Puller directories">
            <Link className="button" href="/pullers">
              Community pullers
            </Link>
            <Link
              className="button primary"
              href="/pullers?view=samples"
              aria-current="page"
            >
              Reference samples
            </Link>
          </nav>
          <SampleCatalog kind="pullers" {...data} query={q} />
        </div>
      </Shell>
    );
  }
  const data = await pullerDirectory(q, page);
  return (
    <Shell actor={actor} title="Pullers">
      <div className="stack">
        <section className="community-directory-intro">
          <div>
            <h2>
              Know the puller.
              <br />
              Meet at the table.
            </h2>
            <p>
              Discover the people behind the brackets. Explore public profiles,
              tournament activity and one-on-one challenges.
            </p>
          </div>
          <Link
            className="button primary"
            href={actor ? "/profile" : "/sign-up"}
          >
            <UserRound size={18} />
            {actor ? "Build my puller profile" : "Create my puller profile"}
          </Link>
        </section>
        <nav className="toolbar" aria-label="Puller directories">
          <Link className="button primary" href="/pullers" aria-current="page">
            Community pullers
          </Link>
          <Link className="button" href="/pullers?view=samples">
            Reference samples
          </Link>
          {actor && (
            <Link className="button" href="/challenges">
              My challenges
            </Link>
          )}
        </nav>
        <form className="catalog-search" method="GET" action="/pullers">
          <div className="directory-search">
            <Search size={18} />
            <input
              name="q"
              aria-label="Search pullers"
              placeholder="Name, nickname or state…"
              defaultValue={q}
              maxLength={100}
            />
          </div>
          <button className="button primary">Search</button>
          {q && (
            <Link className="button" href="/pullers">
              Clear
            </Link>
          )}
        </form>
        <p className="muted">
          {data.count} public puller {data.count === 1 ? "profile" : "profiles"}
          {q ? " match your search" : ""}
        </p>
        <div className="community-puller-grid">
          {data.profiles.map((profile) => (
            <PullerCard key={profile.id} profile={profile} />
          ))}
        </div>
        {!data.profiles.length && (
          <section className="card directory-empty">
            <h2>{q ? "No matching pullers" : "Be part of the community"}</h2>
            <p>
              {q
                ? "Try another name or state."
                : "Create an account to join the puller community. Your email and cell number stay private."}
            </p>
            <Link href={actor ? "/profile" : "/sign-up"} className="button">
              {actor ? "Complete my profile" : "Create an account"}
            </Link>
          </section>
        )}
        {(page > 1 || page * 24 < data.count) && (
          <nav
            className="catalog-pagination"
            aria-label="Puller directory pages"
          >
            {page > 1 ? (
              <Link className="button" href={base(page - 1)}>
                Previous
              </Link>
            ) : (
              <span />
            )}
            <span>
              Page {page} of {Math.max(1, Math.ceil(data.count / 24))}
            </span>
            {page * 24 < data.count ? (
              <Link className="button" href={base(page + 1)}>
                Next
              </Link>
            ) : (
              <span />
            )}
          </nav>
        )}
      </div>
    </Shell>
  );
}
