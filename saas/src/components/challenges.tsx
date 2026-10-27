"use client";
import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Swords, ArrowRight, Inbox } from "lucide-react";
import { DataForm, usePost } from "./data-form";
import type { PullerProfile, Challenge } from "../domain/pullers";
import { PullerPortrait } from "./puller-identity";

// Challenge acceptance creates an agreement only; it never fabricates a scheduled event or scored result.
export function ChallengeRequest({
  target,
  me,
}: {
  target: PullerProfile;
  me: PullerProfile | null;
}) {
  const [open, setOpen] = useState(false),
    post = usePost(),
    router = useRouter();
  if (me?.id === target.id)
    return (
      <Link className="button" href="/profile">
        Edit my profile
      </Link>
    );
  if (!target.accepts_challenges)
    return <p className="muted">Not accepting supermatch challenges.</p>;
  if (!me)
    return (
      <Link
        className="button primary"
        href={`/sign-in?next=${encodeURIComponent("/pullers/" + target.id)}`}
      >
        <Swords size={17} />
        Sign in to challenge
      </Link>
    );
  if (!me.listed || !me.accepts_challenges)
    return (
      <Link className="button" href="/profile">
        Publish your profile and allow challenges
      </Link>
    );
  return (
    <div className="challenge-request">
      <button
        className="button primary"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <Swords size={18} />
        Request a supermatch
      </button>
      {open && (
        <div className="challenge-composer">
          <h3>Challenge {target.nickname || target.display_name}</h3>
          <p>
            One puller. One opponent. Send a request to start the conversation.
          </p>
          <DataForm
            fields={[
              {
                name: "arm",
                label: "Challenge arm",
                options: [
                  { value: "Right", label: "Right arm" },
                  { value: "Left", label: "Left arm" },
                ],
              },
              {
                name: "message",
                label: "Your challenge",
                type: "textarea",
                maxLength: 500,
              },
            ]}
            label="Send challenge"
            onSubmit={async (v) => {
              const result = await post("/api/v1/challenges", {
                action: "request",
                recipientId: target.id,
                expectedRevision: 0,
                arm: v.arm,
                message: v.message,
              });
              router.refresh();
              return { ...result, redirect: "/challenges" };
            }}
          />
          <p className="muted">
            The other puller can accept or decline in the app. Accepted
            challenges appear on both public profiles. Scheduling and scoring
            come later.
          </p>
        </div>
      )}
    </div>
  );
}
export function ChallengeInbox({
  items,
  me,
}: {
  items: Challenge[];
  me: PullerProfile;
}) {
  const [filter, setFilter] = useState("received"),
    [error, setError] = useState(""),
    [pending, setPending] = useState(""),
    post = usePost(),
    router = useRouter();
  async function act(item: Challenge, action: string) {
    setPending(item.id);
    setError("");
    try {
      await post("/api/v1/challenges", {
        action,
        id: item.id,
        expectedRevision: item.revision,
      });
      router.refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setPending("");
    }
  }
  const visible = items.filter(
    (i) =>
      filter === "all" ||
      (filter === "received"
        ? i.recipient_id === me.id
        : i.challenger_id === me.id),
  );
  return (
    <div className="stack">
      <section className="card challenge-intro">
        <Swords size={32} />
        <div>
          <h2>Settle it at the table.</h2>
          <p>
            Track requests and responses here. An accepted challenge is an
            agreement, not a completed match.
          </p>
        </div>
        <Link className="button" href="/pullers">
          Find a puller
          <ArrowRight size={16} />
        </Link>
      </section>
      <div className="toolbar" role="group" aria-label="Challenge views">
        {["received", "sent", "all"].map((value) => (
          <button
            key={value}
            className={`button${filter === value ? " primary" : ""}`}
            aria-pressed={filter === value}
            onClick={() => setFilter(value)}
          >
            {value[0].toUpperCase() + value.slice(1)}
          </button>
        ))}
      </div>
      {error && (
        <p role="alert" className="form-message error">
          {error}
        </p>
      )}
      {visible.map((item) => {
        const received = item.recipient_id === me.id,
          other = received ? item.challenger : item.recipient;
        return (
          <article className="card challenge-card" key={item.id}>
            {other && <PullerPortrait profile={other} size={64} />}
            <div className="challenge-card-body">
              <p className="muted">
                {received ? "From" : "To"}{" "}
                {other ? (
                  <Link href={`/pullers/${other.id}`}>
                    {other.display_name}
                  </Link>
                ) : (
                  "Private puller"
                )}{" "}
                · {item.arm} arm
              </p>
              <h3>
                {item.status === "pending"
                  ? "A new challenge"
                  : item.status[0].toUpperCase() + item.status.slice(1)}
              </h3>
              <p className="preserve-lines">{item.message}</p>
              <span className="tag">{item.status}</span>
            </div>
            <div className="challenge-actions">
              {received && item.status === "pending" && (
                <>
                  <button
                    className="button primary"
                    disabled={!!pending}
                    onClick={() => act(item, "accept")}
                  >
                    Accept challenge
                  </button>
                  <button
                    className="button"
                    disabled={!!pending}
                    onClick={() => act(item, "decline")}
                  >
                    Decline challenge
                  </button>
                </>
              )}
              {((!received && item.status === "pending") ||
                item.status === "accepted") && (
                <button
                  className="button"
                  disabled={!!pending}
                  onClick={() => act(item, "cancel")}
                >
                  {item.status === "accepted"
                    ? "Withdraw acceptance"
                    : "Cancel challenge"}
                </button>
              )}
            </div>
          </article>
        );
      })}
      {!visible.length && (
        <section className="card directory-empty">
          <Inbox size={30} />
          <h2>No {filter === "all" ? "" : filter + " "}challenges yet</h2>
          <p>Discover a puller and send a respectful one-on-one challenge.</p>
        </section>
      )}
    </div>
  );
}
