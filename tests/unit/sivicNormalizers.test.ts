import { describe, expect, it } from 'vitest';
import {
  aggregateSivicCatalunyaEpidemiology,
  aggregateSivicEpidemiology,
  aggregateSivicVaccination,
  computeSivicEpidemiologyBenchmark,
  computeSivicVaccinationBenchmark,
  parseSivicWeekWindows
} from '../../src/domain/sivicNormalizers.js';

describe('SIVIC normalizers', () => {
  it('parses and sorts distinct week windows strictly descending by weekEnd', () => {
    const [latest, previous] = parseSivicWeekWindows([
      {
        data_inici: '2026-12-07T00:00:00.000',
        data_final: '2026-12-13T00:00:00.000',
        setmana_epidemiologica: '50',
        any: '2026'
      },
      {
        data_inici: '2026-12-14T00:00:00.000',
        data_final: '2026-12-20T00:00:00.000',
        setmana_epidemiologica: '51',
        any: '2026'
      },
      {
        data_inici: '2026-12-14T00:00:00.000',
        data_final: '2026-12-20T00:00:00.000',
        setmana_epidemiologica: '51',
        any: '2026'
      },
      { data_inici: 'invalid', data_final: '2026-12-01', setmana_epidemiologica: '49', any: '2026' },
      { data_inici: '2026-01-01', data_final: '2026-01-07', setmana_epidemiologica: '99', any: '2026' }
    ]);

    expect(latest).toEqual({
      year: 2026,
      epidemiologicalWeek: 51,
      weekStart: '2026-12-14',
      weekEnd: '2026-12-20'
    });
    expect(previous?.epidemiologicalWeek).toBe(50);

    expect(parseSivicWeekWindows([])).toEqual([null, null]);
  });

  it('aggregates weekly ABS infections, deltas, rates per 100k, and socioeconomic quartile', () => {
    const latest = {
      year: 2026,
      epidemiologicalWeek: 51,
      weekStart: '2026-12-14',
      weekEnd: '2026-12-20'
    };
    const previous = {
      year: 2026,
      epidemiologicalWeek: 50,
      weekStart: '2026-12-07',
      weekEnd: '2026-12-13'
    };

    const summary = aggregateSivicEpidemiology(
      '051',
      [
        { data_final: '2026-12-20T00:00:00.000', diagnostic: 'Altres IRA', casos: '130', ise: '2' },
        { data_final: '2026-12-20T00:00:00.000', diagnostic: 'Grip', casos: '30', ise: '2' },
        { data_final: '2026-12-13T00:00:00.000', diagnostic: 'Altres IRA', casos: '120', ise: '2' },
        { data_final: '2026-12-13T00:00:00.000', diagnostic: 'Grip', casos: '21', ise: '2' },
        { data_final: '2026-12-13T00:00:00.000', diagnostic: 'COVID-19', casos: '3', ise: '2' },
        { data_final: '2026-12-20T00:00:00.000', diagnostic: '', casos: '5', ise: '9' }
      ],
      latest,
      previous,
      20_000
    );

    expect(summary.totalCases).toBe(160);
    expect(summary.previousTotalCases).toBe(144);
    expect(summary.totalRatePer100k).toBe(800);
    expect(summary.socioeconomicQuartile).toBe(2);
    expect(summary.diagnostics[0]).toEqual({
      diagnostic: 'Altres IRA',
      cases: 130,
      previousWeekCases: 120,
      deltaCases: 10,
      ratePer100k: 650
    });
    expect(summary.diagnostics[2]).toEqual({
      diagnostic: 'COVID-19',
      cases: 0,
      previousWeekCases: 3,
      deltaCases: -3,
      ratePer100k: 0
    });

    const noPop = aggregateSivicEpidemiology('051', [{ data_final: '2026-12-20', diagnostic: 'Grip', casos: '10', ise: '9' }], latest, null, 0);
    expect(noPop.totalRatePer100k).toBeNull();
    expect(noPop.socioeconomicQuartile).toBeNull();
  });

  it('aggregates Catalunya epidemiology totals and computes rate benchmarks', () => {
    const latest = {
      year: 2026,
      epidemiologicalWeek: 51,
      weekStart: '2026-12-14',
      weekEnd: '2026-12-20'
    };
    const cat = aggregateSivicCatalunyaEpidemiology(
      [
        { diagnostic: 'Grip', casos: '1000' },
        { diagnostic: 'Grip', casos: '200' },
        { diagnostic: 'Altres IRA', casos: '4000' },
        { diagnostic: '', casos: '50' }
      ],
      latest
    );
    expect(cat.totalCases).toBe(5200);
    expect(cat.byDiagnostic['Grip']).toBe(1200);

    const abs = aggregateSivicEpidemiology(
      '051',
      [{ data_final: '2026-12-20', diagnostic: 'Grip', casos: '30' }],
      latest,
      null,
      10_000
    );
    const bench = computeSivicEpidemiologyBenchmark(abs, cat, 8_000_000);
    expect(bench?.catalunyaTotalRatePer100k).toBe(65);
    expect(bench?.byDiagnostic['Grip']).toEqual({
      catalunyaCases: 1200,
      catalunyaRatePer100k: 15,
      deltaRatePer100k: 285
    });
    expect(computeSivicEpidemiologyBenchmark(abs, null, 8_000_000)).toBeNull();
    expect(computeSivicEpidemiologyBenchmark(abs, cat, 0)?.catalunyaTotalRatePer100k).toBeNull();
  });

  it('parses latest two flu campaigns and latest COVID-19 campaign and benchmarks them', () => {
    const absVac = aggregateSivicVaccination('051', [
      { campanya: 'VRS: Campanya 2026', vacunats: '190', poblacio: '103' },
      { campanya: 'Grip: Campanya 2024', vacunats: '3325', poblacio: '6521' },
      { campanya: 'Grip: Campanya 2026', vacunats: '3221', poblacio: '6786' },
      { campanya: 'Grip: Campanya 2025', vacunats: '3478', poblacio: '6647' },
      { campanya: 'COVID-19: Campanya 2025', vacunats: '2799', poblacio: '6647' },
      { campanya: 'COVID-19: Campanya 2026', vacunats: '2634', poblacio: '6786' },
      { campanya: 'Grip: Campanya 2023', vacunats: '0', poblacio: '0' }
    ]);

    expect(absVac?.campaigns.map((c) => c.campaign)).toEqual([
      'Grip: Campanya 2026',
      'Grip: Campanya 2025',
      'COVID-19: Campanya 2026'
    ]);
    expect(absVac?.campaigns[0]?.coveragePct).toBe(47.47);
    expect(aggregateSivicVaccination('051', [])).toBeNull();

    const catVac = aggregateSivicVaccination('CAT', [
      { campanya: 'Grip: Campanya 2026', vacunats: '954304', poblacio: '2253111' },
      { campanya: 'COVID-19: Campanya 2026', vacunats: '719934', poblacio: '2253111' }
    ]);
    const bench = computeSivicVaccinationBenchmark(absVac, catVac);
    expect(bench?.byCampaign['Grip: Campanya 2026']?.catalunyaCoveragePct).toBe(42.35);
    expect(bench?.byCampaign['Grip: Campanya 2026']?.deltaPoints).toBe(5.12);
    expect(computeSivicVaccinationBenchmark(absVac, null)).toBeNull();
  });
});
