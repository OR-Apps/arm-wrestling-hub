"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type {
  Map as NativeMap,
  MapKit,
  Annotation,
  MapAnnotationSelectionEvent,
  MapEvent,
} from "@apple/mapkit-loader";
import { MapPinOff, Minus, Plus } from "lucide-react";
import {
  regionBounds,
  WORLD_CAMERA,
  type MapCamera,
  type DiscoveryFeature,
  type GeoBounds,
  type GeoPoint,
} from "../domain/discovery";
import {
  loadMapKit,
  listenForMapFailure,
  MAP_UNAVAILABLE,
} from "./mapkit-client";

type MapState = { sdk: MapKit; map: NativeMap };
type MarkerData = { clubId?: string; clusterMembers?: Annotation[] };

// The hook owns only a provider instance. Club data stays public and editor coordinates stay inside their separate picker component.
function useAppleMap(
  camera: MapCamera,
  onMove?: (bounds: GeoBounds, center: GeoPoint, userDriven: boolean) => void,
) {
  const container = useRef<HTMLDivElement>(null),
    callbacks = useRef({ onMove }),
    initialCamera = useRef(camera),
    userIntent = useRef(false);
  const controller = useRef<MapState | null>(null);
  const [ready, setReady] = useState(false),
    [error, setError] = useState("");
  useEffect(() => {
    callbacks.current = { onMove };
  }, [onMove]);
  useEffect(() => {
    let alive = true,
      instance: NativeMap | undefined,
      observer: MutationObserver | undefined;
    const fail = () => {
      if (alive) setError(MAP_UNAVAILABLE);
    };
    const stopErrors = listenForMapFailure(fail);
    void loadMapKit()
      .then((sdk) => {
        if (!alive || !container.current) return;
        const initial = initialCamera.current;
        instance = new sdk.Map(container.current, {
          colorScheme:
            document.documentElement.dataset.theme === "light"
              ? "light"
              : "dark",
          showsZoomControl: false,
          showsMapTypeControl: false,
          isRotationEnabled: false,
          region: new sdk.CoordinateRegion(
            new sdk.Coordinate(
              initial.center.latitude,
              initial.center.longitude,
            ),
            new sdk.CoordinateSpan(
              initial.latitudeDelta,
              initial.longitudeDelta,
            ),
          ),
        });
        const map = instance;
        map.addEventListener("region-change-end", () => {
          if (!alive) return;
          const region = map.region,
            center = {
              latitude: region.center.latitude,
              longitude: region.center.longitude,
            };
          callbacks.current.onMove?.(
            regionBounds(
              center,
              region.span.latitudeDelta,
              region.span.longitudeDelta,
            ),
            center,
            userIntent.current,
          );
          userIntent.current = false;
        });
        observer = new MutationObserver(() => {
          map.colorScheme =
            document.documentElement.dataset.theme === "light"
              ? "light"
              : "dark";
        });
        observer.observe(document.documentElement, {
          attributes: true,
          attributeFilter: ["data-theme"],
        });
        controller.current = { sdk, map };
        setReady(true);
      })
      .catch(fail);
    return () => {
      alive = false;
      stopErrors();
      observer?.disconnect();
      instance?.destroy();
      controller.current = null;
    };
  }, []);
  useEffect(() => {
    const state = controller.current;
    if (!state) return;
    userIntent.current = false;
    state.map.setRegionAnimated(
      new state.sdk.CoordinateRegion(
        new state.sdk.Coordinate(
          camera.center.latitude,
          camera.center.longitude,
        ),
        new state.sdk.CoordinateSpan(
          camera.latitudeDelta,
          camera.longitudeDelta,
        ),
      ),
      !matchMedia("(prefers-reduced-motion: reduce)").matches,
    );
  }, [camera, ready]);
  const zoom = (factor: number) => {
    const state = controller.current;
    if (!state) return;
    userIntent.current = true;
    const region = state.map.region;
    state.map.setRegionAnimated(
      new state.sdk.CoordinateRegion(
        region.center,
        new state.sdk.CoordinateSpan(
          Math.min(150, region.span.latitudeDelta * factor),
          Math.min(360, region.span.longitudeDelta * factor),
        ),
      ),
      !matchMedia("(prefers-reduced-motion: reduce)").matches,
    );
  };
  // Expose an imperative operation, not a mutable SDK object as React state or hook-returned data.
  const run = useCallback((work: (value: MapState) => void | (() => void)) => {
    const value = controller.current;
    return value ? work(value) : undefined;
  }, []);
  return {
    container,
    run,
    ready,
    error,
    zoom,
    intent: () => {
      userIntent.current = true;
    },
  };
}

