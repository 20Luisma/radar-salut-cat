import { asFiniteNumber, asTrimmedString, round2 } from './parseHelpers.js';
import type {
  SivicCampaignBenchmarkEntry,
  SivicCatalunyaEpidemiology,
  SivicDiagnosticBenchmarkEntry,
  SivicEpidemiologyBenchmark,
  SivicEpidemiologySummary,
  SivicInfectionDiagnostic,
  SivicVaccinationBenchmark,
  SivicVaccinationCampaign,
  SivicVaccinationSummary,
  SivicVaccineType,
  SivicWeekWindow
} from './sivicTypes.js';

const CAMPAIGN_PATTERN = /^(Grip|COVID-19):\s*Campanya\s*(\d{4})$/i;

function toIsoDate(raw: unknown): string | null {
  const str = asTrimmedString(raw);
  if (!str) return null;
  const datePart = str.slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(datePart) ? datePart : null;
}

function toRatePer100k(cases: number, population: number | undefined): number | null {
  if (population === undefined || !Number.isFinite(population) || population <= 0) return null;
  return round2((cases / population) * 100_000);
}

function parseQuartile(raw: unknown): number | null {
  const num = asFiniteNumber(raw);
  if (num === null) return null;
  const rounded = Math.round(num);
  return rounded >= 1 && rounded <= 4 ? rounded : null;
}

/** Parses and sorts distinct SIVIC week rows descending by `weekEnd`. */
export function parseSivicWeekWindows(
  rows: readonly Record<string, unknown>[]
): [SivicWeekWindow | null, SivicWeekWindow | null] {
  const seen = new Map<string, SivicWeekWindow>();
  for (const row of rows) {
    const weekStart = toIsoDate(row['data_inici']);
    const weekEnd = toIsoDate(row['data_final']);
    const year = asFiniteNumber(row['any']);
    const epiWeek = asFiniteNumber(row['setmana_epidemiologica']);
    if (!weekStart || !weekEnd || year === null || epiWeek === null) continue;
    if (year < 2000 || epiWeek < 1 || epiWeek > 53) continue;
    if (!seen.has(weekEnd)) {
      seen.set(weekEnd, {
        year: Math.trunc(year),
        epidemiologicalWeek: Math.trunc(epiWeek),
        weekStart,
        weekEnd
      });
    }
  }
  const sorted = [...seen.values()].sort((a, b) => b.weekEnd.localeCompare(a.weekEnd));
  return [sorted[0] ?? null, sorted[1] ?? null];
}

/** Aggregates weekly primary-care syndromic infections for a single ABS. */
export function aggregateSivicEpidemiology(
  absCode: string,
  rows: readonly Record<string, unknown>[],
  latestWeek: SivicWeekWindow,
  previousWeek: SivicWeekWindow | null,
  absPopulation?: number
): SivicEpidemiologySummary {
  const latestMap = new Map<string, number>();
  const previousMap = new Map<string, number>();
  let socioeconomicQuartile: number | null = null;

  for (const row of rows) {
    const dateKey = toIsoDate(row['data_final']);
    const diagnostic = asTrimmedString(row['diagnostic']);
    const rawCases = asFiniteNumber(row['casos']) ?? 0;
    const cases = Math.max(0, Math.round(rawCases));
    if (!diagnostic || !dateKey) continue;

    if (socioeconomicQuartile === null) {
      socioeconomicQuartile = parseQuartile(row['ise'] ?? row['index_socioeconomic']);
    }
    if (dateKey === latestWeek.weekEnd) {
      latestMap.set(diagnostic, (latestMap.get(diagnostic) ?? 0) + cases);
    } else if (previousWeek && dateKey === previousWeek.weekEnd) {
      previousMap.set(diagnostic, (previousMap.get(diagnostic) ?? 0) + cases);
    }
  }

  const allDiagnostics = new Set<string>([...latestMap.keys(), ...previousMap.keys()]);
  const diagnostics: SivicInfectionDiagnostic[] = [];
  let totalCases = 0;
  let previousTotalCases = 0;

  for (const diagnostic of allDiagnostics) {
    const cases = latestMap.get(diagnostic) ?? 0;
    const previousWeekCases = previousMap.get(diagnostic) ?? 0;
    totalCases += cases;
    previousTotalCases += previousWeekCases;
    diagnostics.push({
      diagnostic,
      cases,
      previousWeekCases,
      deltaCases: cases - previousWeekCases,
      ratePer100k: toRatePer100k(cases, absPopulation)
    });
  }

  diagnostics.sort(
    (a, b) =>
      b.cases - a.cases ||
      b.previousWeekCases - a.previousWeekCases ||
      a.diagnostic.localeCompare(b.diagnostic)
  );

  return {
    absCode,
    latestWeek,
    previousWeek,
    totalCases,
    previousTotalCases,
    totalRatePer100k: toRatePer100k(totalCases, absPopulation),
    socioeconomicQuartile,
    diagnostics
  };
}

