import Link from "next/link";
import { Shell } from "@/components/shell";
import { ActionForm } from "@/components/forms";
import { PromoterDirectory } from "@/components/promoter-directory";
import { currentIdentity, withIdentity } from "@/server/identity";
import { promoterDirectory } from "@/server/promoters";
import { followEmailsEnabled } from "@/server/product-features";
import { PullerAffiliations } from "@/components/puller-affiliations";
import { myAffiliations } from "@/server/pullers";
export const dynamic = "force-dynamic";

// Public discovery and private applications/workspaces share a destination without exposing tenant membership data.
export default async function Promoters() {
  const actor = await currentIdentity(),
    profiles = await promoterDirectory(actor);
  const data = actor
    ? await withIdentity(
        actor,
        "Promoter workspaces and applications",
        async (client) => ({
          organizations: (
            await client.query(
              "select id,name,status from app.organizations where private.can_create_tournament(id) order by created_at desc limit 100",
            )
          ).rows,
          applications: (
            await client.query(
              "select id,organization_name,status from app.promoter_applications order by created_at desc limit 100",
            )
          ).rows,
        }),
      )
    : null;
  return (
    <Shell actor={actor} title="Promoters" eyebrow="EXPLORE THE COMMUNITY">
      <div className="stack">
        <PromoterDirectory
          initial={profiles}
          signedIn={!!actor}
          followsEnabled={await followEmailsEnabled()}
        />
        {actor && (
          <PullerAffiliations
            items={await myAffiliations(actor)}
            choices={profiles.filter((p) => p.listed && !p.is_sample)}
            administrator={actor.is_platform_admin}
          />
        )}
        {!!data?.organizations.length && (
          <section className="workspace-section">
            <h2>Promoter workspaces</h2>
            <p className="muted">Manage your events and public profile.</p>
            <div className="grid two">
              {data.organizations
                .slice(0, actor?.is_platform_admin ? 4 : 100)
                .map((org) => (
                  <section className="card" key={org.id}>
                    <span className="tag">{org.status}</span>
                    <h3>{org.name}</h3>
                    <div className="toolbar">
                      <Link
                        className="button"
                        href={`/tournaments?scope=manage&promoter=${org.id}`}
                      >
                        View tournaments
                      </Link>
                      <Link
                        className="button"
                        href={`/organizations/${org.id}/profile`}
                      >
                        {profiles.some((p) => p.organization_id === org.id)
                          ? "Edit public profile"
                          : "Create public profile"}
                      </Link>
                    </div>
                  </section>
                ))}
            </div>
          </section>
        )}
        <section id="promoter-application" className="card promoter-apply">
          <div>
            <span className="tag">BRING YOUR COMMUNITY</span>
            <h2>Your events deserve a home.</h2>
            <p className="muted">
              Create a promoter workspace to run tournaments, grow a following
              and keep your community connected.
            </p>
          </div>
          {actor ? (
            <ActionForm
              endpoint="/api/v1/promoter-applications"
              fields={[
                {
                  name: "organizationName",
                  label: "Promoter name",
                  minLength: 2,
                  maxLength: 150,
                },
                {
                  name: "description",
                  label: "Tell us about your events",
                  type: "textarea",
                  minLength: 10,
                  maxLength: 2000,
                },
              ]}
              label="Submit application"
              refresh
            />
          ) : (
            <Link
              className="button primary"
              href="/sign-in?next=/organizations"
            >
              Sign in to apply
            </Link>
          )}
        </section>
        {!!data?.applications.length && (
          <section className="card">
            <h2>Applications</h2>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Promoter</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {data.applications.map((item) => (
                    <tr key={item.id}>
                      <td>{item.organization_name}</td>
                      <td>
                        <span className="tag">{item.status}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </div>
    </Shell>
  );
}
