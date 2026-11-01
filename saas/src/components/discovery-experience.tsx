"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  LocateFixed,
  Map as MapIcon,
  List,
  Search,
  Plus,
  UsersRound,
} from "lucide-react";
import type { z } from "zod";
import type {
  discoverySearchSchema,
  DiscoveryResults,
} from "../contracts/clubs";
import {
  WORLD_CAMERA,
  type MapCamera,
  type GeoBounds,
  type GeoPoint,
  type DistanceUnit,
  type DiscoveryFeature,
} from "../domain/discovery";
import { ClubCard } from "./club-card";
import { PlaceSearch } from "./place-search";
import { useFormReady } from "./use-form-ready";

const ClubMap = dynamic(
  () => import("./apple-map").then((module) => module.ClubMap),
  {
    ssr: false,
    loading: () => (
      <p className="map-loading" role="status">
        Preparing map…
      </p>
    ),
  },
);
type SearchQuery = z.infer<typeof discoverySearchSchema>;
type QueryView = { query: SearchQuery; originLabel: string };

// The last successful result/query stays visible during failures. Viewer GPS and camera state remain only in this page's memory.
export function DiscoveryExperience({
  initial,
  initialQuery,
  signedIn,
}: {
  initial: DiscoveryResults;
  initialQuery: SearchQuery;
  signedIn: boolean;
}) {
  const ready = useFormReady();
  const [results, setResults] = useState(initial),
    [draft, setDraft] = useState<QueryView>({
      query: initialQuery,
      originLabel: "Worldwide",
    }),
    [applied, setApplied] = useState<QueryView>({
      query: initialQuery,
      originLabel: "Worldwide",
    });
  const [text, setText] = useState(initialQuery.text),
    [unit, setUnit] = useState<DistanceUnit>("mi"),
    [filtersOpen, setFiltersOpen] = useState(false),
    [view, setView] = useState<"list" | "map">("list"),
    [camera, setCamera] = useState<MapCamera>(WORLD_CAMERA),
    [viewport, setViewport] = useState<{
      bounds: GeoBounds;
      center: GeoPoint;
    } | null>(null),
    [dirtyMap, setDirtyMap] = useState(false);
  const [pending, setPending] = useState(false),
    [locating, setLocating] = useState(false),
    [error, setError] = useState(""),
    [locationError, setLocationError] = useState(""),
    [selected, setSelected] = useState<string | null>(null);
  const currentRequest = useRef<AbortController | null>(null),
    requestVersion = useRef(0),
    mapVersion = useRef(0),
    locationVersion = useRef(0),
    alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      currentRequest.current?.abort();
    };
  }, []);
  async function search(next: QueryView) {
    locationVersion.current++;
    setLocating(false);
    currentRequest.current?.abort();
    const controller = new AbortController();
    currentRequest.current = controller;
    const version = ++requestVersion.current;
    const mapAtSearchStart = mapVersion.current;
    setDraft(next);
    setPending(true);
    setError("");
    try {
      const response = await fetch("/api/v1/discovery/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(next.query),
        cache: "no-store",
        signal: controller.signal,
      });
      if (!response.ok) throw Error();
      const data = (await response.json()) as DiscoveryResults;
      if (version !== requestVersion.current) return;
      setResults(data);
      setApplied(next);
      setSelected(null);
      if (mapVersion.current === mapAtSearchStart) setDirtyMap(false);
    } catch {
      if (!controller.signal.aborted)
        setError(
          "Search could not finish. Previous results are still shown; retry when your connection returns.",
        );
    } finally {
      if (version === requestVersion.current) setPending(false);
    }
  }
  function locate() {
    const locationRequest = ++locationVersion.current;
    setLocationError("");
    if (!navigator.geolocation) {
      setLocationError(
        "Location is unavailable. Choose a city or search an area on the map instead.",
      );
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        if (!alive.current || locationVersion.current !== locationRequest)
          return;
        const center = {
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
        };
        setLocating(false);
        setCamera((previous) => ({
          center,
          latitudeDelta: 0.8,
          longitudeDelta: 1.1,
          sequence: previous.sequence + 1,
        }));
        void search({
          query: { ...draft.query, center, bounds: null, offset: 0 },
          originLabel: "Your location",
        });
      },
      () => {
        if (!alive.current || locationVersion.current !== locationRequest)
          return;
        setLocating(false);
        setLocationError(
          "Location access was not available. You can choose a city or search an area on the map.",
        );
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 60000 },
    );
  }
  const radiusDisplay =
    draft.query.radiusKm === null
      ? null
      : draft.query.radiusKm / (unit === "mi" ? 1.609344 : 1);
  function submitName(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void search({ ...draft, query: { ...draft.query, text, offset: 0 } });
  }
  const selectedClub = results.clubs.find((club) => club.id === selected);
  // A later list page can select a club outside the bounded marker set; add only its already-public point.
  const selectedFeature: DiscoveryFeature | undefined =
    results.features.find((feature) => feature.id === selected) ??
    (selectedClub
      ? {
          kind: "club",
          id: selectedClub.id,
          title: selectedClub.name,
          location: selectedClub.location,
          locationLabel: [
            selectedClub.city,
            selectedClub.region,
            selectedClub.country,
          ]
            .filter(Boolean)
            .join(", "),
          approximate: selectedClub.locationMode === "approximate",
          memberCount: selectedClub.memberCount,
          distanceMeters: selectedClub.distanceMeters ?? null,
          href: `/clubs/${selectedClub.id}`,
        }
      : undefined);
  const mapFeatures =
    selectedFeature &&
    !results.features.some((feature) => feature.id === selectedFeature.id)
      ? [...results.features, selectedFeature]
      : results.features;
  return (
    <div className="discovery-shell">
      <div className="discovery-actions">
        <p>Find a place to train. Meet your local pulling community.</p>
        <div>
          <Link className="button" href="/clubs">
            {signedIn ? "My clubs & requests" : "Club directory"}
          </Link>
          <Link
            className="button primary"
            href={signedIn ? "/clubs/new" : "/sign-in?next=%2Fclubs%2Fnew"}
          >
            <Plus size={17} />
            Create a club
          </Link>
        </div>
      </div>
      <div className="discovery-controls">
        <form className="club-name-search" onSubmit={submitName}>
          <label htmlFor="club-name-search">Search clubs</label>
          <div className="search-input-row">
            <input
              id="club-name-search"
              type="search"
              maxLength={100}
              placeholder="Club name, city or region"
              value={text}
              onChange={(event) => setText(event.target.value)}
              disabled={!ready}
            />
            <button
              type="submit"
              className="button"
              disabled={!ready || pending}
              aria-label="Search clubs"
            >
              <Search size={18} />
            </button>
          </div>
        </form>
        <details className="discovery-area">
          <summary>Area: {applied.originLabel}</summary>
          <div>
            <PlaceSearch
              onChoose={(place) => {
                locationVersion.current++;
                setLocating(false);
                setCamera((previous) => ({
                  center: place.point,
                  latitudeDelta: 0.65,
                  longitudeDelta: 0.9,
                  sequence: previous.sequence + 1,
                }));
                void search({
                  query: {
                    ...draft.query,
                    center: place.point,
                    bounds: null,
                    offset: 0,
                  },
                  originLabel: place.label,
                });
              }}
            />
            <button
              className="button"
              type="button"
              disabled={!ready || locating}
              onClick={locate}
            >
              <LocateFixed size={17} />
              {locating ? "Finding location…" : "Use my location"}
            </button>
            <button
              className="button quiet"
              type="button"
              disabled={!ready || pending}
              onClick={() => {
                setCamera((previous) => ({
                  ...WORLD_CAMERA,
                  sequence: previous.sequence + 1,
                }));
                void search({
                  query: {
                    ...draft.query,
                    center: null,
                    bounds: null,
                    radiusKm: null,
                    offset: 0,
                  },
                  originLabel: "Worldwide",
                });
              }}
            >
              Search worldwide
            </button>
          </div>
        </details>
        <button
          className="button discovery-locate"
          type="button"
          disabled={!ready || locating}
          onClick={locate}
        >
          <LocateFixed size={17} />
          {locating ? "Locating…" : "Near me"}
        </button>
      </div>
      {locationError && (
        <p className="notice" role="status">
          {locationError}
        </p>
      )}
      <button
        type="button"
        className="button discovery-filters-toggle"
        aria-expanded={filtersOpen}
        aria-controls="club-discovery-filters"
        onClick={() => setFiltersOpen(!filtersOpen)}
      >
        Distance & filters
      </button>
      <div
        id="club-discovery-filters"
        className="discovery-filterbar"
        data-expanded={filtersOpen}
      >
        <div
          className="discovery-units"
          role="group"
          aria-label="Distance units"
        >
          <button
            type="button"
            aria-pressed={unit === "mi"}
            onClick={() => setUnit("mi")}
          >
            Miles
          </button>
          <button
            type="button"
            aria-pressed={unit === "km"}
            onClick={() => setUnit("km")}
          >
            Kilometers
          </button>
        </div>
        <span className="club-kind">
          <UsersRound size={16} />
          Clubs
        </span>
        <div role="group" aria-label="Distance radius">
          <button
            type="button"
            className={radiusDisplay === null ? "selected" : ""}
            disabled={!ready || pending}
            onClick={() => {
              void search({
                ...draft,
                query: { ...draft.query, radiusKm: null, offset: 0 },
              });
            }}
          >
            Any distance
          </button>
          {[25, 50, 100, 250].map((radius) => (
            <button
              key={radius}
              type="button"
              className={
                radiusDisplay !== null && Math.abs(radiusDisplay - radius) < 0.1
                  ? "selected"
                  : ""
              }
              disabled={!ready || pending || !draft.query.center}
              onClick={() => {
                void search({
                  ...draft,
                  query: {
                    ...draft.query,
                    radiusKm: radius * (unit === "mi" ? 1.609344 : 1),
                    offset: 0,
                  },
                });
              }}
            >
              {radius} {unit}
            </button>
          ))}
          {radiusDisplay !== null &&
            ![25, 50, 100, 250].some(
              (radius) => Math.abs(radiusDisplay - radius) < 0.1,
            ) && (
              <span className="distance-custom">
                Within {radiusDisplay.toFixed(1)} {unit}
              </span>
            )}
        </div>
        <label>
          <input
            type="checkbox"
            checked={draft.query.beginnersOnly}
            disabled={!ready || pending}
            onChange={(event) => {
              void search({
                ...draft,
                query: {
                  ...draft.query,
                  beginnersOnly: event.target.checked,
                  offset: 0,
                },
              });
            }}
          />
          Beginners welcome
        </label>
        <label>
          <input
            type="checkbox"
            checked={draft.query.withTableOnly}
            disabled={!ready || pending}
            onChange={(event) => {
              void search({
                ...draft,
                query: {
                  ...draft.query,
                  withTableOnly: event.target.checked,
                  offset: 0,
                },
              });
            }}
          />
          Has a table
        </label>
      </div>
      <div
        className="discovery-view-switch"
        role="group"
        aria-label="Discovery view"
      >
        <button
          type="button"
          className="button"
          aria-pressed={view === "list"}
          onClick={() => setView("list")}
        >
          <List size={18} />
          List
        </button>
        <button
          type="button"
          className="button"
          aria-pressed={view === "map"}
          onClick={() => setView("map")}
        >
          <MapIcon size={18} />
          Map
        </button>
      </div>
      {error && (
        <div className="notice error" role="alert">
          {error}{" "}
          <button
            className="button"
            type="button"
            onClick={() => {
              void search(draft);
            }}
          >
            Retry search
          </button>
        </div>
      )}
      <div
        className="discovery-layout"
        data-mobile-view={view}
        aria-busy={pending}
      >
        <section className="discovery-results" aria-label="Club results">
          <div className="discovery-result-heading">
            <div>
              <h2>
                {applied.originLabel === "Your location"
                  ? "Nearest clubs"
                  : "Clubs in this area"}
              </h2>
              <p className="muted" role="status">
                {pending
                  ? "Updating results…"
                  : `${results.total} ${results.total === 1 ? "club" : "clubs"} found`}
              </p>
            </div>
          </div>
          <div className="club-results-scroll">
            {results.clubs.length === 0 ? (
              <div className="club-empty">
                <UsersRound size={32} />
                <h3>No clubs found here yet</h3>
                <p>
                  Try another area, clear your filters, or add your club to help
                  local pullers find you.
                </p>
                <Link className="button primary" href="/clubs/new">
                  Create a club
                </Link>
              </div>
            ) : (
              results.clubs.map((club) => (
                <ClubCard
                  key={club.id}
                  club={club}
                  unit={unit}
                  selected={selected === club.id}
                  onSelect={(id) => {
                    setSelected(id);
                    setView("map");
                    setCamera((previous) => ({
                      center: club.location,
                      latitudeDelta: 0.3,
                      longitudeDelta: 0.4,
                      sequence: previous.sequence + 1,
                    }));
                  }}
                />
              ))
            )}
          </div>
          {results.total > 24 && (
            <div className="club-pagination">
              <button
                className="button"
                type="button"
                disabled={pending || applied.query.offset === 0}
                onClick={() => {
                  void search({
                    ...applied,
                    query: {
                      ...applied.query,
                      offset: Math.max(0, applied.query.offset - 24),
                    },
                  });
                }}
              >
                Previous
              </button>
              <span>
                {applied.query.offset + 1}–
                {Math.min(applied.query.offset + 24, results.total)}
              </span>
              <button
                className="button"
                type="button"
                disabled={
                  pending ||
                  applied.query.offset + 24 >= results.total ||
                  applied.query.offset >= 24000
                }
                onClick={() => {
                  void search({
                    ...applied,
                    query: {
                      ...applied.query,
                      offset: applied.query.offset + 24,
                    },
                  });
                }}
              >
                Next
              </button>
            </div>
          )}
        </section>
        <section
          className="discovery-map-panel"
          aria-label="Map and selected club"
        >
          <ClubMap
            features={mapFeatures}
            camera={camera}
            selectedId={selected}
            onSelect={setSelected}
            onMove={(bounds, center, userDriven) => {
              setViewport({ bounds, center });
              if (userDriven) {
                mapVersion.current++;
                setDirtyMap(true);
              }
            }}
          />
          {dirtyMap && viewport && (
            <button
              className="button primary search-this-area"
              type="button"
              disabled={pending}
              onClick={() => {
                void search({
                  query: {
                    ...draft.query,
                    bounds: viewport.bounds,
                    center: viewport.center,
                    radiusKm: null,
                    offset: 0,
                  },
                  originLabel: "Map area",
                });
              }}
            >
              <Search size={17} />
              {pending ? "Searching…" : "Search this area"}
            </button>
          )}
          {results.mapTruncated && (
            <p className="map-result-limit">
              Showing the nearest 1,000 markers. Zoom in to see every club in an
              area.
            </p>
          )}
          {selectedFeature && (
            <div className="club-map-preview">
              <strong>{selectedFeature.title}</strong>
              <p>
                {selectedFeature.locationLabel}
                {selectedFeature.approximate ? " · Approximate area" : ""}
              </p>
              {selectedClub?.practiceSchedule && (
                <p>{selectedClub.practiceSchedule}</p>
              )}
              <Link className="button primary" href={selectedFeature.href}>
                View club
              </Link>
              <button
                className="button quiet"
                type="button"
                onClick={() => setSelected(null)}
              >
                Close preview
              </button>
            </div>
          )}
        </section>
      </div>
      <p className="discovery-privacy-note muted">
        Distances are straight-line estimates to each club&apos;s public pin.
        Approximate pins do not reveal members-only practice addresses. Your
        current location is used for this search and is not saved to your
        profile.
      </p>
    </div>
  );
}
