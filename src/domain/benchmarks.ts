import { haversineMeters } from './geo.js';
import { round2 } from './parseHelpers.js';
import type {
  AbsPopulation,
  GeoPoint,
  HealthFacility,
  IndicatorBenchmarkEntry,
  NearestHealthResources,
  PopulationBenchmark,
  PrimaryCareBenchmark,
  PrimaryCareIndicatorCode,
  PrimaryCareSummary
} from './types.js';

/** Computes the integer percentile rank (0..100) of `target` within `values`. */
export function computePercentile(values: readonly number[], target: number): number {
  if (values.length === 0) return 0;
  let countLeq = 0;
  for (const val of values) {
    if (val <= target) countLeq += 1;
  }
  return Math.round((countLeq / values.length) * 100);
}

/** Builds a population & aging benchmark against the Catalunya ABS average. */
export function computePopulationBenchmark(
  populationMap: Readonly<Record<string, AbsPopulation>>,
  current: AbsPopulation | null
): PopulationBenchmark | null {
  const entries = Object.values(populationMap).filter((item) => item.totalPopulation > 0);
  if (entries.length === 0) return null;

  let sumTotal = 0;
  let sum65 = 0;
  let year = 0;
  const totals: number[] = [];
  const agingPcts: number[] = [];

  for (const item of entries) {
    sumTotal += item.totalPopulation;
    sum65 += item.population65Plus;
    if (item.year > year) year = item.year;
    totals.push(item.totalPopulation);
    agingPcts.push(item.pct65Plus);
  }

  const catalunyaAvgAbsPopulation = Math.round(sumTotal / entries.length);
  const catalunyaPct65Plus = sumTotal > 0 ? round2((sum65 / sumTotal) * 100) : 0;

  return {
    year,
    catalunyaAvgAbsPopulation,
    catalunyaPct65Plus,
    absCount: entries.length,
    populationPercentile: current ? computePercentile(totals, current.totalPopulation) : null,
    agingPercentile: current ? computePercentile(agingPcts, current.pct65Plus) : null,
    pct65DeltaPoints: current ? round2(current.pct65Plus - catalunyaPct65Plus) : null
  };
}

/** Compares an ABS Central de Resultats summary against the Catalunya aggregate. */
export function computePrimaryCareBenchmark(
  absSummary: PrimaryCareSummary | null,
  catSummary: PrimaryCareSummary | null
): PrimaryCareBenchmark | null {
  if (!catSummary) return null;

  const catSpending = catSummary.spendingPerCapitaEur;
  const absSpending = absSummary?.spendingPerCapitaEur ?? null;
  const spendingDeltaPercent =
    catSpending !== null && catSpending > 0 && absSpending !== null
      ? round2(((absSpending - catSpending) / catSpending) * 100)
      : null;

  const byIndicator: Partial<Record<PrimaryCareIndicatorCode, IndicatorBenchmarkEntry>> = {};
  const absMap = new Map(absSummary?.indicators.map((ind) => [ind.code, ind]) ?? []);

  for (const catInd of catSummary.indicators) {
    const absInd = absMap.get(catInd.code);
    if (!absInd) continue;
    const deltaValue = round2(absInd.value - catInd.value);
    const deltaPercent =
      catInd.value > 0 ? round2(((absInd.value - catInd.value) / catInd.value) * 100) : null;
    byIndicator[catInd.code] = {
      catalunyaValue: catInd.value,
      deltaValue,
      deltaPercent
    };
  }

  return {
    year: catSummary.year,
    catalunyaSpendingPerCapitaEur: catSpending,
    spendingDeltaPercent,
    byIndicator
  };
}

/** Finds the single nearest CAP, CUAP and hospital across all Catalonia facilities. */
export function findNearestHealthResources(
  facilities: readonly HealthFacility[],
  center: GeoPoint
): NearestHealthResources {
  let cap: (HealthFacility & { distanceMeters: number }) | null = null;
  let cuap: (HealthFacility & { distanceMeters: number }) | null = null;
  let hospital: (HealthFacility & { distanceMeters: number }) | null = null;

  for (const facility of facilities) {
    if (facility.category !== 'cap' && facility.category !== 'cuap' && facility.category !== 'hospital') {
      continue;
    }
    const distanceMeters = haversineMeters(center, facility.location);
    if (facility.category === 'cap' && (!cap || distanceMeters < cap.distanceMeters)) {
      cap = { ...facility, distanceMeters };
    } else if (facility.category === 'cuap' && (!cuap || distanceMeters < cuap.distanceMeters)) {
      cuap = { ...facility, distanceMeters };
    } else if (
      facility.category === 'hospital' &&
      (!hospital || distanceMeters < hospital.distanceMeters)
    ) {
      hospital = { ...facility, distanceMeters };
    }
  }

  return { cap, cuap, hospital };
}
