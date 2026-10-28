import { PublicTournamentPage } from "@/server/public-tournament-page";
export const dynamic = "force-dynamic";
// Stable public event IDs survive title changes and printed-link reuse.
export default async function Event({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  return (
    <PublicTournamentPage
      id={id}
      requestedView={typeof query.view === "string" ? query.view : undefined}
    />
  );
}
