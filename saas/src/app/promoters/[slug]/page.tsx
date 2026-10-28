import Link from "next/link";
import { notFound } from "next/navigation";
import { MapPin, CalendarDays, ArrowLeft, Bell } from "lucide-react";
import { Shell } from "@/components/shell";
import {
  PromoterLogo,
  SocialLinks,
  FollowButton,
} from "@/components/promoter-directory";
import { PromoterPublisher } from "@/components/promoter-editor";
import { currentIdentity } from "@/server/identity";
import { promoterDetail } from "@/server/promoters";
import { HttpError } from "@/server/http-errors";
import { followEmailsEnabled } from "@/server/product-features";
import { promoterPullers } from "@/server/pullers";
import { PullerCard } from "@/components/puller-identity";
export const dynamic = "force-dynamic";
// Public event cards use the same visibility rules as tournament discovery; owner-only controls are separate.
export default async function Promoter({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params,
    actor = await currentIdentity();
  const data = await promoterDetail(slug, actor).catch((error) => {
    if (error instanceof HttpError && error.status === 404) notFound();
    throw error;
  });
  const p = data.profile;
  const affiliated = await promoterPullers(p.organization_id);
  return (
    <Shell actor={actor} title={p.name} eyebrow="PROMOTER PROFILE">
      <div className="stack">
        <Link className="back-link" href="/organizations">
          <ArrowLeft size={15} /> All promoters
        </Link>
        <section className="card promoter-profile-hero">
          <PromoterLogo profile={p} large />
          <div className="profile-hero-copy">
            <span className="tag">
              {p.is_sample
                ? "Sample profile"
                : p.listed
                  ? "Arm wrestling community"
                  : "Unlisted profile"}
            </span>
            <h2>{p.name}</h2>
            {p.contact_name && <p>{p.contact_name}</p>}
            {p.location && (
              <p className="promoter-location">
                <MapPin size={15} />
                {p.location}
              </p>
            )}
            <SocialLinks profile={p} />
          </div>
          <div className="profile-follow">
            <FollowButton
              profile={p}
              signedIn={!!actor}
              enabled={await followEmailsEnabled()}
            />
            <small>
              <Bell size={13} /> Email follows are in the backlog
            </small>
          </div>
        </section>
        <div className="profile-columns">
          <div className="stack">
            {affiliated.length > 0 && (
              <section className="card">
                <h2>Affiliated pullers</h2>
                <div className="community-puller-grid">
                  {affiliated.map((profile) => (
                    <PullerCard key={profile.id} profile={profile} />
                  ))}
                </div>
              </section>
            )}
            <section className="card">
              <h2>About the promoter</h2>
              <p className="profile-body">
                {p.description ||
                  "Connect with this promoter and explore their tournament announcements."}
              </p>
            </section>
            <section className="card">
              <h2>
                <CalendarDays size={20} /> Tournaments
              </h2>
              {data.tournaments.length ? (
                data.tournaments.map((event) => (
                  <Link
                    className="promoter-event-row"
                    key={event.id}
                    href={`/t/${event.id}`}
                  >
                    <div>
                      <h3>{event.name}</h3>
                      <p className="muted">
                        {new Intl.DateTimeFormat("en-US", {
                          timeZone: event.time_zone,
                          dateStyle: "medium",
                        }).format(new Date(event.starts_at))}{" "}
                        · {event.venue || event.time_zone}
                      </p>
                    </div>
                    <span className="tag">
                      {event.status.replaceAll("_", " ")}
                    </span>
                  </Link>
                ))
              ) : (
                <p className="muted">
                  New public tournaments will appear here when published.
                </p>
              )}
            </section>
            <section className="card">
              <h2>From the promoter</h2>
              {data.updates.length ? (
                data.updates.map((update) => (
                  <article
                    className="promoter-post"
                    id={`update-${update.id}`}
                    key={update.id}
                  >
                    <span className="profile-kicker">
                      {update.kind === "event"
                        ? "Community event"
                        : "Announcement"}{" "}
                      ·{" "}
                      {new Intl.DateTimeFormat("en-US", {
                        dateStyle: "medium",
                        timeZone: "UTC",
                      }).format(new Date(update.created_at))}
                    </span>
                    <h3>{update.title}</h3>
                    <p className="profile-body">{update.body}</p>
                  </article>
                ))
              ) : (
                <p className="muted">
                  Events, news and community updates will appear here.
                </p>
              )}
            </section>
          </div>
          <aside className="stack">
            <section className="card">
              <h3>Connect with the community.</h3>
              <p className="muted">
                Browse social links, events and announcements. Email follows are
                planned for a later release.
              </p>
            </section>
            {p.can_manage && actor && (
              <>
                <section className="card">
                  <h3>Promoter tools</h3>
                  <div className="stack">
                    <Link
                      className="button"
                      href={`/organizations/${p.organization_id}/profile`}
                    >
                      Edit public profile
                    </Link>
                    <Link
                      className="button"
                      href={`/tournaments?scope=manage&promoter=${p.organization_id}`}
                    >
                      Manage tournaments
                    </Link>
                  </div>
                </section>
                <section className="card">
                  <h3>Share an update</h3>
                  <p className="muted">
                    Publish an event or announcement on your public profile.
                  </p>
                  <PromoterPublisher
                    id={p.organization_id}
                    administrator={actor.is_platform_admin}
                  />
                </section>
              </>
            )}
          </aside>
        </div>
      </div>
    </Shell>
  );
}
