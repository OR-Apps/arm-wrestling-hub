import Link from "next/link";
import { ShieldCheck, UsersRound, Trophy } from "lucide-react";
import { Shell } from "@/components/shell";
import { currentIdentity } from "@/server/identity";
import { managerMode } from "@/server/workspace-navigation";
import { redirect } from "next/navigation";

// Public discovery leads to actual published events rather than invented sample tournament data.
export default async function Home() {
  const actor = await currentIdentity();
  if (await managerMode(actor)) redirect("/tournaments?scope=manage");
  return (
    <Shell
      actor={actor}
      title="Your community. Your competition."
      eyebrow="ARM WRESTLING HUB"
    >
      <section className="hero">
        <p className="eyebrow">ONE ACCOUNT. EVERY TOURNAMENT.</p>
        <h2>
          Your next match
          <br />
          starts here.
        </h2>
        <p>
          A home for athletes and the people who make tournament day happen.
          Create your account, register for an event and follow every round.
        </p>
        <div className="hero-actions">
          <Link className="button primary" href="/discover">
            Find a tournament →
          </Link>
          <Link className="button primary" href="/sign-up">
            Create your account →
          </Link>
          <Link className="button" href="/sign-in">
            Sign in
          </Link>
        </div>
      </section>
      <div className="grid">
        {[
          {
            title: "For athletes",
            text: "Register across classes and arms, then follow brackets and live results.",
            icon: UsersRound,
          },
          {
            title: "For promoters",
            text: "Apply for a promoter workspace with clear access boundaries.",
            icon: Trophy,
          },
          {
            title: "Built with care",
            text: "Individual accounts, server-checked permissions and private contact information.",
            icon: ShieldCheck,
          },
        ].map((item) => (
          <section className="card" key={item.title}>
            <item.icon className="stat-icon" />
            <h2>{item.title}</h2>
            <p className="muted">{item.text}</p>
          </section>
        ))}
      </div>
      <p className="notice" style={{ marginTop: 24 }}>
        One event link for registration, brackets and live tables. Promoters and
        tournament staff work with clear permissions.
      </p>
    </Shell>
  );
}
