import { describe, expect, it } from 'vitest';
import {
  computePercentile,
  computePopulationBenchmark,
  computePrimaryCareBenchmark,
  findNearestHealthResources
} from '../../src/domain/benchmarks.js';
import {
  FIXTURE_ABS_POPULATION,
  FIXTURE_FACILITIES,
  FIXTURE_PRIMARY_CARE,
  FIXTURE_PRIMARY_CARE_CATALUNYA
} from '../../src/infrastructure/fixtures/offlineFixtures.js';

describe('domain benchmarks and nearest resources', () => {
  it('computes percentiles safely', () => {
    expect(computePercentile([], 10)).toBe(0);
    expect(computePercentile([10, 20, 30, 40], 20)).toBe(50);
    expect(computePercentile([10, 20, 30, 40], 40)).toBe(100);
  });

  it('computes population and aging benchmarks against Catalunya average', () => {
    expect(computePopulationBenchmark({}, null)).toBeNull();
    const bench = computePopulationBenchmark(
      FIXTURE_ABS_POPULATION,
      FIXTURE_ABS_POPULATION['054'] ?? null
    );
    expect(bench).not.toBeNull();
    expect(bench?.absCount).toBe(3);
    expect(bench?.year).toBe(2026);
    expect(bench?.populationPercentile).toBe(100);
    expect(bench?.agingPercentile).toBe(67);
    expect(bench?.pct65DeltaPoints).not.toBeNull();
  });

  it('computes primary care indicator deltas against Catalunya aggregate', () => {
    expect(computePrimaryCareBenchmark(FIXTURE_PRIMARY_CARE['054'] ?? null, null)).toBeNull();
    const bench = computePrimaryCareBenchmark(
      FIXTURE_PRIMARY_CARE['054'] ?? null,
      FIXTURE_PRIMARY_CARE_CATALUNYA
    );
    expect(bench?.catalunyaSpendingPerCapitaEur).toBe(197.78);
    expect(bench?.spendingDeltaPercent).toBeGreaterThan(20);
    expect(bench?.byIndicator.APDG00601?.catalunyaValue).toBe(58.48);
    expect(bench?.byIndicator.APDG00601?.deltaValue).toBeGreaterThan(0);
    expect(bench?.byIndicator.APEE00202?.deltaValue).toBeLessThan(0);
  });

  it('finds nearest CAP, CUAP and hospital across all facilities regardless of radius', () => {
    const empty = findNearestHealthResources([], { lat: 41.39, lng: 2.17 });
    expect(empty).toEqual({ cap: null, cuap: null, hospital: null });

    // Query near Girona: nearest CAP is CAP Güell, nearest CUAP/hospital are in Barcelona.
    const gironaNearest = findNearestHealthResources(FIXTURE_FACILITIES, {
      lat: 41.9818,
      lng: 2.8237
    });
    expect(gironaNearest.cap?.id).toBe('fx-cap-gir-1');
    expect(gironaNearest.cuap?.id).toBe('fx-cuap-bcn-1');
    expect(gironaNearest.hospital?.id).toBe('fx-hosp-bcn-1');
    expect(gironaNearest.hospital?.distanceMeters).toBeGreaterThan(80_000);
  });
});
