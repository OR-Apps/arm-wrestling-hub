import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Trophy, ShieldCheck, UsersRound } from "lucide-react";
import { Shell } from "@/components/shell";
import { ActionForm, SocialButtons, type Field } from "@/components/forms";
import { configuration, isConfigured } from "@/server/config";
import {
  currentIdentity,
  requireIdentity,
  withIdentity,
} from "@/server/identity";
import { rows } from "@/server/database";
import { authDestination } from "@/contracts/foundation";
import { organizations as organizationTable } from "@/db/schema";
import { orm } from "@/server/database";
import { PullerEditor } from "@/components/puller-editor";
import { PullerAffiliations } from "@/components/puller-affiliations";
import { myPuller, myAffiliations } from "@/server/pullers";
import { promoterDirectory } from "@/server/promoters";
import { phoneCountries } from "@/domain/contact-phone";
import { ownBirthDate } from "@/server/private-profile";
import {
  alphaWorkspaces,
  hiddenWorkspaces,
  managerMode,
  operatorKey,
} from "@/server/workspace-navigation";
import { WorkspaceVisibility } from "@/components/workspace-visibility";

export const dynamic = "force-dynamic";
const birthDateField: Field = {
  name: "birthDate",
  label: "Birth date (optional, private)",
  type: "birth-date",
  required: false,
  hint: "You can add, change or clear this in My profile. It is never shown on your public puller profile.",
};
const email: Field = {
  name: "email",
  label: "Email address",
  type: "email",
  autoComplete: "email",
};
const password: Field = {
  name: "password",
  label: "Password",
  type: "password",
  autoComplete: "current-password",
  maxLength: 128,
};
const newPassword: Field = {
  ...password,
  autoComplete: "new-password",
  minLength: 12,
  hint: "Use at least 12 characters.",
};
const confirmation: Field = {
  name: "confirmPassword",
  label: "Confirm password",
  type: "password",
  autoComplete: "new-password",
  minLength: 12,
  maxLength: 128,
};
const displayName: Field = {
  name: "displayName",
  label: "Display name",
  autoComplete: "nickname",
  maxLength: 100,
};
const cell: Field = {
  name: "cellNumber",
  label: "Cell phone number",
  type: "phone",
  required: false,
  hint: "Optional private contact information. Choose your country code, then enter your number. You can add it later.",
};

