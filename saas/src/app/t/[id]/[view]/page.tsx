import { notFound } from "next/navigation";
import { PublicTournamentPage } from "@/server/public-tournament-page";
export const dynamic = "force-dynamic";
// Registration/live/results links share the same publication and privacy rules.
export default async function EventView({
  params,
}: {
  params: Promise<{ id: string; view: string }>;
}) {
  const { id, view } = await params;
  if (!["register", "live", "display", "results", "bracket"].includes(view))
    notFound();
  return <PublicTournamentPage id={id} view={view} />;
}
