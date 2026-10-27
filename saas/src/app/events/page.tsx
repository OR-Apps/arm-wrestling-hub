import { Shell } from "@/components/shell";
import { SampleCatalog } from "@/components/sample-catalog";
import { currentIdentity } from "@/server/identity";
import { sampleCatalog } from "@/server/sample-catalog";
export const dynamic = "force-dynamic";
// Read-only sample IDs have no competition-command endpoints.
export default async function Events({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; page?: string }>;
}) {
  const query = await searchParams,
    q = (typeof query.q === "string" ? query.q : "").slice(0, 100),
    number = Number(query.page),
    page =
      Number.isSafeInteger(number) && number > 0 ? Math.min(number, 1000) : 1;
  const data = await sampleCatalog("events", q, page);
  return (
    <Shell
      actor={await currentIdentity()}
      title="Sample events"
      eyebrow="EVENT ARCHIVE"
    >
      <SampleCatalog kind="events" {...data} query={q} />
    </Shell>
  );
}