// Small foundation screens share layout and validation components instead of duplicating account logic.
export default async function Screen({
  params,
  searchParams,
}: {
  params: Promise<{ screen: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const screen = (await params).screen;
  const query = await searchParams,
    returnPath = authDestination(
      typeof query.next === "string" ? query.next : null,
    ),
    returnQuery =
      returnPath === "/dashboard"
        ? ""
        : `?next=${encodeURIComponent(returnPath)}`;
  if (
    ![
      "sign-in",
      "sign-up",
      "forgot-password",
      "reset-password",
      "dashboard",
      "profile",
      "organizations",
      "admin",
    ].includes(screen)
  )
    notFound();
  if (!isConfigured())
    return (
      <Shell title="Getting ready">
        <section className="card narrow">
          <h2>Your workspace is being prepared.</h2>
          <p className="muted">
            Account services are awaiting configuration. Please check back
            shortly.
          </p>
        </section>
      </Shell>
    );
  if (["sign-in", "sign-up", "forgot-password"].includes(screen)) {
    const actor = await currentIdentity();
    if (actor) redirect(returnPath);
    const signup = screen === "sign-up",
      recovery = screen === "forgot-password";
    const title = signup
      ? "Create your account"
      : recovery
        ? "Reset your password"
        : "Welcome back";
    return (
      <Shell title={title}>
        <div className="auth-grid">
          <section className="auth-copy">
            <p className="eyebrow">ONE ACCOUNT. EVERY TOURNAMENT.</p>
            <h2>
              Your next match
              <br />
              starts here.
            </h2>
            <p>
              Join your community and keep your tournament journey together.
            </p>
            {[
              {
                icon: Trophy,
                title: "Follow the competition",
                text: "A shared home for independent promoters and athletes.",
              },
              {
                icon: UsersRound,
                title: "Your identity, everywhere",
                text: "One account, with private contact details.",
              },
              {
                icon: ShieldCheck,
                title: "Clear roles. Safe access.",
                text: "Dedicated workspaces for promoters and administrators.",
              },
            ].map((item) => (
              <div className="benefit" key={item.title}>
                <span>
                  <item.icon size={18} />
                </span>
                <div>
                  <strong>{item.title}</strong>
                  <p>{item.text}</p>
                </div>
              </div>
            ))}
          </section>
          <section className="card auth-card">
            <h2>{title}</h2>
            <p>
              {recovery
                ? "We’ll email a secure link so you can choose a new password."
                : "Choose a social account or continue with your email."}
            </p>
            {!recovery && (
              <>
                <SocialButtons
                  nextDestination={returnPath}
                  enabled={configuration()
                    .AUTH_PROVIDERS.split(",")
                    .filter(Boolean)}
                />
                <div className="divider">
                  {signup ? "OR REGISTER WITH EMAIL" : "OR SIGN IN WITH EMAIL"}
                </div>
              </>
            )}
            <ActionForm
              endpoint={`/api/v1/auth/${signup ? "sign-up" : recovery ? "recover" : "sign-in"}`}
              fields={
                signup
                  ? [
                      displayName,
                      {
                        name: "nickname",
                        label: "Nickname / tag name",
                        required: false,
                        maxLength: 60,
                      },
                      {
                        name: "state",
                        label: "State / region",
                        required: false,
                        maxLength: 80,
                        autoComplete: "address-level1",
                      },
                      {
                        name: "country",
                        label: "Profile country",
                        value: "US",
                        options: phoneCountries.map((item) => ({
                          value: item.code,
                          label: item.name,
                        })),
                        autoComplete: "country",
                      },
                      email,
                      birthDateField,
                      cell,
                      newPassword,
                      confirmation,
                    ]
                  : recovery
                    ? [email]
                    : [email, password]
              }
              label={
                signup
                  ? "Create account →"
                  : recovery
                    ? "Email reset link"
                    : "Sign in →"
              }
              fixed={returnPath === "/dashboard" ? {} : { next: returnPath }}
            />
            {signup && (
              <p className="muted">
                Your puller profile is public. Your email and cell number stay
                private. Sign in with your email and password; email
                confirmation is currently not required.
              </p>
            )}
            <div className="auth-links">
              {signup ? (
                <>
                  Already have an account?{" "}
                  <Link className="text-link" href={`/sign-in${returnQuery}`}>
                    Sign in
                  </Link>
                </>
              ) : (
                <>
                  <Link className="text-link" href={`/sign-up${returnQuery}`}>
                    Create an account
                  </Link>{" "}
                  ·{" "}
                  <Link className="text-link" href="/forgot-password">
                    Forgot password?
                  </Link>
                </>
              )}
            </div>
          </section>
        </div>
      </Shell>
    );
  }
  const actor = await requireIdentity();
  if (screen === "dashboard" && (await managerMode(actor)))
    redirect("/tournaments?scope=manage");
  if (screen === "reset-password")
    return (
      <Shell actor={actor} title="Choose a new password">
        <section className="card narrow">
          <ActionForm
            endpoint="/api/v1/auth/password"
            fields={[newPassword, confirmation]}
            label="Save new password"
          />
        </section>
      </Shell>
    );
  if (screen === "profile") {
    const [puller, affiliations, promoters, birthDate] = await Promise.all([
      myPuller(actor),
      myAffiliations(actor),
      promoterDirectory(actor),
      ownBirthDate(actor),
    ]);
    const contacts = await withIdentity(actor, null, (client) =>
      rows<{ cell_number: string }>(
        client,
        "select cell_number from app.user_private_contacts where user_id=$1",
        [actor.id],
      ),
    );
    return (
      <Shell actor={actor} title="My profile" eyebrow="YOUR ACCOUNT">
        <div className="stack">
          <PullerEditor profile={puller} />
          <PullerAffiliations
            items={affiliations}
            choices={promoters.filter((p) => p.listed && !p.is_sample)}
            administrator={actor.is_platform_admin}
          />
          <section className="card narrow">
            <h2>Private account details</h2>
            <p className="muted">
              Signed in as {actor.email}. Your cell number is private contact
              information. Your birth date is private and can be changed here at
              any time. Changes prefill new registrations; existing tournament
              records keep their recorded date.
            </p>
            <ActionForm
              endpoint="/api/v1/profile"
              fields={[
                { ...displayName, value: actor.display_name },
                { ...cell, value: contacts[0]?.cell_number ?? "" },
                ...(!actor.support
                  ? [{ ...birthDateField, value: birthDate }]
                  : []),
              ]}
              label="Save profile"
            />
          </section>
        </div>
      </Shell>
    );
  }
  const reason = actor.is_platform_admin
    ? "Platform administrator workspace overview"
    : null;
  const data = await withIdentity(actor, reason, async (client) => {
    if (actor.is_platform_admin)
      await client.query(
        "insert into app.audit_events(actor_id,action,reason) values($1,'platform.workspace.read',$2)",
        [actor.id, reason],
      );
    const organizations = await orm(client).select().from(organizationTable);
    const applications = await rows<{
      id: string;
      organization_name: string;
      description: string;
      status: string;
      created_at: string;
    }>(
      client,
      "select id,organization_name,description,status,created_at from app.promoter_applications order by created_at desc limit 100",
    );
    return { organizations, applications };
  });
  if (screen === "dashboard")
    return (
      <Shell
        actor={actor}
        title={`Welcome, ${actor.display_name}.`}
        eyebrow="YOUR WORKSPACE"
      >
        <section className="hero">
          <span className="tag">
            {actor.is_platform_admin
              ? "Platform administrator"
              : "Athlete account"}
          </span>
          <h2 style={{ marginTop: 18 }}>Ready for what’s next.</h2>
          <p>
            Create your next tournament, register for an event, or manage
            tournament day from your workspace.
          </p>
          <div className="hero-actions">
            <Link className="button primary" href="/tournaments">
              Open tournaments →
            </Link>
            <Link className="button primary" href="/organizations">
              Open promoters →
            </Link>
            <Link className="button" href="/profile">
              Complete your profile
            </Link>
            {actor.is_platform_admin && (
              <Link className="button" href="/admin">
                Administration
              </Link>
            )}
          </div>
        </section>
        <div className="grid">
          <section className="card">
            <Trophy className="stat-icon" />
            <small>YOUR PROMOTERS</small>
            <div className="stat">{data.organizations.length}</div>
            <p className="muted">
              {actor.is_platform_admin
                ? "Full platform access with audited actions."
                : "Workspaces available to your account."}
            </p>
          </section>
          <section className="card">
            <UsersRound className="stat-icon" />
            <small>PENDING APPLICATIONS</small>
            <div className="stat">
              {
                data.applications.filter((item) => item.status === "pending")
                  .length
              }
            </div>
            <p className="muted">
              {actor.is_platform_admin
                ? "Promoter requests awaiting a decision."
                : "Your requests awaiting review."}
            </p>
          </section>
          <section className="card">
            <ShieldCheck className="stat-icon" />
            <h2>Your contact stays private.</h2>
            <p className="muted">
              Your phone number is used for contact, while your email and
              password handle sign-in.
            </p>
          </section>
        </div>
      </Shell>
    );
  if (screen === "organizations")
    return (
      <Shell actor={actor} title="Promoters" eyebrow="PROMOTER WORKSPACES">
        <div className="stack">
          <div className="grid two">
            {data.organizations.map((org) => (
              <section className="card" key={org.id}>
                <span className="tag">{org.status}</span>
                <h2 style={{ marginTop: 18 }}>{org.name}</h2>
                <p className="muted">
                  Manage this promoter’s events, registration and tournament-day
                  operations.
                </p>
                <Link
                  className="button"
                  href={`/tournaments?scope=manage&promoter=${org.id}`}
                >
                  View tournaments
                </Link>
              </section>
            ))}
            {!data.organizations.length && (
              <section className="card">
                <h2>Your promoter journey starts here.</h2>
                <p className="muted">
                  Apply below to create a promoter workspace. An administrator
                  reviews each request.
                </p>
              </section>
            )}
          </div>
          <section className="card narrow">
            <h2>Apply to become a promoter</h2>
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
          </section>
          {data.applications.length > 0 && (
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
  if (!actor.is_platform_admin) notFound();
  const hidden = await hiddenWorkspaces().catch(() => null);
  const audits = await withIdentity(
    actor,
    "Platform administrator audit review",
    (client) =>
      rows<{
        id: string;
        action: string;
        reason: string;
        created_at: string;
        actor_name: string | null;
        real_actor_name: string | null;
        support_session_id: string | null;
      }>(client, "select * from private.audit_feed()"),
  );
  return (
    <Shell
      actor={actor}
      title="Platform administration"
      eyebrow="FULL-ACCESS ADMINISTRATOR"
    >
      <p className="notice">
        Administrative reads and changes are recorded. Promoter suspension
        immediately removes ordinary staff access.
      </p>
      <div className="stack">
        <section className="card stack">
          <h2>Workspace navigation</h2>
          <p>
            Choose which alpha workspaces appear in the desktop and mobile menus
            site-wide. Direct links keep working.
          </p>
          {hidden ? (
            alphaWorkspaces.map(({ path, label }) => (
              <WorkspaceVisibility
                key={path}
                path={path}
                label={label}
                operator={operatorKey(actor)}
                visible={!hidden.has(path)}
              />
            ))
          ) : (
            <p role="status">
              Navigation settings are unavailable. Reload to try again.
            </p>
          )}
        </section>
        <section className="card">
          <h2>Promoter applications</h2>
          {data.applications
            .filter((item) => item.status === "pending")
            .map((item) => (
              <article className="review-actions" key={item.id}>
                <h3>{item.organization_name}</h3>
                <p className="muted">{item.description}</p>
                <div className="grid two">
                  <ActionForm
                    endpoint={`/api/v1/promoter-applications/${item.id}/review`}
                    fields={[
                      {
                        name: "reason",
                        label: "Approval reason",
                        minLength: 8,
                        maxLength: 500,
                      },
                    ]}
                    fixed={{ approve: true }}
                    label="Approve promoter"
                    refresh
                  />
                  <ActionForm
                    endpoint={`/api/v1/promoter-applications/${item.id}/review`}
                    fields={[
                      {
                        name: "reason",
                        label: "Decline reason",
                        minLength: 8,
                        maxLength: 500,
                      },
                    ]}
                    fixed={{ approve: false }}
                    label="Decline application"
                    refresh
                  />
                </div>
              </article>
            ))}
          {!data.applications.some((item) => item.status === "pending") && (
            <p className="empty">No pending applications.</p>
          )}
        </section>
        <div className="grid two">
          {data.organizations.map((org) => (
            <section className="card" key={org.id}>
              <h2>{org.name}</h2>
              <ActionForm
                endpoint={`/api/v1/organizations/${org.id}`}
                fields={[
                  {
                    name: "name",
                    label: "Promoter name",
                    value: org.name,
                    minLength: 2,
                    maxLength: 150,
                  },
                  {
                    name: "status",
                    label: "Promoter status",
                    value: org.status,
                    options: ["active", "suspended"],
                  },
                  {
                    name: "reason",
                    label: "Reason for change",
                    minLength: 8,
                    maxLength: 500,
                  },
                ]}
                label="Save promoter"
                refresh
              />
            </section>
          ))}
        </div>
        <section className="card">
          <h2>Recent audit history</h2>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Action</th>
                  <th>Accountable user</th>
                  <th>Reason</th>
                  <th>Time (UTC)</th>
                </tr>
              </thead>
              <tbody>
                {audits.map((item) => (
                  <tr key={item.id}>
                    <td>{item.action}</td>
                    <td>
                      {item.real_actor_name || item.actor_name || "System"}
                      {item.support_session_id
                        ? ` acting as ${item.actor_name || "user"} (support)`
                        : ""}
                    </td>
                    <td>{item.reason || "Account action"}</td>
                    <td>
                      {new Date(item.created_at)
                        .toISOString()
                        .replace("T", " ")
                        .slice(0, 19)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </Shell>
  );
}
