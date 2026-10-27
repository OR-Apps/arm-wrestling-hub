import { Shell } from "@/components/shell";
import { RoadmapBoard } from "@/components/roadmap-board";
import { currentIdentity } from "@/server/identity";
import { readRoadmap } from "@/server/roadmap";
export const dynamic = "force-dynamic";
// Public status browsing is separate from protected administrator editing controls.
export default async function Roadmap({
  searchParams,
}: {
  searchParams: Promise<{ feature?: string }>;
}) {
  const actor = await currentIdentity(),
    data = await readRoadmap(actor),
    feature = (await searchParams).feature;
  return (
    <Shell actor={actor} title="Roadmap" eyebrow="DONE · DOING · NEXT">
      <RoadmapBoard
        {...data}
        administrator={!!actor?.is_platform_admin && !actor.support}
        selectedKey={
          typeof feature === "string" && /^[a-z0-9-]{2,100}$/.test(feature)
            ? feature
            : undefined
        }
      />
    </Shell>
  );
}
