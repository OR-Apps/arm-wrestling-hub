import { notFound } from "next/navigation";
import { Shell } from "@/components/shell";
import { PromoterEditor } from "@/components/promoter-editor";
import { requireIdentity, withIdentity } from "@/server/identity";
import { promoterDirectory } from "@/server/promoters";
import { uuidSchema } from "@/contracts/foundation";
export const dynamic = "force-dynamic";
// Only current promoter owners/admins and platform administrators edit public profile fields.
export default async function EditPromoter({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const actor = await requireIdentity(),
    parsed = uuidSchema.safeParse((await params).id);
  if (!parsed.success) notFound();
  const org = await withIdentity(
    actor,
    "Promoter profile editor",
    async (client) =>
      (
        await client.query(
          "select id,name from app.organizations where id=$1 and private.can_create_tournament(id)",
          [parsed.data],
        )
      ).rows[0],
  );
  if (!org) notFound();
  const profile = (await promoterDirectory(actor)).find(
    (p) => p.organization_id === org.id,
  );
  return (
    <Shell
      actor={actor}
      title={`Edit ${org.name}`}
      eyebrow="PUBLIC PROMOTER PROFILE"
    >
      <section className="card narrow">
        <h2>Make your promoter profile yours.</h2>
        <p className="muted">
          Add a public description, location and social links. Account email and
          phone stay private.
        </p>
        <PromoterEditor
          id={org.id}
          profile={profile}
          administrator={actor.is_platform_admin}
        />
      </section>
    </Shell>
  );
}
