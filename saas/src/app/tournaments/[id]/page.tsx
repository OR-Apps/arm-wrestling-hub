import { notFound } from "next/navigation";
import { Shell } from "@/components/shell";
import { TournamentWorkspace } from "@/components/tournament-workspace";
import { requireIdentity } from "@/server/identity";
import { eventSnapshot } from "@/server/tournament-store";
import { uuidSchema } from "@/contracts/foundation";
import { HttpError } from "@/server/http-errors";
export const dynamic = "force-dynamic";
// A URL selects this event only; there is no shared/global active tournament.
export default async function Workspace({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const actor = await requireIdentity(),
    id = uuidSchema.safeParse((await params).id),
    query = await searchParams;
  if (!id.success) notFound();
  const snapshot = await eventSnapshot(id.data, actor).catch((error) => {
    if (error instanceof HttpError && error.status === 404) notFound();
    throw error;
  });
  return (
    <Shell
      tournamentEditor={!!snapshot.permissions.length}
      actor={actor}
      title={snapshot.tournament.name}
      eyebrow="TOURNAMENT WORKSPACE"
    >
      <TournamentWorkspace
        initial={snapshot}
        publicView={!snapshot.permissions.length}
        actorId={actor.id}
        actorName={actor.display_name}
        zones={["UTC", ...Intl.supportedValuesOf("timeZone")]}
        initialView={typeof query.view === "string" ? query.view : "overview"}
      />
    </Shell>
  );
}
