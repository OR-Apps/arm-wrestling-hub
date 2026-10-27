import { PublicTournamentPage } from "@/server/public-tournament-page";
export const dynamic = "force-dynamic";
// Stable public event IDs survive title changes and printed-link reuse.
export default async function Event({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return <PublicTournamentPage id={(await params).id} />;
}
