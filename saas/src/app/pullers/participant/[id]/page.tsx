import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Shell } from "@/components/shell";
import { currentIdentity } from "@/server/identity";
import { participantPuller } from "@/server/pullers";
import { uuidSchema } from "@/contracts/foundation";
export const dynamic = "force-dynamic";
// An unclaimed/walk-in record gets an event-only identity card; names never become an automatic account claim.
export default async function Participant({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const id = (await params).id;
  if (!uuidSchema.safeParse(id).success) notFound();
  const actor = await currentIdentity(),
    person = await participantPuller(id, actor);
  if (!person) notFound();
  if (person.profile_id) redirect(`/pullers/${person.profile_id}`);
  return (
    <Shell actor={actor} title={person.display_name}>
      <section className="card narrow event-puller-summary">
        <span className="tag">Tournament participant</span>
        <h2>{person.display_name}</h2>
        <p>
          Registered for {person.tournament_name}. This event record has no
          linked public puller profile.
        </p>
        <p className="muted">
          Walk-in records and private accounts keep their separate identities. A
          name match does not establish ownership.
        </p>
        <Link
          className="button primary"
          href={
            person.public_event
              ? `/t/${person.tournament_id}`
              : `/tournaments/${person.tournament_id}`
          }
        >
          View tournament
        </Link>
      </section>
    </Shell>
  );
}
