import { computeBboxCentroid, computeMultiPolygonBbox } from './geo.js';
import {
  asFiniteNumber,
  asTrimmedString,
  normalizeAbsCode,
  parseMultiPolygon,
  round2
} from './parseHelpers.js';
import type {
  AbsArea,
  AbsPopulation,
  PrimaryCareIndicator,
  PrimaryCareIndicatorCode,
  PrimaryCareSummary,
  PrimaryCareUnit
} from './types.js';

export { normalizeAbsCode } from './parseHelpers.js';
export {
  classifyFacilityCategory,
  extractSchedule,
  parseDeaRow,
  parseFacilityRow
} from './resourceNormalizers.js';

const PERCENT_INDICATOR_CODES = new Set<PrimaryCareIndicatorCode>([
  'APDG00601',
  'APDG00701',
  'APEE00101',
  'APEE00103',
  'APEE00202',
  'APEE00401',
  'APAD00201',
  'APAD00301',
  'APAD00401',
  'APTI00101',
  'APTI00201'
]);

const RATIO_INDICATOR_UNITS: Partial<Record<PrimaryCareIndicatorCode, PrimaryCareUnit>> = {
  APEI00101: '€',
  APEI00201: 'Receptes',
  APEI00301: '€'
};

const ADDITIVE_INDICATOR_UNITS: Partial<Record<PrimaryCareIndicatorCode, PrimaryCareUnit>> = {
  APDG00101: 'Persones',
  APDG00401: '€'
};

const ALL_INDICATOR_CODES = new Set<string>([
  ...PERCENT_INDICATOR_CODES,
  ...Object.keys(RATIO_INDICATOR_UNITS),
  ...Object.keys(ADDITIVE_INDICATOR_UNITS)
]);

/** Parses a raw Socrata row from dataset `tqzv-uu8e` into an `AbsArea`. */
export function parseAbsRow(row: Record<string, unknown>): AbsArea | null {
  const code = normalizeAbsCode(row['codi']);
  const name = asTrimmedString(row['nom']);
  const geometry = parseMultiPolygon(row['geometry']);
  if (!code || !name || !geometry) return null;

  const bbox = computeMultiPolygonBbox(geometry);
  return {
    code,
    name,
    healthSectorCode: asTrimmedString(row['codi_sector_sanitari']),
    healthSectorName: asTrimmedString(row['nom_sector_sanitari']),
    healthRegionCode: asTrimmedString(row['codi_regio_sanitaria']),
    healthRegionName: asTrimmedString(row['nom_regio_sanitaria']),
    geometry,
    centroid: computeBboxCentroid(bbox),
    bbox
  };
}

/** Builds an ABS population dictionary from aggregated `ftq4-h9vk` total and 65+ rows. */
export function buildAbsPopulationMap(
  totalRows: readonly Record<string, unknown>[],
  seniorRows: readonly Record<string, unknown>[],
  year: number
): Record<string, AbsPopulation> {
  const seniorsByAbs = new Map<string, number>();
  for (const row of seniorRows) {
    const code = normalizeAbsCode(row['abs_codi']);
    const pop = asFiniteNumber(row['poblacio_65_mes'] ?? row['sum_poblacio_oficial']) ?? 0;
    if (code) seniorsByAbs.set(code, (seniorsByAbs.get(code) ?? 0) + pop);
  }

  const map: Record<string, AbsPopulation> = {};
  for (const row of totalRows) {
    const code = normalizeAbsCode(row['abs_codi']);
    if (!code) continue;
    const totalPopulation = Math.round(
      asFiniteNumber(row['poblacio_total'] ?? row['sum_poblacio_oficial']) ?? 0
    );
    const population65Plus = Math.round(seniorsByAbs.get(code) ?? 0);
    const pct65Plus = totalPopulation > 0 ? round2((population65Plus / totalPopulation) * 100) : 0;
    map[code] = {
      absCode: code,
      absName: asTrimmedString(row['abs_nom']),
      healthRegionName: asTrimmedString(row['rs_nom']),
      year,
      totalPopulation,
      population65Plus,
      pct65Plus
    };
  }
  return map;
}

interface IndicatorAccumulator {
  name: string;
  n: number;
  hasN: boolean;
  d: number;
  ind0: number;
  hasInd0: boolean;
}

/** Aggregates raw Central de Resultats rows (`tt92-bngg`) using exact `n/d` sums. */
export function aggregatePrimaryCareIndicators(
  absCode: string,
  rows: readonly Record<string, unknown>[]
): PrimaryCareSummary | null {
  const validRows: Array<{
    year: number;
    code: PrimaryCareIndicatorCode;
    name: string;
    variable: string;
    value: number;
  }> = [];

  for (const row of rows) {
    const code = asTrimmedString(row['codi_indicador']);
    const year = asFiniteNumber(row['any']);
    const value = asFiniteNumber(row['sum_valor'] ?? row['valor']);
    if (!ALL_INDICATOR_CODES.has(code) || year === null || value === null) continue;
    validRows.push({
      year,
      code: code as PrimaryCareIndicatorCode,
      name: asTrimmedString(row['indicador']),
      variable: asTrimmedString(row['nom_variable']),
      value
    });
  }

  if (validRows.length === 0) return null;
  const latestYear = Math.max(...validRows.map((entry) => entry.year));
  const buckets = new Map<PrimaryCareIndicatorCode, IndicatorAccumulator>();

  for (const entry of validRows) {
    if (entry.year !== latestYear) continue;
    const acc = buckets.get(entry.code) ?? {
      name: entry.name,
      n: 0,
      hasN: false,
      d: 0,
      ind0: 0,
      hasInd0: false
    };
    if (entry.variable === 'n') {
      acc.n += entry.value;
      acc.hasN = true;
    } else if (entry.variable === 'd' || entry.variable === 'd2') {
      acc.d += entry.value;
    } else if (entry.variable === 'ind_0') {
      acc.ind0 += entry.value;
      acc.hasInd0 = true;
    }
    buckets.set(entry.code, acc);
  }

  const indicators: PrimaryCareIndicator[] = [];
  for (const [code, acc] of buckets.entries()) {
    const ratioUnit = RATIO_INDICATOR_UNITS[code];
    const additiveUnit = ADDITIVE_INDICATOR_UNITS[code];
    if (PERCENT_INDICATOR_CODES.has(code) && acc.hasN && acc.d > 0) {
      indicators.push({
        code,
        name: acc.name,
        year: latestYear,
        unit: '%',
        value: round2((acc.n / acc.d) * 100),
        numerator: round2(acc.n),
        denominator: round2(acc.d)
      });
    } else if (ratioUnit !== undefined && acc.hasN && acc.d > 0) {
      indicators.push({
        code,
        name: acc.name,
        year: latestYear,
        unit: ratioUnit,
        value: round2(acc.n / acc.d),
        numerator: round2(acc.n),
        denominator: round2(acc.d)
      });
    } else if (additiveUnit !== undefined && acc.hasInd0) {
      indicators.push({
        code,
        name: acc.name,
        year: latestYear,
        unit: additiveUnit,
        value: round2(acc.ind0)
      });
    }
  }

  const assigned = indicators.find((item) => item.code === 'APDG00101')?.value ?? 0;
  const spending = indicators.find((item) => item.code === 'APDG00401')?.value ?? 0;
  const spendingPerCapitaEur = assigned > 0 && spending > 0 ? round2(spending / assigned) : null;

  return { absCode, year: latestYear, spendingPerCapitaEur, indicators };
}
