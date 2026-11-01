"use client";

import Link from "next/link";
import { useState } from "react";
import type { MyClubSummary } from "../contracts/clubs";
import { usePost } from "./data-form";
import { useFormReady } from "./use-form-ready";

// Own request history and management summaries stay private and refresh through their existing effective-actor projections.
export function ClubDirectory({
  mine,
  managed,
}: {
  mine: MyClubSummary[];
  managed: MyClubSummary[];
}) {
  const [own, setOwn] = useState(mine),
    [management, setManagement] = useState(managed),
    [tab, setTab] = useState<"mine" | "manage">("mine"),
    [pending, setPending] = useState(false),
    [message, setMessage] = useState("");
  const ready = useFormReady(),
    post = usePost();
  async function refresh() {
    const responses = await Promise.all([
      fetch("/api/v1/clubs", { cache: "no-store" }),
      fetch("/api/v1/clubs?view=manage", { cache: "no-store" }),
    ]);
    if (responses.some((response) => !response.ok))
      throw Error("Club lists could not be refreshed. Try again.");
    setOwn(await responses[0].json());
    setManagement(await responses[1].json());
  }
  async function leave(club: MyClubSummary) {
    setPending(true);
    setMessage("");
    try {
      const reply = await post(`/api/v1/clubs/${club.id}/memberships`, {
        action: club.membershipStatus === "pending" ? "withdraw" : "leave",
        expectedRevision: club.revision,
      });
      setMessage(reply.message ?? "Membership updated.");
      await refresh();
    } catch (error) {
      setMessage((error as Error).message);
    } finally {
      setPending(false);
    }
  }
  const rows = tab === "mine" ? own : management;
  return (
    <div className="club-directory">
      <div className="club-directory-actions">
        <Link className="button" href="/discover">
          Find nearby clubs
        </Link>
        <Link className="button primary" href="/clubs/new">
          Create a club
        </Link>
        <button
          className="button quiet"
          type="button"
          disabled={!ready || pending}
          onClick={() => {
            setPending(true);
            void refresh()
              .catch((error) => setMessage((error as Error).message))
              .finally(() => setPending(false));
          }}
        >
          Refresh clubs
        </button>
      </div>
      <div className="club-directory-tabs" role="group" aria-label="Club lists">
        <button
          className="button"
          type="button"
          aria-pressed={tab === "mine"}
          onClick={() => setTab("mine")}
        >
          My clubs & requests
        </button>
        <button
          className="button"
          type="button"
          aria-pressed={tab === "manage"}
          onClick={() => setTab("manage")}
        >
          Manage clubs
        </button>
      </div>
      {message && (
        <p className="notice" role="status">
          {message}
        </p>
      )}
      {rows.length === 0 ? (
        <section className="card">
          <h2>
            {tab === "mine"
              ? "Find your pulling community"
              : "No clubs to manage yet"}
          </h2>
          <p>
            {tab === "mine"
              ? "Browse nearby clubs, request to join, or publish your own club."
              : "Clubs you own or manage appear here. Platform administrators can manage every club."}
          </p>
          <Link className="button" href="/discover">
            Discover clubs
          </Link>
        </section>
      ) : (
        <div className="club-directory-list">
          {rows.map((club) => (
            <article className="card club-directory-row" key={club.id}>
              <div>
                <h2>
                  <Link href={`/clubs/${club.id}`}>{club.name}</Link>
                </h2>
                <p>
                  {[club.city, club.region, club.country]
                    .filter(Boolean)
                    .join(", ")}
                </p>
                <div className="club-tags">
                  <span>{club.status}</span>
                  <span>{club.membershipStatus ?? club.role}</span>
                  {club.ownerLabel && <span>Owner: {club.ownerLabel}</span>}
                </div>
              </div>
              <div>
                {club.status === "published" ||
                ["owner", "manager", "administrator"].includes(club.role) ? (
                  <Link className="button" href={`/clubs/${club.id}`}>
                    {tab === "manage" ? "Manage club" : "View club"}
                  </Link>
                ) : (
                  <span className="muted">Club not currently listed</span>
                )}
                {club.role !== "owner" &&
                  ["active", "pending"].includes(
                    club.membershipStatus ?? "",
                  ) && (
                    <button
                      className="button quiet"
                      type="button"
                      disabled={!ready || pending}
                      onClick={() => {
                        void leave(club);
                      }}
                    >
                      {club.membershipStatus === "pending"
                        ? "Withdraw request"
                        : "Leave club"}
                    </button>
                  )}
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
