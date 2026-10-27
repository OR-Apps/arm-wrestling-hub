"use client";
import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import {
  Bell,
  BellRing,
  Check,
  MapPin,
  Search,
  ArrowUpRight,
  Globe,
  UsersRound,
  SlidersHorizontal,
  Archive,
} from "lucide-react";
import type { PublicPromoter } from "../contracts/promoters";
import { usePost } from "./data-form";

// Small native vector marks keep social links recognizable without embeds, tracking scripts or external image requests.
export function SocialLinks({ profile }: { profile: PublicPromoter }) {
  return (
    <div className="promoter-socials">
      {(["facebook", "instagram", "youtube", "website"] as const)
        .filter((key) => profile[key])
        .map((key) => (
          <a
            key={key}
            href={profile[key]}
            target="_blank"
            rel="noopener noreferrer"
            className={`social-link ${key}`}
          >
            {key === "website" ? (
              <Globe size={17} />
            ) : key === "facebook" ? (
              <span className="facebook-mark" aria-hidden="true">
                f
              </span>
            ) : key === "youtube" ? (
              <svg
                width="20"
                height="16"
                viewBox="0 0 24 18"
                aria-hidden="true"
              >
                <rect width="24" height="18" rx="5" fill="#ff0033" />
                <path d="M10 5 17 9 10 13Z" fill="white" />
              </svg>
            ) : (
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                aria-hidden="true"
              >
                <rect
                  x="2"
                  y="2"
                  width="20"
                  height="20"
                  rx="6"
                  fill="#c13584"
                />
                <circle
                  cx="12"
                  cy="12"
                  r="4.5"
                  stroke="white"
                  fill="none"
                  strokeWidth="2"
                />
                <circle cx="18" cy="6" r="1.4" fill="white" />
              </svg>
            )}
            <span>
              {key === "website"
                ? "Website"
                : key === "youtube"
                  ? "YouTube"
                  : key[0].toUpperCase() + key.slice(1)}
            </span>
            <ArrowUpRight size={12} aria-hidden="true" />
          </a>
        ))}
    </div>
  );
}
export function PromoterLogo({
  profile,
  large = false,
}: {
  profile: PublicPromoter;
  large?: boolean;
}) {
  const initials = profile.name
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0])
    .join("");
  return (
    <div
      className={`promoter-logo${large ? " large" : ""}${profile.logo_path ? " has-image" : ""}`}
    >
      {profile.logo_path ? (
        <Image
          src={profile.logo_path}
          alt={`${profile.name} logo`}
          width={large ? 160 : 96}
          height={large ? 160 : 96}
        />
      ) : (
        <span aria-hidden="true">{initials}</span>
      )}
    </div>
  );
}
// A follow is an authenticated opt-in. Pending failures leave the last confirmed state intact.
export function FollowButton({
  profile,
  signedIn,
  onChange,
  enabled = false,
}: {
  profile: PublicPromoter;
  signedIn: boolean;
  onChange?: (following: boolean) => void;
  enabled?: boolean;
}) {
  const [following, setFollowing] = useState(profile.following),
    [pending, setPending] = useState(false),
    [message, setMessage] = useState(""),
    post = usePost();
  if (!enabled)
    return (
      <Link
        className="button quiet follow-backlog"
        href="/roadmap?feature=promoter-follow-emails"
      >
        <Archive size={14} />
        Follow emails · Backlog
      </Link>
    );
  if (!signedIn)
    return (
      <Link
        className="button primary follow-button"
        href={`/sign-in?next=${encodeURIComponent(`/promoters/${profile.slug}`)}`}
      >
        <Bell size={16} />
        Sign in to follow
      </Link>
    );
  return (
    <div className="follow-control">
      <button
        type="button"
        aria-label={`${following ? "Unfollow" : "Follow"} ${profile.name}`}
        aria-pressed={following}
        disabled={pending}
        className={`button follow-button ${following ? "following" : "primary"}`}
        onClick={async () => {
          setPending(true);
          setMessage("");
          try {
            await post(`/api/v1/promoters/${profile.organization_id}/follow`, {
              following: !following,
            });
            setFollowing(!following);
            onChange?.(!following);
          } catch (error) {
            setMessage((error as Error).message);
          } finally {
            setPending(false);
          }
        }}
      >
        {following ? <Check size={16} /> : <Bell size={16} />}{" "}
        {pending ? "Saving…" : following ? "Following" : "Follow"}
      </button>
      {message && <small role="alert">{message}</small>}
    </div>
  );
}
export function PromoterDirectory({
  initial,
  signedIn,
  followsEnabled = false,
}: {
  initial: PublicPromoter[];
  signedIn: boolean;
  followsEnabled?: boolean;
}) {
  const [profiles, setProfiles] = useState(
      initial
        .filter((profile) => profile.listed)
        .sort(
          (a, b) =>
            Number(b.slug === "ozark-mountain-arm-wrestling") -
              Number(a.slug === "ozark-mountain-arm-wrestling") ||
            a.name.localeCompare(b.name, "en"),
        ),
    ),
    [search, setSearch] = useState(""),
    [location, setLocation] = useState(""),
    [followingOnly, setFollowingOnly] = useState(false),
    [limit, setLimit] = useState(9);
  const locations = [
      ...new Set(profiles.map((p) => p.location).filter(Boolean)),
    ].sort(),
    followed = profiles.filter((p) => p.following).length;
  const filtered = profiles.filter(
    (p) =>
      (!followingOnly || p.following) &&
      (!location || p.location === location) &&
      `${p.name} ${p.contact_name} ${p.location} ${p.description}`
        .toLowerCase()
        .includes(search.trim().toLowerCase()),
  );
  return (
    <div className="promoter-directory stack">
      <section className="promoter-intro">
        <div className="intro-copy">
          <span className="tag">THE PEOPLE BEHIND THE PULL</span>
          <h2>
            Find your community.
            <br />
            <span>Find your next match.</span>
          </h2>
          <p>
            Meet the promoters bringing arm wrestling to life. Discover their
            events and connect with the community.
          </p>
          <a className="button" href="#promoter-application">
            Become a promoter <ArrowUpRight size={16} />
          </a>
        </div>
        <div className="directory-note">
          <div className="bell-orbit">
            <BellRing size={32} />
          </div>
          <h3>Built around the community.</h3>
          <p>
            Explore social profiles and tournament announcements. Follow emails
            are saved in the backlog for a later release.
          </p>
          <div className="directory-totals">
            <span>
              <strong>{profiles.length}</strong> promoters
            </span>
            <span>
              <strong>{locations.length}</strong> locations
            </span>
          </div>
        </div>
      </section>
      {profiles.some((p) => p.is_sample) && (
        <p className="sample-note">
          Sample profiles are labeled while you explore the directory.
        </p>
      )}
      <div className="directory-toolbar">
        <div
          className="directory-tabs"
          role="group"
          aria-label="Promoter filters"
        >
          <button
            type="button"
            aria-pressed={!followingOnly}
            onClick={() => {
              setFollowingOnly(false);
              setLimit(9);
            }}
          >
            All promoters <span>{profiles.length}</span>
          </button>
          {signedIn && followsEnabled && (
            <button
              type="button"
              aria-pressed={followingOnly}
              onClick={() => {
                setFollowingOnly(true);
                setLimit(9);
              }}
            >
              Following <span>{followed}</span>
            </button>
          )}
        </div>
        <div className="directory-search">
          <Search size={18} />
          <input
            aria-label="Search promoters"
            placeholder="Search promoters, people or places…"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setLimit(9);
            }}
          />
        </div>
        <label className="location-filter">
          <SlidersHorizontal size={17} />
          <span className="sr-only">Filter by location</span>
          <select
            aria-label="Filter by location"
            value={location}
            onChange={(e) => {
              setLocation(e.target.value);
              setLimit(9);
            }}
          >
            <option value="">All locations</option>
            {locations.map((l) => (
              <option key={l}>{l}</option>
            ))}
          </select>
        </label>
      </div>
      <div className="directory-result-line">
        <p>
          <strong>{filtered.length}</strong>{" "}
          {followingOnly ? "promoters you follow" : "promoters to discover"}
        </p>
        <span>
          <UsersRound size={15} /> Built around the community
        </span>
      </div>
      <div className="promoter-grid">
        {filtered.slice(0, limit).map((profile) => (
          <article
            className={`promoter-card card${profile.slug === "ozark-mountain-arm-wrestling" ? " featured-promoter" : ""}`}
            key={profile.organization_id}
          >
            <div className="promoter-card-top">
              <PromoterLogo profile={profile} />
              <div>
                {profile.is_sample ? (
                  <span className="profile-kicker">Sample profile</span>
                ) : (
                  <span className="profile-kicker">Arm wrestling promoter</span>
                )}
                <h3>
                  <Link href={`/promoters/${profile.slug}`}>
                    {profile.name}
                  </Link>
                </h3>
                {profile.contact_name && (
                  <p className="promoter-contact">{profile.contact_name}</p>
                )}
              </div>
            </div>
            {profile.location && (
              <p className="promoter-location">
                <MapPin size={14} />
                {profile.location}
              </p>
            )}
            <p className="promoter-description">
              {profile.description ||
                "Find upcoming events and connect with this promoter’s arm wrestling community."}
            </p>
            <SocialLinks profile={profile} />
            <div className="promoter-card-footer">
              <Link
                className="profile-link"
                href={`/promoters/${profile.slug}`}
              >
                View profile <ArrowUpRight size={14} />
              </Link>
              <FollowButton
                enabled={followsEnabled}
                profile={profile}
                signedIn={signedIn}
                onChange={(following) =>
                  setProfiles((current) =>
                    current.map((p) =>
                      p.organization_id === profile.organization_id
                        ? { ...p, following }
                        : p,
                    ),
                  )
                }
              />
            </div>
          </article>
        ))}
      </div>
      {!filtered.length && (
        <section className="card directory-empty">
          <Search size={30} />
          <h3>
            {followingOnly
              ? "Your community starts with a follow."
              : "No promoters found."}
          </h3>
          <p>Try a different search or location to discover more promoters.</p>
          <button
            className="button"
            onClick={() => {
              setSearch("");
              setLocation("");
              setFollowingOnly(false);
            }}
          >
            Show all promoters
          </button>
        </section>
      )}
      {filtered.length > limit && (
        <button
          type="button"
          className="button directory-more"
          onClick={() => setLimit((current) => current + 9)}
        >
          Discover more promoters ({filtered.length - limit} remaining)
        </button>
      )}
    </div>
  );
}
