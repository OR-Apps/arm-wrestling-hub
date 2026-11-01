"use client";

import { useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { MapPin, LockKeyhole, Globe, Clock, UsersRound } from "lucide-react";
import { clubWriteSchema, type ClubDetail } from "../contracts/clubs";
import { publicClubPoint, type GeoPoint } from "../domain/discovery";
import {
  socialPlatforms,
  socialLabels,
  type SocialPlatform,
} from "../domain/pullers";
import { usePost } from "./data-form";
import { useFormReady } from "./use-form-ready";
import { ClubLocationPicker } from "./club-location-picker";

// Club authority is server-checked. The form distinguishes independently chosen public area from members-only arrival details.
export function ClubEditor({
  initial,
  countries,
  timeZones,
}: {
  initial?: ClubDetail;
  countries: { code: string; name: string }[];
  timeZones: string[];
}) {
  const club = initial?.club,
    ready = useFormReady(),
    post = usePost();
  const [fields, setFields] = useState({
    name: club?.name ?? "",
    description: club?.description ?? "",
    city: club?.city ?? "",
    region: club?.region ?? "",
    country: club?.country ?? "US",
    practiceSchedule: club?.practiceSchedule ?? "",
    timeZone: club?.timeZone ?? "UTC",
    welcomesBeginners: club?.welcomesBeginners ?? true,
    hasTable: club?.hasTable ?? false,
  });
  const [mode, setMode] = useState<"approximate" | "exact">(
      club?.locationMode ?? "approximate",
    ),
    [area, setArea] = useState<GeoPoint | null>(club?.location ?? null),
    [venuePoint, setVenuePoint] = useState<GeoPoint | null>(
      initial?.privateVenue?.location ?? null,
    ),
    [venueAddress, setVenueAddress] = useState(
      initial?.privateVenue?.address ?? "",
    ),
    [instructions, setInstructions] = useState(
      initial?.privateVenue?.instructions ?? "",
    ),
    [consent, setConsent] = useState(club?.locationMode === "exact"),
    [socials, setSocials] = useState<Partial<Record<SocialPlatform, string>>>(
      club?.socials ?? {},
    );
  const [pending, setPending] = useState(false),
    [error, setError] = useState("");
  const shownArea = useMemo(
    () => (area ? publicClubPoint(area, true) : null),
    [area],
  );
  const field = (name: keyof typeof fields, value: string | boolean) =>
    setFields((previous) => ({ ...previous, [name]: value }));
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setError("");
    const publicLocation = mode === "exact" ? venuePoint : shownArea;
    if (!publicLocation) {
      setError(
        mode === "exact"
          ? "Choose the exact practice pin before publishing it."
          : "Choose the public area where pullers should find this club.",
      );
      return;
    }
    setPending(true);
    try {
      const payload = clubWriteSchema.parse({
        ...fields,
        expectedRevision: club?.revision ?? 0,
        publicLocation,
        locationMode: mode,
        confirmPublicVenue: consent,
        venue: { address: venueAddress, location: venuePoint, instructions },
        socials,
      });
      const response = await post(
        club ? `/api/v1/clubs/${club.id}` : "/api/v1/clubs",
        payload,
      );
      if (response.redirect) window.location.assign(response.redirect);
    } catch (error) {
      const failure = error as {
        issues?: { message: string }[];
        message?: string;
      };
      setError(
        failure.issues?.[0]?.message ??
          failure.message ??
          "Club could not be saved. Your draft is still here.",
      );
    } finally {
      setPending(false);
    }
  }
  return (
    <form className="club-editor" onSubmit={submit}>
      <fieldset disabled={!ready || pending} className="club-editor-fields">
        <section className="card">
          <div className="section-title">
            <UsersRound size={22} aria-hidden="true" />
            <div>
              <h2>Club details</h2>
              <p className="muted">
                A public home for your pulling community. Add a photo after
                publishing.
              </p>
            </div>
          </div>
          <div className="field">
            <label htmlFor="club-name">Club name</label>
            <input
              id="club-name"
              autoComplete="organization"
              required
              maxLength={120}
              minLength={2}
              value={fields.name}
              onChange={(event) => field("name", event.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="club-description">About the club</label>
            <textarea
              id="club-description"
              rows={4}
              maxLength={2000}
              value={fields.description}
              placeholder="Who trains here, what a first visit is like, and what to bring."
              onChange={(event) => field("description", event.target.value)}
            />
          </div>
          <div className="club-field-grid">
            <div className="field">
              <label htmlFor="club-city">City or town</label>
              <input
                id="club-city"
                required
                maxLength={100}
                value={fields.city}
                onChange={(event) => field("city", event.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="club-region">State, province or region</label>
              <input
                id="club-region"
                maxLength={100}
                value={fields.region}
                onChange={(event) => field("region", event.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="club-country">Country</label>
              <select
                id="club-country"
                required
                value={fields.country}
                onChange={(event) => field("country", event.target.value)}
              >
                {countries.map((country) => (
                  <option key={country.code} value={country.code}>
                    {country.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <label className="check-line">
            <input
              type="checkbox"
              checked={fields.welcomesBeginners}
              onChange={(event) =>
                field("welcomesBeginners", event.target.checked)
              }
            />
            Beginners are welcome
          </label>
          <label className="check-line">
            <input
              type="checkbox"
              checked={fields.hasTable}
              onChange={(event) => field("hasTable", event.target.checked)}
            />
            We have an arm wrestling table
          </label>
        </section>
        <section className="card">
          <div className="section-title">
            <Globe size={22} />
            <div>
              <h2>Public map location</h2>
              <p className="muted">
                Choose how your practice location appears to people browsing
                clubs.
              </p>
            </div>
          </div>
          <div
            role="group"
            aria-label="Practice location privacy"
            className="club-location-mode"
          >
            <button
              type="button"
              className="button"
              aria-pressed={mode === "approximate"}
              onClick={() => {
                setMode("approximate");
                setConsent(false);
              }}
            >
              <LockKeyhole size={17} />
              Approximate area
            </button>
            <button
              type="button"
              className="button"
              aria-pressed={mode === "exact"}
              onClick={() => {
                setMode("exact");
                setConsent(false);
              }}
            >
              <MapPin size={17} />
              Exact public venue
            </button>
          </div>
          {mode === "approximate" ? (
            <>
              <p>
                People see a broad practice area. Your exact address and arrival
                instructions are shared only with approved club members and club
                administration.
              </p>
              <ClubLocationPicker
                label="Public club area"
                point={shownArea}
                onPick={setArea}
                onChoosePlace={(place) =>
                  setFields((previous) => ({
                    ...previous,
                    city: place.city || previous.city,
                    region: place.region || previous.region,
                    country: /^[A-Z]{2}$/.test(place.country)
                      ? place.country
                      : previous.country,
                  }))
                }
              />
            </>
          ) : (
            <p>
              The practice pin and address entered below will be public. Arrival
              instructions remain members-only.
            </p>
          )}
        </section>
        <section className="card">
          <div className="section-title">
            <LockKeyhole size={22} />
            <div>
              <h2>
                {mode === "exact"
                  ? "Practice venue"
                  : "Members-only practice details"}
              </h2>
              <p className="muted">
                You can add or update these details later.
              </p>
            </div>
          </div>
          <div className="field">
            <label htmlFor="club-venue-address">
              {mode === "exact"
                ? "Public practice address"
                : "Private practice address"}
            </label>
            <input
              id="club-venue-address"
              autoComplete="off"
              maxLength={500}
              value={venueAddress}
              onChange={(event) => {
                setVenueAddress(event.target.value);
                if (mode === "exact") setConsent(false);
              }}
            />
          </div>
          <ClubLocationPicker
            label="Practice venue pin"
            point={venuePoint}
            onPick={(point) => {
              setVenuePoint(point);
              if (mode === "exact") setConsent(false);
            }}
            onChoosePlace={(place) => {
              setVenueAddress(place.label);
              if (mode === "exact") setConsent(false);
            }}
          />
          <div className="field">
            <label htmlFor="club-arrival">
              Members-only arrival instructions
            </label>
            <textarea
              id="club-arrival"
              rows={3}
              maxLength={1500}
              value={instructions}
              onChange={(event) => setInstructions(event.target.value)}
              placeholder="Where to meet, parking and anything approved members should know."
            />
          </div>
          {mode === "exact" && (
            <label className="check-line">
              <input
                type="checkbox"
                checked={consent}
                onChange={(event) => setConsent(event.target.checked)}
                required
              />
              I confirm this practice pin and address can be shown publicly.
            </label>
          )}
        </section>
        <section className="card">
          <div className="section-title">
            <Clock size={22} />
            <div>
              <h2>Practice times</h2>
              <p className="muted">
                Give visitors a useful schedule and the local time zone.
              </p>
            </div>
          </div>
          <div className="field">
            <label htmlFor="club-schedule">Usual practice schedule</label>
            <textarea
              id="club-schedule"
              rows={2}
              maxLength={1000}
              value={fields.practiceSchedule}
              onChange={(event) =>
                field("practiceSchedule", event.target.value)
              }
              placeholder="For example, Wednesdays 7–9 pm. Request membership before your first visit."
            />
          </div>
          <div className="field">
            <label htmlFor="club-timezone">Practice time zone</label>
            <select
              id="club-timezone"
              value={fields.timeZone}
              onChange={(event) => field("timeZone", event.target.value)}
            >
              {timeZones.map((zone) => (
                <option key={zone} value={zone}>
                  {zone.replaceAll("_", " ")}
                </option>
              ))}
            </select>
            <button
              type="button"
              className="button quiet"
              onClick={() =>
                field(
                  "timeZone",
                  Intl.DateTimeFormat().resolvedOptions().timeZone,
                )
              }
            >
              Use my device time zone
            </button>
          </div>
        </section>
        <details className="card club-social-fields">
          <summary>Website & social links</summary>
          <p className="muted">
            These are public club links. Your account email and phone number are
            never copied here.
          </p>
          {socialPlatforms.map((platform) => (
            <div className="field" key={platform}>
              <label htmlFor={`club-social-${platform}`}>
                {socialLabels[platform]}
              </label>
              <input
                id={`club-social-${platform}`}
                type="url"
                maxLength={500}
                value={socials[platform] ?? ""}
                placeholder="https://"
                onChange={(event) =>
                  setSocials((previous) => ({
                    ...previous,
                    [platform]: event.target.value,
                  }))
                }
              />
            </div>
          ))}
        </details>
      </fieldset>
      {error && (
        <p className="notice error" role="alert">
          {error}
        </p>
      )}
      <div className="club-editor-submit">
        <button
          className="button primary"
          type="submit"
          disabled={!ready || pending}
        >
          {pending ? "Saving…" : club ? "Save club" : "Create and publish club"}
        </button>
        <Link
          className="button"
          href={club ? `/clubs/${club.id}` : "/discover"}
        >
          Cancel
        </Link>
      </div>
    </form>
  );
}