// Public markers and selected list cards use the same identifiers. Native clusters contain only consented public coordinates.
export function ClubMap({
  features,
  camera,
  selectedId,
  onSelect,
  onMove,
}: {
  features: DiscoveryFeature[];
  camera: MapCamera;
  selectedId: string | null;
  onSelect: (id: string) => void;
  onMove: (bounds: GeoBounds, center: GeoPoint, userDriven: boolean) => void;
}) {
  const { container, run, ready, error, zoom, intent } = useAppleMap(
      camera,
      onMove,
    ),
    markers = useRef<Annotation[]>([]),
    select = useRef(onSelect);
  useEffect(() => {
    select.current = onSelect;
  }, [onSelect]);
  useEffect(
    () =>
      run((state) => {
        const { map, sdk } = state;
        map.annotationForCluster = (cluster) =>
          new sdk.MarkerAnnotation(cluster.coordinate, {
            color: "#8b5cf6",
            glyphText: String(cluster.memberAnnotations.length),
            title: `${cluster.memberAnnotations.length} clubs`,
            data: { clusterMembers: cluster.memberAnnotations },
          });
        const chosen = (event: Event) => {
          const annotation = (event as MapAnnotationSelectionEvent).annotation;
          if (!annotation) return;
          const data = annotation.data as MarkerData | undefined;
          if (Array.isArray(data?.clusterMembers)) {
            map.showItems(data.clusterMembers, {
              animate: !matchMedia("(prefers-reduced-motion: reduce)").matches,
            });
            return;
          }
          if (typeof data?.clubId === "string") select.current(data.clubId);
        };
        map.addEventListener("select", chosen);
        return () => {
          map.removeEventListener("select", chosen);
        };
      }),
    [ready, run],
  );
  useEffect(
    () =>
      run((state) => {
        state.map.removeAnnotations(markers.current);
        markers.current = features.map(
          (feature) =>
            new state.sdk.MarkerAnnotation(
              new state.sdk.Coordinate(
                feature.location.latitude,
                feature.location.longitude,
              ),
              {
                title: feature.title,
                subtitle: feature.approximate
                  ? `${feature.locationLabel} · Approximate area`
                  : feature.locationLabel,
                glyphText: feature.title.slice(0, 2).toUpperCase(),
                color: "#22d3ee",
                clusteringIdentifier: "club",
                data: { clubId: feature.id },
              },
            ),
        );
        state.map.addAnnotations(markers.current);
      }),
    [ready, run, features],
  );
  useEffect(
    () =>
      run((state) => {
        const marker =
          markers.current.find(
            (item) =>
              (item.data as MarkerData | undefined)?.clubId === selectedId,
          ) ?? null;
        if (state.map.selectedAnnotation !== marker)
          state.map.selectedAnnotation = marker;
      }),
    [selectedId, ready, run, features],
  );
  return (
    <MapFrame
      label="Club discovery map"
      error={error}
      ready={ready}
      container={container}
      onIntent={intent}
      zoom={zoom}
    />
  );
}

