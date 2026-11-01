import { notFound, redirect } from "next/navigation";
import { Shell } from "@/components/shell";
import { ClubEditor } from "@/components/club-editor";
import { currentIdentity } from "@/server/identity";
import { clubDetail } from "@/server/clubs";
import { uuidSchema } from "@/contracts/foundation";
import countries from "@/../data/phone-countries.json";
export const dynamic = "force-dynamic";

// A guessed edit URL cannot expose a private venue; recovery of archived clubs happens through the owner controls.
export default async function EditClub({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!uuidSchema.safeParse(id).success) notFound();
  const actor = await currentIdentity();
  if (!actor || actor.status !== "active")
    redirect(`/sign-in?next=${encodeURIComponent(`/clubs/${id}/edit`)}`);
  const detail = await clubDetail(id, actor);
  if (!detail?.permissions.manage) notFound();
  if (detail.club.status === "archived") redirect(`/clubs/${id}`);
  return (
    <Shell actor={actor} title="Edit club">
      <ClubEditor
        initial={detail}
        countries={countries}
        timeZones={["UTC", ...Intl.supportedValuesOf("timeZone")]}
      />
    </Shell>
  );
}
