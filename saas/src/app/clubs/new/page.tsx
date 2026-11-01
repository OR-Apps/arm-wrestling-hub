import { redirect } from "next/navigation";
import { Shell } from "@/components/shell";
import { ClubEditor } from "@/components/club-editor";
import { currentIdentity } from "@/server/identity";
import countries from "@/../data/phone-countries.json";
export const dynamic = "force-dynamic";

// Any active, verified account can publish a club; country/time-zone labels are deterministic across hydration.
export default async function NewClub() {
  const actor = await currentIdentity();
  if (!actor || actor.status !== "active")
    redirect("/sign-in?next=%2Fclubs%2Fnew");
  return (
    <Shell
      actor={actor}
      title="Create a club"
      eyebrow="GIVE YOUR COMMUNITY A HOME"
    >
      <ClubEditor
        countries={countries}
        timeZones={["UTC", ...Intl.supportedValuesOf("timeZone")]}
      />
    </Shell>
  );
}