// This variant is mounted only in an authorized club editor; it never adds private pins to the discovery marker collection.
export function LocationPickerMap({
  point,
  label,
  onPick,
}: {
  point: GeoPoint | null;
  label: string;
  onPick: (point: GeoPoint) => void;
}) {
  const [camera] = useState<MapCamera>(() =>
    point
      ? { center: point, latitudeDelta: 0.2, longitudeDelta: 0.3, sequence: 0 }
      : WORLD_CAMERA,
  );
  const { container, run, ready, error, zoom, intent } = useAppleMap(camera),
    pick = useRef(onPick),
    marker = useRef<Annotation | null>(null),
    hadPoint = useRef(!!point);
  useEffect(() => {
    pick.current = onPick;
  }, [onPick]);
  useEffect(
    () =>
      run((state) => {
        const handler = (event: Event) => {
          const coordinate = state.map.convertPointOnPageToCoordinate(
            (event as MapEvent).pointOnPage,
          );
          pick.current({
            latitude: coordinate.latitude,
            longitude: coordinate.longitude,
          });
        };
        state.map.addEventListener("single-tap", handler);
        return () => {
          state.map.removeEventListener("single-tap", handler);
        };
      }),
    [ready, run],
  );
  useEffect(
    () =>
      run((state) => {
        if (marker.current) state.map.removeAnnotation(marker.current);
        marker.current = null;
        if (point) {
          marker.current = new state.sdk.MarkerAnnotation(
            new state.sdk.Coordinate(point.latitude, point.longitude),
            { title: label, color: "#22d3ee" },
          );
          state.map.addAnnotation(marker.current);
          if (!hadPoint.current) {
            state.map.setRegionAnimated(
              new state.sdk.CoordinateRegion(
                marker.current.coordinate,
                new state.sdk.CoordinateSpan(0.2, 0.3),
              ),
              false,
            );
          } else state.map.setCenterAnimated(marker.current.coordinate, false);
        }
        hadPoint.current = !!point;
      }),
    [point, label, ready, run],
  );
  return (
    <MapFrame
      label={label}
      error={error}
      ready={ready}
      container={container}
      onIntent={intent}
      zoom={zoom}
    />
  );
}

// A visible list/coordinate fallback remains available outside the map. Failure never erases search or editor state.
function MapFrame({
  label,
  error,
  ready,
  container,
  onIntent,
  zoom,
}: {
  label: string;
  error: string;
  ready: boolean;
  container: React.RefObject<HTMLDivElement | null>;
  onIntent: () => void;
  zoom: (factor: number) => void;
}) {
  return (
    <div
      className="apple-map-frame"
      role="region"
      aria-label={label}
      aria-busy={!ready && !error}
      onPointerDownCapture={onIntent}
      onWheelCapture={onIntent}
      onKeyDownCapture={(event) => {
        if (
          [
            "ArrowLeft",
            "ArrowRight",
            "ArrowUp",
            "ArrowDown",
            "+",
            "-",
          ].includes(event.key)
        )
          onIntent();
      }}
    >
      <div className="apple-map-canvas" ref={container} />
      {!ready && !error && (
        <p className="map-loading" role="status">
          Loading map…
        </p>
      )}
      {error && (
        <div className="map-unavailable" role="status">
          <MapPinOff size={30} />
          <strong>Map unavailable</strong>
          <p>{error}</p>
          <button
            type="button"
            className="button"
            onClick={() => window.location.reload()}
          >
            Reload page
          </button>
        </div>
      )}
      {ready && !error && (
        <div className="map-zoom-controls" aria-label="Map zoom">
          <button
            type="button"
            className="button"
            aria-label="Zoom in"
            onClick={() => zoom(0.5)}
          >
            <Plus size={20} />
          </button>
          <button
            type="button"
            className="button"
            aria-label="Zoom out"
            onClick={() => zoom(2)}
          >
            <Minus size={20} />
          </button>
        </div>
      )}
    </div>
  );
}
