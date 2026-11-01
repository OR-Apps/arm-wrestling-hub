import Link from "next/link";
import Image from "next/image";
import { MapPin, UsersRound, ArrowUpRight } from "lucide-react";
import type { ClubPublic } from "../contracts/clubs";
import { distanceLabel, type DistanceUnit } from "../domain/discovery";

// Logos are same-origin, authorization-checked, re-encoded rasters. Initials honestly represent clubs without a photo.
export function ClubPortrait({
  club,
  size = 56,
}: {
  club: Pick<ClubPublic, "id" | "name" | "hasPhoto">;
  size?: number;
}) {
  return (
    <div className="club-portrait" style={{ width: size, height: size }}>
      {club.hasPhoto ? (
        <Image
          src={`/api/v1/clubs/${club.id}/photo`}
          alt=""
          width={size}
          height={size}
          unoptimized
        />
      ) : (
        <span aria-hidden="true">
          {club.name
            .split(/\s+/)
            .slice(0, 2)
            .map((word) => word[0])
            .join("")
            .toUpperCase()}
        </span>
      )}
    </div>
  );
}

// Profile navigation and map selection are separate controls, avoiding nested buttons/links and supporting keyboard-only browsing.
export function ClubCard({
  club,
  unit = "mi",
  selected = false,
  onSelect,
}: {
  club: ClubPublic;
  unit?: DistanceUnit;
  selected?: boolean;
  onSelect?: (id: string) => void;
}) {
  return (
    <article className={`club-result${selected ? " selected" : ""}`}>
      <ClubPortrait club={club} />
      <div className="club-result-copy">
        <h3>
          <Link href={`/clubs/${club.id}`}>{club.name}</Link>
        </h3>
        <p className="club-result-place">
          <MapPin size={14} aria-hidden="true" />
          <span>
            {[club.city, club.region, club.country].filter(Boolean).join(", ")}
          </span>
        </p>
        <div className="club-result-meta">
          <span>
            <UsersRound size={14} aria-hidden="true" />
            {club.memberCount} {club.memberCount === 1 ? "member" : "members"}
          </span>
          {club.distanceMeters !== undefined &&
            club.distanceMeters !== null && (
              <span>{distanceLabel(club.distanceMeters, unit)}</span>
            )}
        </div>
        <div className="club-tags">
          {club.locationMode === "approximate" && <span>Approximate area</span>}
          {club.welcomesBeginners && <span>Beginners welcome</span>}
        </div>
      </div>
      {onSelect ? (
        <button
          type="button"
          className="button quiet club-map-select"
          aria-label={`Show ${club.name} on map`}
          aria-pressed={selected}
          onClick={() => onSelect(club.id)}
        >
          <MapPin size={18} />
        </button>
      ) : (
        <Link
          className="club-map-select"
          href={`/clubs/${club.id}`}
          aria-label={`View ${club.name}`}
        >
          <ArrowUpRight size={20} />
        </Link>
      )}
    </article>
  );
}
