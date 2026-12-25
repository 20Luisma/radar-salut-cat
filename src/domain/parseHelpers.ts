import { isValidGeoPoint } from './geo.js';
import type { GeoJsonMultiPolygon, GeoJsonRing, GeoPoint } from './types.js';

/** Rounds a numeric value to two decimal places. */
export function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

/** Converts string or numeric values to a trimmed string, otherwise empty string. */
export function asTrimmedString(raw: unknown): string {
  if (typeof raw === 'string') return raw.trim();
  if (typeof raw === 'number') return String(raw);
  return '';
}

/** Converts a value to a non-empty trimmed string or `null`. */
export function asOptionalString(raw: unknown): string | null {
  const value = asTrimmedString(raw);
  return value.length > 0 ? value : null;
}

/** Converts finite numeric values or numeric strings to `number`, otherwise `null`. */
export function asFiniteNumber(raw: unknown): number | null {
  if (typeof raw === 'number') {
    return Number.isFinite(raw) ? raw : null;
  }
  if (typeof raw === 'string' && raw.trim().length > 0) {
    const parsed = Number(raw);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function parseRing(raw: unknown): GeoJsonRing | null {
  if (!Array.isArray(raw)) return null;
  const ring: Array<readonly [number, number]> = [];
  for (const coord of raw) {
    if (!Array.isArray(coord) || coord.length < 2) return null;
    const lng = asFiniteNumber(coord[0]);
    const lat = asFiniteNumber(coord[1]);
    if (lng === null || lat === null || !isValidGeoPoint({ lat, lng })) return null;
    ring.push([lng, lat]);
  }
  return ring.length >= 3 ? ring : null;
}

function parsePolygonRings(raw: unknown): ReadonlyArray<GeoJsonRing> | null {
  if (!Array.isArray(raw)) return null;
  const rings: GeoJsonRing[] = [];
  for (const rawRing of raw) {
    const ring = parseRing(rawRing);
    if (!ring) return null;
    rings.push(ring);
  }
  return rings.length > 0 ? rings : null;
}

/** Parses a GeoJSON `Polygon` or `MultiPolygon` into a normalized `GeoJsonMultiPolygon`. */
export function parseMultiPolygon(raw: unknown): GeoJsonMultiPolygon | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const geom = raw as { type?: unknown; coordinates?: unknown };
  if (geom.type === 'Polygon') {
    const rings = parsePolygonRings(geom.coordinates);
    return rings ? { type: 'MultiPolygon', coordinates: [rings] } : null;
  }
  if (geom.type !== 'MultiPolygon' || !Array.isArray(geom.coordinates)) {
    return null;
  }
  const polygons: Array<ReadonlyArray<GeoJsonRing>> = [];
  for (const rawPoly of geom.coordinates) {
    const rings = parsePolygonRings(rawPoly);
    if (!rings) return null;
    polygons.push(rings);
  }
  return polygons.length > 0 ? { type: 'MultiPolygon', coordinates: polygons } : null;
}

/** Extracts a valid WGS84 `GeoPoint` from scalar fields or a GeoJSON Point fallback. */
export function extractPoint(
  latRaw: unknown,
  lngRaw: unknown,
  geoJsonPoint: unknown
): GeoPoint | null {
  const lat = asFiniteNumber(latRaw);
  const lng = asFiniteNumber(lngRaw);
  if (lat !== null && lng !== null && isValidGeoPoint({ lat, lng })) {
    return { lat, lng };
  }
  if (typeof geoJsonPoint !== 'object' || geoJsonPoint === null) {
    return null;
  }
  const coords = (geoJsonPoint as { coordinates?: unknown }).coordinates;
  if (!Array.isArray(coords) || coords.length < 2) {
    return null;
  }
  const geoLng = asFiniteNumber(coords[0]);
  const geoLat = asFiniteNumber(coords[1]);
  if (geoLat !== null && geoLng !== null && isValidGeoPoint({ lat: geoLat, lng: geoLng })) {
    return { lat: geoLat, lng: geoLng };
  }
  return null;
}

/** Normalizes an ABS code to a 3-digit zero-padded string when numeric. */
export function normalizeAbsCode(raw: unknown): string | null {
  const trimmed = asTrimmedString(raw);
  if (trimmed.length === 0) return null;
  return /^\d+$/.test(trimmed) ? trimmed.padStart(3, '0') : trimmed;
}
