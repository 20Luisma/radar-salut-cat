/** Geographic coordinate in WGS84 decimal degrees. */
export interface GeoPoint {
  lat: number;
  lng: number;
}

/** Axis-aligned geographic bounding box in WGS84 decimal degrees. */
export interface BoundingBox {
  minLat: number;
  maxLat: number;
  minLng: number;
  maxLng: number;
}

/** Closed linear ring of `[lng, lat]` GeoJSON coordinates. */
export type GeoJsonRing = ReadonlyArray<readonly [number, number]>;

export interface GeoJsonPolygon {
  type: 'Polygon';
  coordinates: ReadonlyArray<GeoJsonRing>;
}

export interface GeoJsonMultiPolygon {
  type: 'MultiPolygon';
  coordinates: ReadonlyArray<ReadonlyArray<GeoJsonRing>>;
}

/** Basic Health Area (Àrea Bàsica de Salut) with boundary geometry. */
export interface AbsArea {
  code: string;
  name: string;
  healthSectorCode: string;
  healthSectorName: string;
  healthRegionCode: string;
  healthRegionName: string;
  geometry: GeoJsonMultiPolygon;
  centroid: GeoPoint;
  bbox: BoundingBox;
}

/** Official registered population summary for an ABS (CatSalut RCA). */
export interface AbsPopulation {
  absCode: string;
  absName: string;
  healthRegionName: string;
  year: number;
  totalPopulation: number;
  population65Plus: number;
  pct65Plus: number;
}

/** Supported indicator codes from Central de Resultats (Primary Care). */
export type PrimaryCareIndicatorCode =
  | 'APDG00101'
  | 'APDG00401'
  | 'APDG00601'
  | 'APDG00701'
  | 'APEE00101'
  | 'APEE00103'
  | 'APEE00202'
  | 'APEE00401'
  | 'APAD00201'
  | 'APAD00301'
  | 'APAD00401'
  | 'APEI00101'
  | 'APEI00201'
  | 'APEI00301'
  | 'APTI00101'
  | 'APTI00201';

export type PrimaryCareUnit = '%' | 'Persones' | '€' | 'Receptes';

export interface PrimaryCareIndicator {
  code: PrimaryCareIndicatorCode;
  name: string;
  year: number;
  unit: PrimaryCareUnit;
  value: number;
  numerator?: number;
  denominator?: number;
}

export interface PrimaryCareSummary {
  absCode: string;
  year: number;
  spendingPerCapitaEur: number | null;
  indicators: PrimaryCareIndicator[];
}

export type HealthFacilityCategory =
  | 'cap'
  | 'cuap'
  | 'hospital'
  | 'sociosanitari'
  | 'salut_mental'
  | 'cas'
  | 'altre';

export interface HealthFacility {
  id: string;
  name: string;
  category: HealthFacilityCategory;
  rawCategory: string;
  address: string;
  postalCode: string;
  municipality: string;
  comarca: string;
  phone: string | null;
  schedule: string | null;
  location: GeoPoint;
  distanceMeters?: number;
  updatedAt: string | null;
}

/**
 * Automated External Defibrillator (DEA) device.
 * Privacy note: the upstream `titular` field is intentionally excluded (GDPR).
 */
export interface DeaDevice {
  registrationId: string;
  centerName: string;
  physicalSpace: string | null;
  address: string;
  postalCode: string;
  municipality: string;
  comarca: string;
  province: string;
  location: GeoPoint;
  distanceMeters?: number;
}

export interface DatasetAttribution {
  datasetId: string;
  title: string;
  sourceUrl: string;
  publisher: string;
  license: string;
  updatedAt: string | null;
}

export type RepositoryResult<T> =
  | {
      ok: true;
      data: T;
      fromCache: boolean;
      stale: boolean;
      attribution: DatasetAttribution;
    }
  | {
      ok: false;
      data: null;
      fromCache: false;
      stale: false;
      error: string;
      attribution: DatasetAttribution;
    };

/** Comparative population benchmark against the Catalunya ABS average. */
export interface PopulationBenchmark {
  year: number;
  catalunyaAvgAbsPopulation: number;
  catalunyaPct65Plus: number;
  absCount: number;
  populationPercentile: number | null;
  agingPercentile: number | null;
  pct65DeltaPoints: number | null;
}

export interface IndicatorBenchmarkEntry {
  catalunyaValue: number;
  deltaValue: number;
  deltaPercent: number | null;
}

/** Comparative Central de Resultats benchmark against the Catalunya aggregate. */
export interface PrimaryCareBenchmark {
  year: number;
  catalunyaSpendingPerCapitaEur: number | null;
  spendingDeltaPercent: number | null;
  byIndicator: Partial<Record<PrimaryCareIndicatorCode, IndicatorBenchmarkEntry>>;
}

/** Nearest essential care facilities across Catalonia regardless of search radius. */
export interface NearestHealthResources {
  cap: (HealthFacility & { distanceMeters: number }) | null;
  cuap: (HealthFacility & { distanceMeters: number }) | null;
  hospital: (HealthFacility & { distanceMeters: number }) | null;
}

export type * from './sivicTypes.js';
