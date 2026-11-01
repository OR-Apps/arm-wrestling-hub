"use client";

import { useId, useState } from "react";
import { MapPin, Search } from "lucide-react";
import type { PlaceChoice } from "./mapkit-client";
import { useFormReady } from "./use-form-ready";

// Explicit place submission avoids sending every keystroke to a provider and keeps name-search separate from map-area selection.
export function PlaceSearch({
  label = "Choose a city or area",
  onChoose,
}: {
  label?: string;
  onChoose: (place: PlaceChoice) => void;
}) {
  const id = useId(),
    ready = useFormReady();
  const [query, setQuery] = useState(""),
    [pending, setPending] = useState(false),
    [places, setPlaces] = useState<PlaceChoice[]>([]),
    [error, setError] = useState("");
  async function submit() {
    if (pending || query.trim().length < 2) return;
    setPending(true);
    setError("");
    setPlaces([]);
    try {
      const { searchMapPlaces } = await import("./mapkit-client");
      const found = await searchMapPlaces(query);
      setPlaces(found);
      if (!found.length)
        setError(
          "No matching place found. Try adding a country or choose an area on the map.",
        );
    } catch {
      setError(
        "Place search is unavailable. You can use your location or choose an area on the map.",
      );
    } finally {
      setPending(false);
    }
  }
  return (
    <div className="place-search">
      <div role="search" aria-label={label}>
        <label htmlFor={id}>{label}</label>
        <div className="search-input-row">
          <input
            id={id}
            type="search"
            value={query}
            maxLength={150}
            minLength={2}
            placeholder="Town, city or region"
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                void submit();
              }
            }}
            disabled={!ready || pending}
          />
          <button
            className="button"
            type="button"
            onClick={() => {
              void submit();
            }}
            disabled={!ready || pending || query.trim().length < 2}
            aria-label="Search places"
          >
            <Search size={17} />
            {pending ? "Searching…" : "Search"}
          </button>
        </div>
      </div>
      {places.length > 0 && (
        <ul className="place-results" aria-label="Matching places">
          {places.map((place, index) => (
            <li key={`${place.label}-${index}`}>
              <button
                type="button"
                onClick={() => {
                  onChoose(place);
                  setPlaces([]);
                  setQuery(place.label);
                }}
              >
                <MapPin size={17} />
                <span>{place.label}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {error && (
        <p className="notice error" role="status">
          {error}
        </p>
      )}
    </div>
  );
}
