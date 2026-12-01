import { notFound } from "next/navigation";
import { Shell } from "@/components/shell";
import { UserDirectory, type ManagedUser } from "@/components/user-directory";
import { requireIdentity, withIdentity } from "@/server/identity";
import { creatablePromoters } from "@/server/tournament-store";
export const dynamic = "force-dynamic";
// Directory reads and changes are audited; effective support identities never see the platform console.
export default async function Users() {
  const actor = await requireIdentity();
  if (!actor.is_platform_admin || actor.support) notFound();
  const result = await withIdentity(
    actor,
    "Platform administrator user directory",
    (client) =>
      client.query<ManagedUser>("select * from private.directory_v2($1,0)", [
        "",
      ]),
  );
  return (
    <Shell
      actor={actor}
      title="Users & roles"
      eyebrow="PLATFORM ADMINISTRATION"
    >
      <p className="notice">
        Manage activation, roles and password resets here. Sensitive changes and
        starting support require a recent sign-in; every support session records
        the real administrator.
      </p>
      <UserDirectory
        initial={result.rows}
        promoters={await creatablePromoters(actor)}
      />
    </Shell>
  );
}
