import { Shell } from "@/components/shell";
import { ChallengeInbox } from "@/components/challenges";
import { requireIdentity } from "@/server/identity";
import { myPuller, myChallenges } from "@/server/pullers";
export const dynamic = "force-dynamic";
// Requests are scoped to the effective signed-in puller, including audited support identities.
export default async function Challenges() {
  const actor = await requireIdentity(),
    [me, items] = await Promise.all([myPuller(actor), myChallenges(actor)]);
  return (
    <Shell actor={actor} title="Supermatch challenges">
      <ChallengeInbox me={me} items={items} />
    </Shell>
  );
}
