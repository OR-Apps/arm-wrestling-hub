import { notFound } from "next/navigation";
import { Shell } from "@/components/shell";
import { ClubProfile } from "@/components/club-profile";
import { currentIdentity } from "@/server/identity";
import { clubDetail } from "@/server/clubs";
import { uuidSchema } from "@/contracts/foundation";
export const dynamic = "force-dynamic";

// SQL selects the current viewer's projection before anything reaches HTML or React props.
export default async function Club({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!uuidSchema.safeParse(id).success) notFound();
  const actor = await currentIdentity(),
    detail = await clubDetail(id, actor);
  if (!detail) notFound();
  return (
    <Shell actor={actor} title="Club profile">
      <ClubProfile
        initial={detail}
        signedIn={!!actor && actor.status === "active"}
        supportMode={!!actor?.support}
      />
    </Shell>
  );
}
