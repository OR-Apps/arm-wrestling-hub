export type GeoPoint = { latitude: number; longitude: number };
export type GeoBounds = {
  west: number;
  south: number;
  east: number;
  north: number;
};
export type DistanceUnit = "mi" | "km";
export type MapCamera = {
  center: GeoPoint;
  latitudeDelta: number;
  longitudeDelta: number;
  sequence: number;
};
export const WORLD_CAMERA: MapCamera = {
  center: { latitude: 0, longitude: 0 },
  latitudeDelta: 150,
  longitudeDelta: 360,
  sequence: 0,
};

// Public discovery features contain only the consented public point; venue and account fields never belong here.
export type DiscoveryFeature = {
  kind: "club";
  id: string;
  title: string;
  location: GeoPoint;
  locationLabel: string;
  approximate: boolean;
  memberCount: number;
  distanceMeters: number | null;
  href: string;
};

// Approximate locations are an independently chosen area, snapped to a visible grid rather than copied from a private venue.
export function publicClubPoint(
  point: GeoPoint,
  approximate: boolean,
): GeoPoint {
  const quantize = (value: number) =>
    Number((Math.round(value * 20) / 20).toFixed(2));
  return approximate
    ? {
        latitude: quantize(point.latitude),
        longitude: quantize(point.longitude),
      }
    : { ...point };
}

// Unit conversion changes presentation only; server spatial queries use meters and canonical worldwide coordinates.
export function distanceLabel(meters: number | null, unit: DistanceUnit) {
  if (meters === null) return "";
  const amount = meters / (unit === "mi" ? 1609.344 : 1000);
  return `${amount < 10 ? amount.toFixed(1) : Math.round(amount)} ${unit}`;
}

// Crossing the antimeridian is a valid viewport; ordinary west<=east assumptions would drop nearby Pacific clubs.
export function withinBounds(point: GeoPoint, bounds: GeoBounds) {
  return (
    point.latitude >= bounds.south &&
    point.latitude <= bounds.north &&
    (bounds.west <= bounds.east
      ? point.longitude >= bounds.west && point.longitude <= bounds.east
      : point.longitude >= bounds.west || point.longitude <= bounds.east)
  );
}

// Normalize provider camera regions once, preserving dateline-crossing viewports instead of sorting their longitudes.
export function regionBounds(
  center: GeoPoint,
  latitudeDelta: number,
  longitudeDelta: number,
): GeoBounds {
  const wrap = (value: number) => ((((value + 180) % 360) + 360) % 360) - 180;
  return {
    south: Math.max(-90, center.latitude - latitudeDelta / 2),
    north: Math.min(90, center.latitude + latitudeDelta / 2),
    west:
      longitudeDelta >= 360
        ? -180
        : wrap(center.longitude - longitudeDelta / 2),
    east:
      longitudeDelta >= 360 ? 180 : wrap(center.longitude + longitudeDelta / 2),
  };
}
