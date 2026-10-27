import Link from "next/link";
import { notFound } from "next/navigation";
import { MapPin, Trophy, Swords, UsersRound } from "lucide-react";
import { Shell } from "@/components/shell";
import { PullerPortrait, PullerSocials } from "@/components/puller-identity";
import { ChallengeRequest } from "@/components/challenges";
import { currentIdentity } from "@/server/identity";
import { pullerProfile, myPuller, profileActivity } from "@/server/pullers";
import { uuidSchema } from "@/contracts/foundation";
export const dynamic = "force-dynamic";

// Profiles show only consented identity and publicly discoverable activity, even when the viewer is an administrator.
export default async function Puller({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const id = (await params).id;
  if (!uuidSchema.safeParse(id).success) notFound();
  const actor = await currentIdentity(),
    [profile, me, activity] = await Promise.all([
      pullerProfile(id, actor),
      actor ? myPuller(actor) : Promise.resolve(null),
      profileActivity(id),
    ]);
  if (!profile) notFound();
  return (
    <Shell actor={actor} title="Puller profile">
      <div className="stack athlete-profile">
        {!profile.listed && (
          <p className="notice">
            Private preview. Publish your profile in My profile to make it
            visible to other pullers.
          </p>
        )}
        <section className="athlete-hero">
          <PullerPortrait profile={profile} size={192} />
          <div className="athlete-identity">
            {profile.nickname && (
              <p className="athlete-tag">“{profile.nickname}”</p>
            )}
            <h2>{profile.display_name}</h2>
            <p className="puller-location">
              <MapPin size={17} />
              {profile.state ? `${profile.state}, ` : ""}
              {profile.country}
            </p>
            <PullerSocials profile={profile} />
          </div>
          <div className="athlete-challenge">
            <ChallengeRequest target={profile} me={me} />
          </div>
        </section>
        <div className="athlete-profile-layout">
          <div className="stack">
            <section className="card athlete-activity">
              <div className="section-title">
                <Trophy size={21} />
                <h2>Tournament activity</h2>
              </div>
              <p className="muted">
                Public registrations and finalized placements linked to this
                account.
              </p>
              {activity.tournaments.length ? (
                activity.tournaments.map((event) => (
                  <article className="activity-entry" key={event.id}>
                    <div className="activity-date">
                      {new Intl.DateTimeFormat("en-US", {
                        dateStyle: "medium",
                        timeZone: event.time_zone,
                      }).format(new Date(event.starts_at))}
                    </div>
                    <div>
                      <Link href={`/t/${event.id}`}>
                        <h3>{event.name}</h3>
                      </Link>
                      <p className="muted">
                        {event.status.replaceAll("_", " ")}
                      </p>
                      <div className="activity-divisions">
                        {event.divisions.map((d, i) => (
                          <span className="tag" key={i}>
                            {d.arm} · {d.name}
                            {d.place ? ` · Place ${d.place}` : ""}
                          </span>
                        ))}
                      </div>
                    </div>
                  </article>
                ))
              ) : (
                <div className="profile-empty">
                  <p>No public tournament activity yet.</p>
                  <Link href="/tournaments" className="text-link">
                    Find your next tournament
                  </Link>
                </div>
              )}
            </section>
            <section className="card">
              <div className="section-title">
                <Swords size={21} />
                <h2>Supermatch activity</h2>
              </div>
              <p className="muted">
                Accepted challenges. Scheduling and scored results are not part
                of this release.
              </p>
              {activity.challenges.map((c) => {
                const other =
                  c.challenger?.id === profile.id ? c.recipient : c.challenger;
                return (
                  <article className="activity-entry" key={c.id}>
                    <Swords size={20} />
                    <div>
                      <h3>{c.arm} arm challenge accepted</h3>
                      {other && (
                        <Link
                          className="text-link"
                          href={`/pullers/${other.id}`}
                        >
                          Against {other.nickname || other.display_name}
                        </Link>
                      )}
                      <p className="muted">
                        Accepted agreement · No result recorded
                      </p>
                    </div>
                  </article>
                );
              })}
              {!activity.challenges.length && (
                <p className="profile-empty">
                  No accepted supermatch challenges yet.
                </p>
              )}
            </section>
          </div>
          <aside className="stack">
            <section className="card">
              <h2>About the puller</h2>
              <p className="preserve-lines">
                {profile.bio || "This puller hasn’t added a biography yet."}
              </p>
            </section>
            <section className="card">
              <div className="section-title">
                <UsersRound size={21} />
                <h2>Promoter affiliations</h2>
              </div>
              {activity.promoters.map((p) => (
                <Link
                  className="affiliated-promoter"
                  key={p.slug}
                  href={`/promoters/${p.slug}`}
                >
                  {p.name}
                  <span>Approved affiliation</span>
                </Link>
              ))}
              {!activity.promoters.length && (
                <p className="muted">No public promoter affiliations yet.</p>
              )}
            </section>
            <section className="profile-footnote">
              <p>
                Contact details stay private. Only public tournament activity
                appears here; walk-ins and reference samples are separate
                identities.
              </p>
              <Link className="text-link" href="/pullers">
                Browse pullers
              </Link>
            </section>
          </aside>
        </div>
      </div>
    </Shell>
  );
}
