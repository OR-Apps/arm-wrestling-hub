import Link from "next/link";
import {
  LayoutDashboard,
  UsersRound,
  ShieldCheck,
  UserRound,
  Trophy,
  ArrowUpRight,
  Map,
  Swords,
} from "lucide-react";
import type { ReactNode } from "react";
import type { Identity } from "@/server/identity";
import { ThemeToggle, SignOutButton } from "./forms";
import { WorkspaceNavLink } from "./workspace-nav-link";
import project from "../../package.json";
import {
  alphaWorkspaces,
  hiddenWorkspaces,
  managerMode,
  operatorKey,
} from "@/server/workspace-navigation";
import { changeManagerMode } from "@/server/navigation-actions";

// Named destinations preserve the legacy operational areas while each event remains selected in its URL.
export async function Shell({
  actor,
  title,
  eyebrow,
  tournamentEditor = false,
  children,
}: {
  actor?: Identity | null;
  title: string;
  eyebrow?: string;
  tournamentEditor?: boolean;
  children: ReactNode;
}) {
  const [hidden, managing] = await Promise.all([
    // Keep sign-in and recovery reachable during an outage, without revealing hidden alpha links.
    hiddenWorkspaces().catch(
      () => new Set<string>(alphaWorkspaces.map((item) => item.path)),
    ),
    managerMode(actor),
  ]);
  const destinations = actor
    ? [
        { href: "/dashboard", label: "Overview", icon: LayoutDashboard },
        { href: "/tournaments", label: "Tournaments", icon: Trophy },
        { href: "/organizations", label: "Promoters", icon: UsersRound },
        { href: "/pullers", label: "Pullers", icon: UserRound },
        { href: "/challenges", label: "Challenges", icon: Swords },
        { href: "/roadmap", label: "Roadmap", icon: Map },
        { href: "/profile", label: "My profile", icon: UserRound },
        ...(actor.is_platform_admin
          ? [
              { href: "/admin", label: "Administration", icon: ShieldCheck },
              { href: "/users", label: "Users & roles", icon: UsersRound },
            ]
          : []),
      ]
    : [
        { href: "/", label: "Welcome", icon: Trophy },
        { href: "/tournaments", label: "Tournaments", icon: Trophy },
        { href: "/organizations", label: "Promoters", icon: UsersRound },
        { href: "/pullers", label: "Pullers", icon: UserRound },
        { href: "/roadmap", label: "Roadmap", icon: Map },
        { href: "/sign-in", label: "Sign in", icon: UserRound },
        { href: "/sign-up", label: "Create account", icon: UsersRound },
      ];
  const links = destinations.filter((item) => !hidden.has(item.href));
  return (
    <div className="app-shell" data-manager-mode={managing}>
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <aside className="sidebar">
        <Link href={actor ? "/dashboard" : "/"} className="brand">
          <span className="brand-mark">AW</span>
          <span>
            Arm Wrestling Hub<small>Built for tournament day.</small>
          </span>
        </Link>
        <div className="workspace-card">
          <span className="workspace-icon">
            <Trophy size={20} />
          </span>
          <div>
            Your tournament journey
            <small>
              {actor?.is_platform_admin
                ? "Platform administrator"
                : actor
                  ? "Athlete & promoter workspace"
                  : "Every pull. One place."}
            </small>
          </div>
        </div>
        <p className="nav-caption">WORKSPACE</p>
        <nav aria-label="Main navigation">
          {links.map((link) => (
            <WorkspaceNavLink key={link.href} href={link.href}>
              <link.icon size={18} aria-hidden="true" />
              <span>{link.label}</span>
            </WorkspaceNavLink>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <p>
            One account.
            <br />
            Every tournament.
          </p>
          <small>{actor?.display_name || "Welcome to the community"}</small>
          {actor && <SignOutButton />}
        </div>
      </aside>
      <div className="main-column">
        <header className="topbar">
          <div className="mobile-brand">
            <span className="brand-mark">AW</span>Arm Wrestling Hub
          </div>
          <span className="desktop-breadcrumb">
            Workspace <span>›</span> {title}
          </span>
          <div className="topbar-actions">
            <span className="version-badge">v{project.version}</span>
            <ThemeToggle />
          </div>
        </header>
        {actor && (
          <div className="manager-bar">
            <form
              action={changeManagerMode.bind(
                null,
                operatorKey(actor),
                !managing,
                tournamentEditor,
              )}
            >
              <button
                type="submit"
                role="switch"
                aria-checked={managing}
                className="button day-mode-switch"
              >
                <span className="day-switch-track" aria-hidden="true" />
                Tournament manager mode
              </button>
            </form>
            {managing && (
              <>
                <Link className="button quiet" href="/tournaments?scope=manage">
                  Staff tournaments
                </Link>
                <span className="muted">{actor.display_name}</span>
                <SignOutButton />
              </>
            )}
          </div>
        )}
        <main id="main">
          <div className="page-heading">
            <div>
              {eyebrow && <p className="eyebrow">{eyebrow}</p>}
              <h1>{title}</h1>
            </div>
            {!actor && (
              <Link href="/sign-up" className="button quiet">
                Join the community <ArrowUpRight size={16} />
              </Link>
            )}
          </div>
          {children}
        </main>
        <footer>
          Arm Wrestling Hub{" "}
          <span>Tournament registration & competition management</span>
        </footer>
      </div>
      <nav className="mobile-navigation" aria-label="Mobile navigation">
        {links.map((link) => (
          <WorkspaceNavLink href={link.href} key={link.href}>
            <link.icon size={19} aria-hidden="true" />
            <small>{link.label}</small>
          </WorkspaceNavLink>
        ))}
      </nav>
    </div>
  );
}
