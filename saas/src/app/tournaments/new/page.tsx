import Link from "next/link";
import { Shell } from "@/components/shell";
import { TournamentCreation } from "@/components/tournament-forms";
import { requireIdentity } from "@/server/identity";
import { creatablePromoters } from "@/server/tournament-store";
export const dynamic = "force-dynamic";
// The server supplies only promoters for which this effective identity can create an event.
export default async function NewTournament({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const actor = await requireIdentity(),
    promoters = await creatablePromoters(actor),
    query = await searchParams;
  const selected =
    typeof query.promoter === "string" &&
    promoters.some((p) => p.id === query.promoter)
      ? query.promoter
      : undefined;
  return (
    <Shell
      tournamentEditor
      actor={actor}
      title="Create tournament"
      eyebrow="PROMOTER WORKSPACE"
    >
      {promoters.length ? (
        <TournamentCreation
          promoters={promoters}
          zones={["UTC", ...Intl.supportedValuesOf("timeZone")]}
          administrator={actor.is_platform_admin}
          selectedPromoter={selected}
        />
      ) : (
        <section className="card">
          <h2>A promoter role is required</h2>
          <p>
            Promoter owners, promoter admins and platform administrators can
            create tournaments.
          </p>
          <Link className="button" href="/organizations">
            Open promoters
          </Link>
        </section>
      )}
    </Shell>
  );
}
