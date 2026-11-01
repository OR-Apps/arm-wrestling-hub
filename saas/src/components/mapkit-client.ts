"use client";

import type { MapKit } from "@apple/mapkit-loader";
import type { GeoPoint } from "../domain/discovery";

export const APPLE_MAPKIT_VERSION = "6.1.197";
export const MAP_UNAVAILABLE =
  "The map is unavailable right now. You can still browse the club list or try again later.";
let core: Promise<MapKit> | undefined;
const errorListeners = new Set<() => void>();

// Map tokens are transient in-memory capabilities restricted to this domain; never put them in URLs or browser storage.
async function freshToken() {
  const response = await fetch("/api/v1/maps/token", { cache: "no-store" });
  if (!response.ok) throw new Error(MAP_UNAVAILABLE);
  const result = await response.json();
  if (typeof result.token !== "string") throw new Error(MAP_UNAVAILABLE);
  return result.token as string;
}

function deadline<T>(work: Promise<T>, milliseconds = 18000): Promise<T> {
  let timeout: ReturnType<typeof setTimeout>;
  return Promise.race([
    work,
    new Promise<never>((_, reject) => {
      timeout = setTimeout(
        () => reject(new Error(MAP_UNAVAILABLE)),
        milliseconds,
      );
    }),
  ]).finally(() => clearTimeout(timeout));
}

// Load Apple's typed SDK only when a map/search is needed. A renewed token callback keeps an open map usable after five minutes.
export async function loadMapKit(libraries: string[] = ["map", "annotations"]) {
  if (!core) {
    core = deadline(
      (async () => {
        let initialToken = await freshToken();
        const { load } = await import("@apple/mapkit-loader");
        const sdk = await load({ version: APPLE_MAPKIT_VERSION });
        sdk.addEventListener("error", () => {
          for (const listener of errorListeners) listener();
        });
        sdk.init({
          language: navigator.language || "en-US",
          authorizationCallback: (done) => {
            if (initialToken) {
              done(initialToken);
              initialToken = "";
            } else {
              void freshToken()
                .then(done)
                .catch(() => {
                  for (const listener of errorListeners) listener();
                });
            }
          },
        });
        return sdk;
      })(),
    );
  }
  const sdk = await core;
  if (!sdk.load) throw new Error(MAP_UNAVAILABLE);
  return deadline(sdk.load(libraries));
}

export function listenForMapFailure(listener: () => void) {
  errorListeners.add(listener);
  return () => {
    errorListeners.delete(listener);
  };
}

export type PlaceChoice = {
  label: string;
  point: GeoPoint;
  city: string;
  region: string;
  country: string;
};

// Search happens only after the user submits a place query. Apple receives that query, not any account/profile contact fields.
export async function searchMapPlaces(query: string): Promise<PlaceChoice[]> {
  const sdk = await loadMapKit(["services"]);
  const search = new sdk.Search({
    language: navigator.language || "en-US",
    getsUserLocation: false,
    includeAddresses: true,
    includePointsOfInterest: false,
  });
  const result = await deadline(search.search(query.trim().slice(0, 150)));
  return result.places
    .flatMap((place) =>
      place.coordinate
        ? [
            {
              label: place.formattedAddress || place.name || "Selected place",
              point: {
                latitude: place.coordinate.latitude,
                longitude: place.coordinate.longitude,
              },
              city: place.locality || place.name || "",
              region: place.administrativeArea || "",
              country: place.countryCode || "",
            },
          ]
        : [],
    )
    .slice(0, 8);
}
