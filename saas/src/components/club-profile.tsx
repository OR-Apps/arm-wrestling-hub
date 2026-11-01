"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, type ChangeEvent } from "react";
import {
  MapPin,
  LockKeyhole,
  UsersRound,
  Clock,
  ArrowUpRight,
  Settings,
  Camera,
} from "lucide-react";
import type { ClubDetail } from "../contracts/clubs";
import { socialPlatforms, socialLabels } from "../domain/pullers";
import { safeSocialUrl } from "../contracts/pullers";
import { ClubPortrait } from "./club-card";
import { usePost, type Reply } from "./data-form";
import { useFormReady } from "./use-form-ready";
import { photoData } from "./client-photo";

// Initial and refreshed detail payloads come from the same SQL membership projection; private venue UI is never hidden public data.
export function ClubProfile({
  initial,
  signedIn,
  supportMode,
}: {
  initial: ClubDetail;
  signedIn: boolean;
  supportMode: boolean;
}) {
  const [detail, setDetail] = useState(initial),
    [pending, setPending] = useState(false),
    [message, setMessage] = useState(""),
    [failed, setFailed] = useState(false),
    [intro, setIntro] = useState(""),
    [consent, setConsent] = useState(false),
    [archiveName, setArchiveName] = useState(""),
    [transfer, setTransfer] = useState<string | null>(null);
  const router = useRouter(),
    post = usePost(),
    ready = useFormReady(),
    photo = useRef<HTMLInputElement>(null),
    club = detail.club,
    membership = detail.membership;
  async function refresh() {
    const response = await fetch(`/api/v1/clubs/${club.id}`, {
      cache: "no-store",
    });
    if (response.status === 404) {
      router.push("/clubs");
      return;
    }
    if (!response.ok)
      throw Error(
        "Your change may be saved, but the latest club could not be loaded. Reload before making another change.",
      );
    setDetail(await response.json());
  }
  async function command(endpoint: string, payload: Record<string, unknown>) {
    if (pending) return;
    setPending(true);
    setMessage("");
    setFailed(false);
    try {
      const response = await post(endpoint, {
        expectedRevision: club.revision,
        ...payload,
      });
      setMessage(response.message ?? "Club updated.");
      setTransfer(null);
      await refresh();
    } catch (error) {
      setFailed(true);
      setMessage((error as Error).message);
    } finally {
      setPending(false);
    }
  }
  const changeMember = (payload: Record<string, unknown>) =>
    command(`/api/v1/clubs/${club.id}/memberships`, payload);
  const changeStatus = (action: string) =>
    command(`/api/v1/clubs/${club.id}/status`, {
      action,
      confirmation: action === "archive" ? archiveName : "",
    });
  async function uploadPhoto(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setFailed(false);
    setMessage("");
    setPending(true);
    try {
      const data = await photoData(file);
      const reply: Reply = await post(`/api/v1/clubs/${club.id}/photo`, {
        expectedRevision: club.revision,
        data,
      });
      setMessage(reply.message ?? "Club photo saved.");
      await refresh();
    } catch (error) {
      setFailed(true);
      setMessage((error as Error).message);
    } finally {
      setPending(false);
      event.target.value = "";
    }
  }
  const privateVenue = detail.privateVenue,
    publicPoint = club.location;
  const publicDirections =
    club.locationMode === "exact"
      ? `https://maps.apple.com/?ll=${publicPoint.latitude},${publicPoint.longitude}&q=${encodeURIComponent(club.name)}`
      : null;
  const privateDirections = privateVenue?.location
    ? `https://maps.apple.com/?ll=${privateVenue.location.latitude},${privateVenue.location.longitude}&q=${encodeURIComponent(privateVenue.address || club.name)}`
    : null;
  return (
    <div className="club-profile">
      <nav className="club-breadcrumbs" aria-label="Club navigation">
        <Link href="/discover">Discover clubs</Link>
        <span>/</span>
        <Link href="/clubs">My clubs & directory</Link>
      </nav>
      <section className="club-profile-hero">
        <ClubPortrait club={club} size={112} />
        <div className="club-profile-heading">
          <span className="club-published-status">
            {club.status === "published"
              ? "Published club"
              : club.status === "draft"
                ? "Draft · not listed"
                : "Archived · not listed"}
          </span>
          <h2>{club.name}</h2>
          <p>
            <MapPin size={17} aria-hidden="true" />
            {[club.city, club.region, club.country].filter(Boolean).join(", ")}
          </p>
          <p>
            <UsersRound size={17} aria-hidden="true" />
            {club.memberCount} {club.memberCount === 1 ? "member" : "members"} ·
            Membership by approval
          </p>
        </div>
        {detail.permissions.manage && (
          <Link className="button" href={`/clubs/${club.id}/edit`}>
            <Settings size={17} />
            Edit club
          </Link>
        )}
      </section>
      {message && (
        <p
          className={`notice${failed ? " error" : ""}`}
          role={failed ? "alert" : "status"}
        >
          {message}
        </p>
      )}
      <div className="club-profile-grid">
        <div className="club-profile-main">
          <section className="card">
            <h2>About the club</h2>
            <p className="club-preserve-lines">
              {club.description || "This club has not added a description yet."}
            </p>
            <div className="club-tags">
              {club.welcomesBeginners && <span>Beginners welcome</span>}
              {club.hasTable && <span>Arm wrestling table available</span>}
            </div>
            <div className="club-social-links" aria-label="Club social links">
              {socialPlatforms
                .filter(
                  (platform) =>
                    club.socials[platform] &&
                    safeSocialUrl(club.socials[platform]!, platform),
                )
                .map((platform) => (
                  <a
                    className={`button social-profile social-${platform}`}
                    key={platform}
                    href={club.socials[platform]}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <span aria-hidden="true">
                      {platform === "facebook"
                        ? "f"
                        : platform === "youtube"
                          ? "▶"
                          : platform === "instagram"
                            ? "◎"
                            : "↗"}
                    </span>
                    {socialLabels[platform]}
                    <ArrowUpRight size={14} />
                    <span className="sr-only"> (opens in a new tab)</span>
                  </a>
                ))}
            </div>
          </section>
          <section className="card">
            <div className="section-title">
              <Clock size={21} />
              <h2>Practice schedule</h2>
            </div>
            <p className="club-preserve-lines">
              {club.practiceSchedule ||
                "Ask a club manager about the next practice."}
            </p>
            <p className="muted">
              Times are local to {club.timeZone.replaceAll("_", " ")}.
            </p>
          </section>
          <section className="card">
            <div className="section-title">
              <MapPin size={21} />
              <h2>
                {club.locationMode === "exact"
                  ? "Public practice location"
                  : "Public practice area"}
              </h2>
            </div>
            <p>
              {club.locationMode === "exact"
                ? club.address ||
                  [club.city, club.region, club.country].join(", ")
                : [club.city, club.region, club.country]
                    .filter(Boolean)
                    .join(", ")}
            </p>
            {club.locationMode === "approximate" ? (
              <p className="muted">
                The discovery map shows an approximate area. Exact practice
                details are shared after a manager approves your membership.
              </p>
            ) : (
              publicDirections && (
                <a
                  className="button"
                  href={publicDirections}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Open directions <ArrowUpRight size={15} />
                  <span className="sr-only">
                    {" "}
                    (opens Apple Maps in a new tab)
                  </span>
                </a>
              )
            )}
          </section>
          {privateVenue && (
            <section className="card club-private-venue">
              <div className="section-title">
                <LockKeyhole size={21} />
                <h2>Members-only practice details</h2>
              </div>
              <p className="muted">
                Visible to approved members and authorized club administration.
              </p>
              <p className="club-preserve-lines">
                {privateVenue.address ||
                  "The club has not added a street address yet."}
              </p>
              {privateVenue.instructions && (
                <p className="club-preserve-lines">
                  {privateVenue.instructions}
                </p>
              )}
              {privateDirections && (
                <a
                  className="button"
                  href={privateDirections}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Open practice directions <ArrowUpRight size={15} />
                  <span className="sr-only">
                    {" "}
                    (opens Apple Maps in a new tab)
                  </span>
                </a>
              )}
            </section>
          )}
          <section className="card">
            <h2>Club members</h2>
            <p className="muted">
              Select a puller to view their public profile.
            </p>
            <div className="club-member-list">
              {detail.members.map((member) => (
                <div className="club-member" key={member.id}>
                  <div>
                    <Link href={`/pullers/${member.profileId}`}>
                      {member.displayName}
                    </Link>
                    <span className="role-badge">{member.role}</span>
                  </div>
                  {detail.permissions.manage && member.role !== "owner" && (
                    <div className="club-member-actions">
                      <button
                        className="button quiet"
                        type="button"
                        disabled={
                          !ready ||
                          pending ||
                          (member.role === "manager" &&
                            !detail.permissions.owner)
                        }
                        onClick={() => {
                          void changeMember({
                            action: "remove",
                            membershipId: member.id,
                          });
                        }}
                      >
                        Remove
                      </button>
                      {detail.permissions.owner && !supportMode && (
                        <>
                          <button
                            className="button"
                            type="button"
                            disabled={!ready || pending}
                            onClick={() => {
                              void changeMember({
                                action:
                                  member.role === "manager"
                                    ? "make-member"
                                    : "make-manager",
                                membershipId: member.id,
                              });
                            }}
                          >
                            {member.role === "manager"
                              ? "Make member"
                              : "Make manager"}
                          </button>
                          <button
                            className="button quiet"
                            type="button"
                            disabled={!ready || pending}
                            onClick={() => setTransfer(member.id)}
                          >
                            Transfer ownership
                          </button>
                        </>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
            {transfer && (
              <div className="notice">
                <p>
                  Transfer ownership to{" "}
                  {
                    detail.members.find((member) => member.id === transfer)
                      ?.displayName
                  }
                  ? The current owner becomes a manager.
                </p>
                <button
                  className="button"
                  type="button"
                  disabled={pending}
                  onClick={() => {
                    void changeMember({
                      action: "transfer-owner",
                      membershipId: transfer,
                    });
                  }}
                >
                  Confirm ownership transfer
                </button>
                <button
                  className="button quiet"
                  type="button"
                  onClick={() => setTransfer(null)}
                >
                  Cancel
                </button>
              </div>
            )}
          </section>
        </div>
        <aside className="club-profile-aside">
          <section className="card club-join-panel">
            <h2>
              {membership?.status === "active"
                ? "Your membership"
                : "Train with this club"}
            </h2>
            {!signedIn ? (
              <>
                <p>
                  Sign in to request membership and get practice details after
                  approval.
                </p>
                <Link
                  className="button primary"
                  href={`/sign-in?next=${encodeURIComponent(`/clubs/${club.id}`)}`}
                >
                  Sign in to request membership
                </Link>
              </>
            ) : membership?.status === "active" ? (
              <>
                <p className="notice">You are a club {membership.role}.</p>
                {membership.role !== "owner" ? (
                  <button
                    className="button"
                    type="button"
                    disabled={!ready || pending}
                    onClick={() => {
                      void changeMember({ action: "leave" });
                    }}
                  >
                    Leave club
                  </button>
                ) : (
                  <p className="muted">
                    Transfer ownership to an active member before leaving.
                  </p>
                )}
              </>
            ) : membership?.status === "pending" ? (
              <>
                <p className="notice">
                  Your join request is pending manager approval.
                </p>
                <button
                  className="button"
                  type="button"
                  disabled={!ready || pending}
                  onClick={() => {
                    void changeMember({ action: "withdraw" });
                  }}
                >
                  Withdraw request
                </button>
              </>
            ) : club.status === "published" ? (
              <>
                <p>
                  Club managers review requests before sharing private practice
                  details.
                </p>
                {membership?.status === "rejected" && (
                  <p className="muted">
                    Your previous request was not approved. You can request
                    again.
                  </p>
                )}
                <label htmlFor="club-join-intro">
                  Introduce yourself (optional)
                </label>
                <textarea
                  id="club-join-intro"
                  rows={3}
                  maxLength={500}
                  value={intro}
                  disabled={!ready || pending}
                  onChange={(event) => setIntro(event.target.value)}
                />
                <label className="check-line">
                  <input
                    type="checkbox"
                    checked={consent}
                    disabled={!ready || pending}
                    onChange={(event) => setConsent(event.target.checked)}
                  />
                  If approved, my public puller profile will appear in this
                  club&apos;s member list.
                </label>
                <button
                  className="button primary"
                  type="button"
                  disabled={!ready || pending || !consent}
                  onClick={() => {
                    void changeMember({
                      action: "request",
                      message: intro,
                      confirmPublicMembership: true,
                    });
                  }}
                >
                  {pending ? "Sending…" : "Request to join"}
                </button>
                <small>
                  Your account email, phone number and birth date stay private.
                </small>
              </>
            ) : (
              <p>This club is not accepting new requests.</p>
            )}
          </section>
          {detail.permissions.manage && (
            <section className="card">
              <h2>Membership requests</h2>
              {detail.requests.length === 0 ? (
                <p className="muted">No pending requests.</p>
              ) : (
                detail.requests.map((request) => (
                  <div className="club-request" key={request.id}>
                    <Link href={`/pullers/${request.profileId}`}>
                      {request.displayName}
                    </Link>
                    {request.message && (
                      <p className="club-preserve-lines">{request.message}</p>
                    )}
                    <div>
                      <button
                        className="button primary"
                        type="button"
                        disabled={!ready || pending}
                        onClick={() => {
                          void changeMember({
                            action: "approve",
                            membershipId: request.id,
                          });
                        }}
                      >
                        Approve
                      </button>
                      <button
                        className="button"
                        type="button"
                        disabled={!ready || pending}
                        onClick={() => {
                          void changeMember({
                            action: "reject",
                            membershipId: request.id,
                          });
                        }}
                      >
                        Decline
                      </button>
                    </div>
                  </div>
                ))
              )}
              <button
                className="button quiet"
                type="button"
                disabled={pending}
                onClick={() => {
                  setPending(true);
                  void refresh()
                    .catch((error) => {
                      setFailed(true);
                      setMessage((error as Error).message);
                    })
                    .finally(() => setPending(false));
                }}
              >
                Refresh requests
              </button>
            </section>
          )}
          {detail.permissions.manage && club.status !== "archived" && (
            <section className="card">
              <h2>Club photo</h2>
              <input
                type="file"
                ref={photo}
                accept="image/jpeg,image/png,image/webp"
                aria-label="Choose club photo"
                disabled={!ready || pending}
                onChange={uploadPhoto}
              />
              <p className="muted">
                A square JPG, PNG or WebP up to 5 MB. Uploaded photos are
                resized and re-encoded.
              </p>
              <button
                className="button"
                type="button"
                disabled={!ready || pending}
                onClick={() => photo.current?.click()}
              >
                <Camera size={17} />
                Choose photo
              </button>
              {club.hasPhoto && (
                <button
                  className="button quiet"
                  type="button"
                  disabled={!ready || pending}
                  onClick={() => {
                    void command(`/api/v1/clubs/${club.id}/photo`, {
                      data: null,
                    });
                  }}
                >
                  Remove photo
                </button>
              )}
            </section>
          )}
          {detail.permissions.owner && (
            <section className="card club-owner-controls">
              <h2>Club management</h2>
              <p className="muted">
                {club.status === "published"
                  ? "Published and listed in discovery."
                  : club.status === "draft"
                    ? "Draft: hidden from discovery."
                    : "Archived: hidden from discovery; memberships are retained."}
              </p>
              {club.status === "archived" ? (
                <button
                  className="button"
                  type="button"
                  disabled={!ready || pending}
                  onClick={() => {
                    void changeStatus("restore");
                  }}
                >
                  Restore as draft
                </button>
              ) : (
                <>
                  <button
                    className="button"
                    type="button"
                    disabled={!ready || pending}
                    onClick={() => {
                      void changeStatus(
                        club.status === "published" ? "unpublish" : "publish",
                      );
                    }}
                  >
                    {club.status === "published"
                      ? "Unpublish club"
                      : "Publish club"}
                  </button>
                  <details>
                    <summary>Archive club</summary>
                    <p>
                      Hide the club and retain membership records. It can be
                      restored later.
                    </p>
                    <label htmlFor="club-archive-confirm">
                      Type the club name to archive
                    </label>
                    <input
                      id="club-archive-confirm"
                      maxLength={120}
                      value={archiveName}
                      onChange={(event) => setArchiveName(event.target.value)}
                    />
                    <button
                      className="button"
                      type="button"
                      disabled={
                        !ready || pending || archiveName.trim() !== club.name
                      }
                      onClick={() => {
                        void changeStatus("archive");
                      }}
                    >
                      Archive club
                    </button>
                  </details>
                </>
              )}
            </section>
          )}
        </aside>
      </div>
    </div>
  );
}
