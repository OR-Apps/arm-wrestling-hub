import Link from "next/link";
import Image from "next/image";
import { MapPin, ArrowUpRight } from "lucide-react";
import {
  socialPlatforms,
  socialLabels,
  type PullerProfile,
} from "../domain/pullers";
import { safeSocialUrl } from "../contracts/pullers";

// A public avatar is a same-origin, visibility-checked photograph; initials are honest empty-state artwork.
export function PullerPortrait({
  profile,
  size = 96,
}: {
  profile: PullerProfile;
  size?: number;
}) {
  return (
    <div className="puller-portrait" style={{ width: size, height: size }}>
      {profile.has_photo ? (
        <Image
          src={`/api/v1/pullers/${profile.id}/photo?v=${profile.revision}`}
          alt={`${profile.display_name}'s profile photograph`}
          width={size}
          height={size}
          unoptimized
        />
      ) : (
        <span aria-hidden="true">
          {profile.display_name
            .split(/\s+/)
            .slice(0, 2)
            .map((n) => n[0])
            .join("")}
        </span>
      )}
    </div>
  );
}
export function PullerSocials({ profile }: { profile: PullerProfile }) {
  return (
    <nav className="puller-socials" aria-label="Social profiles">
      {socialPlatforms
        .filter(
          (key) =>
            profile.socials[key] && safeSocialUrl(profile.socials[key]!, key),
        )
        .map((key) => (
          <a
            key={key}
            className={`social-profile social-${key}`}
            href={profile.socials[key]}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`${profile.display_name} on ${socialLabels[key]} (opens in a new tab)`}
          >
            <span aria-hidden="true">
              {key === "facebook"
                ? "f"
                : key === "youtube"
                  ? "▶"
                  : key === "instagram"
                    ? "◎"
                    : key === "tiktok"
                      ? "♪"
                      : key === "x"
                        ? "𝕏"
                        : key === "website"
                          ? "↗"
                          : socialLabels[key].slice(0, 2)}
            </span>
            {socialLabels[key]}
            <ArrowUpRight size={13} />
          </a>
        ))}
    </nav>
  );
}
export function PullerCard({ profile }: { profile: PullerProfile }) {
  return (
    <Link
      className="card community-puller-card"
      href={`/pullers/${profile.id}`}
    >
      <PullerPortrait profile={profile} />
      <div>
        {profile.nickname && (
          <p className="puller-nickname">“{profile.nickname}”</p>
        )}
        <h3>{profile.display_name}</h3>
        <p className="puller-location">
          <MapPin size={14} />
          {profile.state ? `${profile.state}, ` : ""}
          {profile.country}
        </p>
        {profile.bio && <p className="puller-card-bio">{profile.bio}</p>}
        <span className="text-link">View profile</span>
      </div>
    </Link>
  );
}
// Event participant IDs are resolved server-side; a walk-in never becomes an account by a name match.
export function ParticipantLink({
  id,
  children,
}: {
  id: string;
  children: React.ReactNode;
}) {
  return (
    <Link
      className="participant-profile-link"
      href={`/pullers/participant/${id}`}
    >
      {children}
    </Link>
  );
}
