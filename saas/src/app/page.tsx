import Link from "next/link";
import { ShieldCheck, UsersRound, Trophy } from "lucide-react";
import { Shell } from "@/components/shell";

// The public landing page describes the foundation truthfully without seeded tournament claims.
export default function Home() {
  return (
    <Shell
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
          Create your account, keep your profile together and apply to organize
          your community.
        </p>
        <div className="hero-actions">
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
            text: "Keep a private account and contact profile ready for future tournament registration.",
            icon: UsersRound,
          },
          {
            title: "For promoters",
            text: "Apply for an organizer workspace with clear organization boundaries.",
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
        This is the first working foundation release. Tournament registration,
        brackets and live scoring are being built in the next milestones.
      </p>
    </Shell>
  );
}
