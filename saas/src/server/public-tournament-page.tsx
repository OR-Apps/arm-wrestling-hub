import { notFound } from "next/navigation";
import { Shell } from "@/components/shell";
import { TournamentWorkspace } from "@/components/tournament-workspace";
import { currentIdentity } from "./identity";
import { eventSnapshot } from "./tournament-store";
import { uuidSchema } from "@/contracts/foundation";
import { HttpError } from "./http-errors";
// Public pages always use the whitelisted projection, even when the viewer is a signed-in administrator.
export async function PublicTournamentPage({
  id,
  view = "overview",
}: {
  id: string;
  view?: string;
}) {
  const actor = await currentIdentity(),
    parsed = uuidSchema.safeParse(id);
  if (!parsed.success) notFound();
  const snapshot = await eventSnapshot(parsed.data, actor, true).catch(
    (error) => {
      if (error instanceof HttpError && error.status === 404) notFound();
      throw error;
    },
  );
  return (
    <Shell
      actor={actor}
      title={snapshot.tournament.name}
      eyebrow="ARM WRESTLING TOURNAMENT"
    >
      <TournamentWorkspace
        initial={snapshot}
        publicView
        registrationPage={view === "register"}
        initialView={
          view === "live" || view === "display"
            ? "tables"
            : view === "results" || view === "bracket"
              ? "brackets"
              : "overview"
        }
        actorId={actor?.id}
        actorName={actor?.display_name}
      />
    </Shell>
  );
}
