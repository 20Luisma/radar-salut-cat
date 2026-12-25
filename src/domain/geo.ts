import type { AbsArea, BoundingBox, GeoJsonMultiPolygon, GeoJsonRing, GeoPoint } from './types.js';

const EARTH_RADIUS_METERS = 6_371_000;
const DEG_TO_RAD = Math.PI / 180;
const MIN_METERS_PER_DEGREE_LAT = 110_574;
const METERS_PER_DEGREE_LNG_EQ = 111_320;

/** Approximate geographic bounds covering Catalunya. */
export const CATALUNYA_BOUNDS: BoundingBox = {
  minLat: 40.45,
  maxLat: 42.95,
  minLng: 0.1,
  maxLng: 3.4
};

/** Validates that a point has finite WGS84 coordinates. */
export function isValidGeoPoint(point: GeoPoint): boolean {
  return (
    Number.isFinite(point.lat) &&
    Number.isFinite(point.lng) &&
    point.lat >= -90 &&
    point.lat <= 90 &&
    point.lng >= -180 &&
    point.lng <= 180
  );
}

/** Checks whether a valid point lies within Catalunya's bounding box. */
export function isWithinCatalunya(point: GeoPoint): boolean {
  return isValidGeoPoint(point) && pointInBoundingBox(point, CATALUNYA_BOUNDS);
}

/** Computes great-circle Haversine distance in rounded meters. */
export function haversineMeters(a: GeoPoint, b: GeoPoint): number {
  const dLat = (b.lat - a.lat) * DEG_TO_RAD;
  const dLng = (b.lng - a.lng) * DEG_TO_RAD;
  const lat1 = a.lat * DEG_TO_RAD;
  const lat2 = b.lat * DEG_TO_RAD;
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h = sinLat * sinLat + Math.cos(lat1) * Math.cos(lat2) * sinLng * sinLng;
  const c = 2 * Math.atan2(Math.sqrt(h), Math.sqrt(Math.max(0, 1 - h)));
  return Math.round(EARTH_RADIUS_METERS * c);
}

/** Computes a conservative spherical bounding box around a center point for a radius in meters. */
export function boundingBoxForRadius(center: GeoPoint, radiusMeters: number): BoundingBox {
  const safeRadius = Math.max(0, radiusMeters) + 1;
  const deltaLat = safeRadius / MIN_METERS_PER_DEGREE_LAT;
  const minLat = Math.max(-90, center.lat - deltaLat);
  const maxLat = Math.min(90, center.lat + deltaLat);
  const maxAbsLat = Math.min(89, Math.max(Math.abs(minLat), Math.abs(maxLat)));
  const cosLat = Math.max(0.01, Math.cos(maxAbsLat * DEG_TO_RAD));
  const deltaLng = safeRadius / (METERS_PER_DEGREE_LNG_EQ * cosLat);
  return {
    minLat,
    maxLat,
    minLng: Math.max(-180, center.lng - deltaLng),
    maxLng: Math.min(180, center.lng + deltaLng)
  };
}

/** Computes the bounding box enclosing all coordinates of a MultiPolygon. */
export function computeMultiPolygonBbox(geometry: GeoJsonMultiPolygon): BoundingBox {
  let minLat = Infinity;
  let maxLat = -Infinity;
  let minLng = Infinity;
  let maxLng = -Infinity;

  for (const polygon of geometry.coordinates) {
    for (const ring of polygon) {
      for (const coord of ring) {
        const lng = coord[0];
        const lat = coord[1];
        if (lng < minLng) minLng = lng;
        if (lng > maxLng) maxLng = lng;
        if (lat < minLat) minLat = lat;
        if (lat > maxLat) maxLat = lat;
      }
    }
  }

  if (!Number.isFinite(minLat)) {
    return { minLat: 0, maxLat: 0, minLng: 0, maxLng: 0 };
  }
  return { minLat, maxLat, minLng, maxLng };
}

/** Computes the midpoint centroid of a bounding box rounded to 6 decimals. */
export function computeBboxCentroid(bbox: BoundingBox): GeoPoint {
  return {
    lat: Number(((bbox.minLat + bbox.maxLat) / 2).toFixed(6)),
    lng: Number(((bbox.minLng + bbox.maxLng) / 2).toFixed(6))
  };
}

/** Checks whether a point lies inside or on the boundary of a bounding box. */
export function pointInBoundingBox(point: GeoPoint, bbox: BoundingBox): boolean {
  return (
    point.lat >= bbox.minLat &&
    point.lat <= bbox.maxLat &&
    point.lng >= bbox.minLng &&
    point.lng <= bbox.maxLng
  );
}

/** Ray-casting point-in-ring test over `[lng, lat]` GeoJSON coordinates. */
export function pointInRing(point: GeoPoint, ring: GeoJsonRing): boolean {
  let inside = false;
  const count = ring.length;
  for (let i = 0, j = count - 1; i < count; j = i++) {
    const curr = ring[i];
    const prev = ring[j];
    if (!curr || !prev) continue;
    const xi = curr[0];
    const yi = curr[1];
    const xj = prev[0];
    const yj = prev[1];
    const crossesLat = (yi > point.lat) !== (yj > point.lat);
    if (!crossesLat) continue;
    const intersectLng = ((xj - xi) * (point.lat - yi)) / (yj - yi) + xi;
    if (point.lng < intersectLng) {
      inside = !inside;
    }
  }
  return inside;
}

/** Checks whether a point lies inside any polygon of a MultiPolygon excluding holes. */
export function pointInMultiPolygon(point: GeoPoint, geometry: GeoJsonMultiPolygon): boolean {
  for (const polygon of geometry.coordinates) {
    const outer = polygon[0];
    if (!outer || !pointInRing(point, outer)) {
      continue;
    }
    let inHole = false;
    for (let h = 1; h < polygon.length; h++) {
      const hole = polygon[h];
      if (hole && pointInRing(point, hole)) {
        inHole = true;
        break;
      }
    }
    if (!inHole) {
      return true;
    }
  }
  return false;
}

/** Finds the first ABS whose boundary contains the provided geographic point. */
export function findAbsForPoint(point: GeoPoint, areas: readonly AbsArea[]): AbsArea | null {
  if (!isValidGeoPoint(point)) {
    return null;
  }
  for (const area of areas) {
    if (pointInBoundingBox(point, area.bbox) && pointInMultiPolygon(point, area.geometry)) {
      return area;
    }
  }
  return null;
}

/** Filters items within `radiusMeters`, attaches `distanceMeters`, and sorts ascending. */
export function filterAndSortByDistance<T extends { location: GeoPoint }>(
  items: readonly T[],
  center: GeoPoint,
  radiusMeters: number,
  limit?: number
): Array<T & { distanceMeters: number }> {
  const results: Array<T & { distanceMeters: number }> = [];
  for (const item of items) {
    const distanceMeters = haversineMeters(center, item.location);
    if (distanceMeters <= radiusMeters) {
      results.push({ ...item, distanceMeters });
    }
  }
  results.sort((a, b) => a.distanceMeters - b.distanceMeters);
  return limit !== undefined && limit >= 0 ? results.slice(0, limit) : results;
}
