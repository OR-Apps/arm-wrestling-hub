import Link from "next/link";
import { notFound } from "next/navigation";
import { Shell } from "@/components/shell";
import { currentIdentity } from "@/server/identity";
import { sampleEvent } from "@/server/sample-catalog";
import { uuidSchema } from "@/contracts/foundation";
export const dynamic = "force-dynamic";
// Missing brackets, registrations and affiliations are described explicitly, never filled with invented data.
export default async function Event({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const parsed = uuidSchema.safeParse((await params).id);
  if (!parsed.success) notFound();
  const event = await sampleEvent(parsed.data);
  if (!event) notFound();
  return (
    <Shell
      actor={await currentIdentity()}
      title={event.name}
      eyebrow="SAMPLE EVENT SUMMARY"
    >
      <div className="stack">
        <Link className="back-link" href="/events">
          ← All sample events
        </Link>
        <section className="card">
          <span className="tag">REFERENCE SAMPLE</span>
          <h2>
            {event.event_date
              ? new Intl.DateTimeFormat("en-US", {
                  timeZone: "UTC",
                  dateStyle: "long",
                }).format(new Date(event.event_date + "T00:00:00Z"))
              : "Date not supplied"}
          </h2>
          <div className="grid two">
            <div>
              <strong className="stat">{event.reported_pullers ?? "—"}</strong>
              <p>Reported pullers</p>
            </div>
            <div>
              <strong className="stat">{event.reported_matches ?? "—"}</strong>
              <p>Reported matches</p>
            </div>
          </div>
          <p className="notice">
            This sample includes summary counts. Competitor registrations,
            brackets, match results and promoter affiliation were not included.
          </p>
          <Link className="button primary" href="/tournaments">
            Open active tournaments
          </Link>
        </section>
      </div>
    </Shell>
  );
}
