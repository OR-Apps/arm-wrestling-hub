"use client";

import dynamic from "next/dynamic";
import { useEffect, useId, useRef, useState } from "react";
import { LocateFixed } from "lucide-react";
import type { GeoPoint } from "../domain/discovery";
import type { PlaceChoice } from "./mapkit-client";
import { PlaceSearch } from "./place-search";
import { useFormReady } from "./use-form-ready";

const PickerMap = dynamic(
  () => import("./apple-map").then((module) => module.LocationPickerMap),
  {
    ssr: false,
    loading: () => (
      <p className="map-loading" role="status">
        Preparing map…
      </p>
    ),
  },
);

// Draft location picking is explicit. Device coordinates never update a user's account or a discovery opt-in.
export function ClubLocationPicker({
  label,
  point,
  onPick,
  onChoosePlace,
}: {
  label: string;
  point: GeoPoint | null;
  onPick: (point: GeoPoint | null) => void;
  onChoosePlace?: (place: PlaceChoice) => void;
}) {
  const ready = useFormReady(),
    [pending, setPending] = useState(false),
    [error, setError] = useState("");
  const intent = useRef({ version: 0, alive: true });
  useEffect(() => {
    const current = intent.current;
    current.alive = true;
    return () => {
      current.alive = false;
      current.version++;
    };
  }, []);
  // A late GPS reply must not replace a newer map/place/manual choice or update an unmounted editor.
  function choose(next: GeoPoint | null) {
    intent.current.version++;
    setPending(false);
    onPick(next);
  }
  function locate() {
    const version = ++intent.current.version;
    setError("");
    if (!navigator.geolocation) {
      setError(
        "Location is unavailable. Search for a place or enter coordinates.",
      );
      return;
    }
    setPending(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        if (!intent.current.alive || version !== intent.current.version) return;
        onPick({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
        });
        setPending(false);
      },
      () => {
        if (!intent.current.alive || version !== intent.current.version) return;
        setPending(false);
        setError(
          "Location was not available. You can search for a place or enter coordinates instead.",
        );
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 },
    );
  }
  return (
    <div className="club-location-picker">
      <PlaceSearch
        label={`Find ${label.toLowerCase()}`}
        onChoose={(place) => {
          choose(place.point);
          onChoosePlace?.(place);
        }}
      />
      <button
        className="button"
        type="button"
        onClick={locate}
        disabled={!ready || pending}
      >
        <LocateFixed size={17} />
        {pending ? "Finding location…" : "Use current location"}
      </button>
      {error && (
        <p className="notice error" role="status">
          {error}
        </p>
      )}
      <div className="club-picker-map">
        <PickerMap point={point} label={label} onPick={choose} />
      </div>
      <p className="muted">
        Select a place, click the map to move the pin, or enter coordinates
        below.
      </p>
      <CoordinateFields
        key={point ? `${point.latitude}:${point.longitude}` : "empty"}
        label={label}
        point={point}
        onPick={choose}
      />
      {point && (
        <button
          className="button quiet"
          type="button"
          onClick={() => choose(null)}
        >
          Clear this pin
        </button>
      )}
    </div>
  );
}

// Manual coordinate entry is an accessible fallback when a map, device permission or provider is unavailable.
function CoordinateFields({
  label,
  point,
  onPick,
}: {
  label: string;
  point: GeoPoint | null;
  onPick: (point: GeoPoint) => void;
}) {
  const id = useId(),
    latitude = useRef<HTMLInputElement>(null),
    longitude = useRef<HTMLInputElement>(null);
  function apply() {
    if (!latitude.current || !longitude.current) return;
    if (!latitude.current.value || !longitude.current.value) {
      latitude.current.focus();
      return;
    }
    if (
      !latitude.current.reportValidity() ||
      !longitude.current.reportValidity()
    )
      return;
    onPick({
      latitude: latitude.current.valueAsNumber,
      longitude: longitude.current.valueAsNumber,
    });
  }
  return (
    <details className="coordinate-details">
      <summary>Enter coordinates manually</summary>
      <div
        className="coordinate-fields"
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            apply();
          }
        }}
      >
        <div className="field">
          <label htmlFor={`${id}-latitude`}>{label} latitude</label>
          <input
            id={`${id}-latitude`}
            type="number"
            min={-90}
            max={90}
            step="any"
            defaultValue={point?.latitude ?? ""}
            ref={latitude}
          />
        </div>
        <div className="field">
          <label htmlFor={`${id}-longitude`}>{label} longitude</label>
          <input
            id={`${id}-longitude`}
            type="number"
            min={-180}
            max={180}
            step="any"
            defaultValue={point?.longitude ?? ""}
            ref={longitude}
          />
        </div>
        <button className="button" type="button" onClick={apply}>
          Apply coordinates
        </button>
      </div>
    </details>
  );
}
