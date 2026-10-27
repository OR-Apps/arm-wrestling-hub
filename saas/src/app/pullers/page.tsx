import Link from "next/link";
import { Shell } from "@/components/shell";
import { SampleCatalog } from "@/components/sample-catalog";
import { currentIdentity } from "@/server/identity";
import { sampleCatalog } from "@/server/sample-catalog";
export const dynamic = "force-dynamic";
// No source athlete ID is treated as an account claim or verified competitor history.
export default async function Pullers({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; page?: string }>;
}) {
  const query = await searchParams,
    q = (typeof query.q === "string" ? query.q : "").slice(0, 100),
    number = Number(query.page),
    page =
      Number.isSafeInteger(number) && number > 0 ? Math.min(number, 1000) : 1;
  const data = await sampleCatalog("pullers", q, page);
  return (
    <Shell
      actor={await currentIdentity()}
      title="Pullers"
      eyebrow="THE ARM WRESTLING COMMUNITY"
    >
      <div className="stack">
        <SampleCatalog kind="pullers" {...data} query={q} />
        <Link className="back-link" href="/events">
          Browse sample event summaries →
        </Link>
      </div>
    </Shell>
  );
}
