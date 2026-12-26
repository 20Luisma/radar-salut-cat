import type { DatasetAttribution, PrimaryCareIndicatorCode } from '../../domain/types.js';

export const SOCRATA_BASE_URL = 'https://analisi.transparenciacatalunya.cat';

/** Verified official Socrata dataset identifiers on Transparència Catalunya. */
export const DATASET_IDS = {
  ABS_AREAS: 'tqzv-uu8e',
  ABS_POPULATION: 'ftq4-h9vk',
  PRIMARY_CARE: 'tt92-bngg',
  SIVIC_INFECTIONS: '44sy-txnv',
  SIVIC_VACCINATION: 'hxw8-ertk',
  HEALTH_FACILITIES: '8gmd-gz7i',
  DEA_DEVICES: 'wpud-ukyg'
} as const;

export const PRIMARY_CARE_INDICATOR_CODES: readonly PrimaryCareIndicatorCode[] = [
  'APDG00101',
  'APDG00401',
  'APDG00601',
  'APDG00701',
  'APEE00101',
  'APEE00103',
  'APEE00202',
  'APEE00401',
  'APAD00201',
  'APAD00301',
  'APAD00401',
  'APEI00101',
  'APEI00201',
  'APEI00301',
  'APTI00101',
  'APTI00201'
];

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

export const CACHE_TTL_MS = {
  ABS_AREAS: 7 * DAY_MS,
  ABS_POPULATION: 7 * DAY_MS,
  PRIMARY_CARE: DAY_MS,
  SIVIC_INFECTIONS: 6 * HOUR_MS,
  SIVIC_VACCINATION: 12 * HOUR_MS,
  HEALTH_FACILITIES: DAY_MS,
  DEA_DEVICES: 12 * HOUR_MS
} as const;

/** Builds official CC BY 4.0 dataset attribution metadata. */
export function buildAttribution(
  datasetId: string,
  title: string,
  updatedAt: string | null = null
): DatasetAttribution {
  return {
    datasetId,
    title,
    sourceUrl: `${SOCRATA_BASE_URL}/d/${datasetId}`,
    publisher: 'Generalitat de Catalunya — Departament de Salut / CatSalut',
    license: 'CC BY 4.0',
    updatedAt
  };
}
