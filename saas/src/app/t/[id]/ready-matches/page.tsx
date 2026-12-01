import { notFound } from "next/navigation";
import { ReadyMatchDisplay } from "@/components/ready-match-display";
import { uuidSchema } from "@/contracts/foundation";
import { HttpError } from "@/server/http-errors";
import { publicReadyBoard } from "@/server/tournament-store";

export const dynamic = "force-dynamic";
export const metadata = { title: "Upcoming & ready matches" };

// A direct URL lets the operator reopen this monitor independently of the control window.
export default async function ReadyMatchesPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const id = uuidSchema.safeParse((await params).id);
  if (!id.success) notFound();
  const initial = await publicReadyBoard(id.data).catch((error) => {
    if (error instanceof HttpError && error.status === 404) notFound();
    throw error;
  });
  return (
    <ReadyMatchDisplay
      key={id.data}
      initial={initial}
      endpoint={`/api/v1/public/tournaments/${id.data}/ready-matches`}
    />
  );
}
