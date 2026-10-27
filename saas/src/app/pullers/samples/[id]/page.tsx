import Link from "next/link";
import { notFound } from "next/navigation";
import { Shell } from "@/components/shell";
import { withActor } from "@/server/database";
import { currentIdentity } from "@/server/identity";
import { uuidSchema } from "@/contracts/foundation";
export const dynamic = "force-dynamic";
// Reference identities are never claimed by an account or linked to tournaments by name.
export default async function SamplePuller({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const id = (await params).id;
  if (!uuidSchema.safeParse(id).success) notFound();
  const p = await withActor(
    null,
    null,
    async (c) =>
      (
        await c.query(
          "select id,display_name,reported_appearances from app.sample_pullers where id=$1",
          [id],
        )
      ).rows[0],
  );
  if (!p) notFound();
  return (
    <Shell actor={await currentIdentity()} title={p.display_name}>
      <section className="card narrow event-puller-summary">
        <span className="tag">Sample puller</span>
        <h2>{p.display_name}</h2>
        <p>
          {p.reported_appearances} reported event appearances in the supplied
          reference data.
        </p>
        <p className="notice">
          This is a sample reference record. No account, photograph, social
          links, event history or results have been verified for this identity.
        </p>
        <Link className="button" href="/pullers?view=samples">
          Back to sample pullers
        </Link>
      </section>
    </Shell>
  );
}
