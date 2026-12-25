import { describe, expect, it } from 'vitest';
import {
  boundingBoxForRadius,
  computeBboxCentroid,
  computeMultiPolygonBbox,
  filterAndSortByDistance,
  findAbsForPoint,
  haversineMeters,
  isValidGeoPoint,
  isWithinCatalunya,
  pointInBoundingBox,
  pointInMultiPolygon,
  pointInRing
} from '../../src/domain/geo.js';
import type { GeoJsonMultiPolygon } from '../../src/domain/types.js';
import { FIXTURE_ABS_AREAS, FIXTURE_FACILITIES } from '../../src/infrastructure/fixtures/offlineFixtures.js';

describe('domain geo helpers', () => {
  it('validates coordinates and Catalunya bounds', () => {
    expect(isValidGeoPoint({ lat: 41.3888, lng: 2.1618 })).toBe(true);
    expect(isValidGeoPoint({ lat: 95, lng: 2.16 })).toBe(false);
    expect(isValidGeoPoint({ lat: Number.NaN, lng: 2.16 })).toBe(false);

    expect(isWithinCatalunya({ lat: 41.3888, lng: 2.1618 })).toBe(true);
    expect(isWithinCatalunya({ lat: 40.4168, lng: -3.7038 })).toBe(false);
  });

  it('computes Haversine distance accurately', () => {
    const bcn = { lat: 41.3874, lng: 2.1686 };
    const girona = { lat: 41.9794, lng: 2.8214 };
    expect(haversineMeters(bcn, bcn)).toBe(0);
    const dist = haversineMeters(bcn, girona);
    expect(dist).toBeGreaterThan(80_000);
    expect(dist).toBeLessThan(90_000);
  });

  it('computes bounding boxes and centroids', () => {
    const center = { lat: 41.39, lng: 2.17 };
    const bbox = boundingBoxForRadius(center, 1_000);
    expect(pointInBoundingBox(center, bbox)).toBe(true);
    expect(bbox.minLat).toBeLessThan(center.lat);
    expect(bbox.maxLat).toBeGreaterThan(center.lat);

    const emptyGeom: GeoJsonMultiPolygon = { type: 'MultiPolygon', coordinates: [] };
    expect(computeMultiPolygonBbox(emptyGeom)).toEqual({ minLat: 0, maxLat: 0, minLng: 0, maxLng: 0 });
    expect(computeBboxCentroid({ minLat: 41, maxLat: 42, minLng: 1, maxLng: 3 })).toEqual({
      lat: 41.5,
      lng: 2
    });
  });

  it('handles point-in-ring and MultiPolygon with holes', () => {
    const outer = [
      [0, 0],
      [10, 0],
      [10, 10],
      [0, 10],
      [0, 0]
    ] as const;
    const hole = [
      [3, 3],
      [7, 3],
      [7, 7],
      [3, 7],
      [3, 3]
    ] as const;
    const donut: GeoJsonMultiPolygon = { type: 'MultiPolygon', coordinates: [[outer, hole]] };

    expect(pointInRing({ lat: 1, lng: 1 }, outer)).toBe(true);
    expect(pointInMultiPolygon({ lat: 1, lng: 1 }, donut)).toBe(true);
    expect(pointInMultiPolygon({ lat: 5, lng: 5 }, donut)).toBe(false);
    expect(pointInMultiPolygon({ lat: 12, lng: 12 }, donut)).toBe(false);
  });

  it('finds matching ABS for fixture points and returns null outside', () => {
    expect(findAbsForPoint({ lat: 41.3888, lng: 2.1618 }, FIXTURE_ABS_AREAS)?.code).toBe('054');
    expect(findAbsForPoint({ lat: 41.9818, lng: 2.8237 }, FIXTURE_ABS_AREAS)?.code).toBe('121');
    expect(findAbsForPoint({ lat: 41.7875, lng: 1.0977 }, FIXTURE_ABS_AREAS)?.code).toBe('001');
    expect(findAbsForPoint({ lat: 40.4168, lng: -3.7038 }, FIXTURE_ABS_AREAS)).toBeNull();
    expect(findAbsForPoint({ lat: Number.NaN, lng: 2 }, FIXTURE_ABS_AREAS)).toBeNull();
  });

  it('filters, annotates, sorts, and limits nearby items', () => {
    const bcnCenter = { lat: 41.3965, lng: 2.1748 };
    const nearby = filterAndSortByDistance(FIXTURE_FACILITIES, bcnCenter, 3_000, 2);
    expect(nearby).toHaveLength(2);
    expect(nearby[0]?.id).toBe('fx-cap-bcn-1');
    expect(nearby[0]?.distanceMeters).toBe(0);
    expect(nearby[1]?.distanceMeters).toBeGreaterThan(0);

    const allInBcn = filterAndSortByDistance(FIXTURE_FACILITIES, bcnCenter, 5_000);
    expect(allInBcn).toHaveLength(3);
  });
});
