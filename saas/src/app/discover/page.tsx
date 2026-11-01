import { Shell } from "@/components/shell";
import { DiscoveryExperience } from "@/components/discovery-experience";
import { currentIdentity } from "@/server/identity";
import { discoverClubs } from "@/server/clubs";
import { discoverySearchSchema } from "@/contracts/clubs";
export const dynamic = "force-dynamic";

// Initial discovery is public and worldwide. A visitor's location is requested only by an explicit client action.
export default async function Discover() {
  const query = discoverySearchSchema.parse({
    kind: "club",
    text: "",
    center: null,
    bounds: null,
    radiusKm: null,
  });
  const [actor, results] = await Promise.all([
    currentIdentity(),
    discoverClubs(query),
  ]);
  return (
    <Shell actor={actor} title="Discover clubs" layout="discovery">
      <DiscoveryExperience
        initial={results}
        initialQuery={query}
        signedIn={!!actor && actor.status === "active"}
      />
    </Shell>
  );
}
