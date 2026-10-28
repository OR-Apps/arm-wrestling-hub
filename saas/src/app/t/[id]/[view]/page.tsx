import { notFound } from "next/navigation";
import { PublicTournamentPage } from "@/server/public-tournament-page";
export const dynamic = "force-dynamic";
// Registration/live/results links share the same publication and privacy rules.
export default async function EventView({
  params,
  searchParams,
}: {
  params: Promise<{ id: string; view: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ id, view }, query] = await Promise.all([params, searchParams]);
  if (
    !["register", "live", "display", "results", "bracket", "entrants"].includes(
      view,
    )
  )
    notFound();
  return (
    <PublicTournamentPage
      id={id}
      view={view}
      requestedView={typeof query.view === "string" ? query.view : undefined}
    />
  );
}
