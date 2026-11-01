import { redirect } from "next/navigation";
import { Shell } from "@/components/shell";
import { ClubDirectory } from "@/components/club-directory";
import { currentIdentity } from "@/server/identity";
import { myClubs } from "@/server/clubs";
export const dynamic = "force-dynamic";

// Public visitors browse Discover; account-specific membership history is never included in that response.
export default async function Clubs() {
  const actor = await currentIdentity();
  if (!actor || actor.status !== "active") redirect("/sign-in?next=%2Fclubs");
  const [mine, managed] = await Promise.all([
    myClubs(actor),
    myClubs(actor, true),
  ]);
  return (
    <Shell actor={actor} title="My clubs" eyebrow="YOUR PULLING COMMUNITY">
      <ClubDirectory mine={mine} managed={managed} />
    </Shell>
  );
}