/** Aggregates Catalonia-wide weekly infection totals by diagnostic. */
export function aggregateSivicCatalunyaEpidemiology(
  rows: readonly Record<string, unknown>[],
  latestWeek: SivicWeekWindow
): SivicCatalunyaEpidemiology {
  const byDiagnostic: Record<string, number> = {};
  let totalCases = 0;

  for (const row of rows) {
    const diagnostic = asTrimmedString(row['diagnostic']);
    const rawCases = asFiniteNumber(row['casos']) ?? 0;
    const cases = Math.max(0, Math.round(rawCases));
    if (!diagnostic) continue;
    byDiagnostic[diagnostic] = (byDiagnostic[diagnostic] ?? 0) + cases;
    totalCases += cases;
  }

  return { latestWeek, totalCases, byDiagnostic };
}

/** Parses 60+ seasonal flu (latest 2 campaigns) and COVID-19 (latest campaign). */
export function aggregateSivicVaccination(
  absCode: string,
  rows: readonly Record<string, unknown>[]
): SivicVaccinationSummary | null {
  const gripCampaigns: SivicVaccinationCampaign[] = [];
  const covidCampaigns: SivicVaccinationCampaign[] = [];

  for (const row of rows) {
    const rawCampaign = asTrimmedString(row['campanya']);
    const match = CAMPAIGN_PATTERN.exec(rawCampaign);
    if (!match) continue;
    const rawVaccine = (match[1] ?? '').toLowerCase();
    const seasonYear = Number(match[2]);
    const vaccinated = Math.max(0, Math.round(asFiniteNumber(row['vacunats'] ?? row['recompte']) ?? 0));
    const targetPopulation = Math.max(
      0,
      Math.round(asFiniteNumber(row['poblacio']) ?? 0)
    );
    if (!Number.isInteger(seasonYear) || targetPopulation <= 0) continue;

    const vaccine: SivicVaccineType = rawVaccine.startsWith('grip') ? 'grip' : 'covid';
    const entry: SivicVaccinationCampaign = {
      campaign: rawCampaign,
      vaccine,
      seasonYear,
      vaccinated,
      targetPopulation,
      coveragePct: round2((vaccinated / targetPopulation) * 100)
    };
    if (vaccine === 'grip') {
      gripCampaigns.push(entry);
    } else {
      covidCampaigns.push(entry);
    }
  }

  gripCampaigns.sort((a, b) => b.seasonYear - a.seasonYear);
  covidCampaigns.sort((a, b) => b.seasonYear - a.seasonYear);

  const selected = [...gripCampaigns.slice(0, 2), ...covidCampaigns.slice(0, 1)];
  if (selected.length === 0) return null;

  return {
    absCode,
    ageGroup: '60+',
    campaigns: selected
  };
}

/** Compares an ABS weekly infection summary against Catalonia rates per 100k. */
export function computeSivicEpidemiologyBenchmark(
  absEpi: SivicEpidemiologySummary | null,
  catEpi: SivicCatalunyaEpidemiology | null,
  catalunyaTotalPopulation: number
): SivicEpidemiologyBenchmark | null {
  if (!catEpi) return null;
  const pop = catalunyaTotalPopulation > 0 ? catalunyaTotalPopulation : undefined;
  const byDiagnostic: Record<string, SivicDiagnosticBenchmarkEntry> = {};
  const absMap = new Map(absEpi?.diagnostics.map((d) => [d.diagnostic, d]) ?? []);

  for (const [diagnostic, catCases] of Object.entries(catEpi.byDiagnostic)) {
    const catRate = toRatePer100k(catCases, pop);
    const absRate = absMap.get(diagnostic)?.ratePer100k ?? null;
    const deltaRate =
      catRate !== null && absRate !== null ? round2(absRate - catRate) : null;
    byDiagnostic[diagnostic] = {
      catalunyaCases: catCases,
      catalunyaRatePer100k: catRate,
      deltaRatePer100k: deltaRate
    };
  }

  return {
    latestWeek: catEpi.latestWeek,
    catalunyaTotalRatePer100k: toRatePer100k(catEpi.totalCases, pop),
    byDiagnostic
  };
}

/** Compares ABS 60+ vaccination campaigns against Catalonia coverage percentages. */
export function computeSivicVaccinationBenchmark(
  absVac: SivicVaccinationSummary | null,
  catVac: SivicVaccinationSummary | null
): SivicVaccinationBenchmark | null {
  if (!catVac) return null;
  const byCampaign: Record<string, SivicCampaignBenchmarkEntry> = {};
  const absMap = new Map(absVac?.campaigns.map((c) => [c.campaign, c]) ?? []);

  for (const catCamp of catVac.campaigns) {
    const absCamp = absMap.get(catCamp.campaign);
    if (!absCamp) continue;
    byCampaign[catCamp.campaign] = {
      catalunyaCoveragePct: catCamp.coveragePct,
      deltaPoints: round2(absCamp.coveragePct - catCamp.coveragePct)
    };
  }

  return { ageGroup: '60+', byCampaign };
}
