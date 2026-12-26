/** ISO date range and epidemiological week metadata from SIVIC (`44sy-txnv`). */
export interface SivicWeekWindow {
  year: number;
  epidemiologicalWeek: number;
  weekStart: string;
  weekEnd: string;
}

/** Weekly syndromic infection count for a single diagnostic in an ABS. */
export interface SivicInfectionDiagnostic {
  diagnostic: string;
  cases: number;
  previousWeekCases: number;
  deltaCases: number;
  ratePer100k: number | null;
}

/** Weekly primary-care infection surveillance summary for an ABS (`44sy-txnv`). */
export interface SivicEpidemiologySummary {
  absCode: string;
  latestWeek: SivicWeekWindow;
  previousWeek: SivicWeekWindow | null;
  totalCases: number;
  previousTotalCases: number;
  totalRatePer100k: number | null;
  socioeconomicQuartile: number | null;
  diagnostics: SivicInfectionDiagnostic[];
}

/** Catalonia-wide weekly infection totals used for rate benchmarking. */
export interface SivicCatalunyaEpidemiology {
  latestWeek: SivicWeekWindow;
  totalCases: number;
  byDiagnostic: Record<string, number>;
}

export type SivicVaccineType = 'grip' | 'covid';

/** Single seasonal vaccination campaign coverage for the 60+ group (`hxw8-ertk`). */
export interface SivicVaccinationCampaign {
  campaign: string;
  vaccine: SivicVaccineType;
  seasonYear: number;
  vaccinated: number;
  targetPopulation: number;
  coveragePct: number;
}

/** 60+ seasonal flu and COVID-19 vaccination summary for an ABS or Catalunya. */
export interface SivicVaccinationSummary {
  absCode: string;
  ageGroup: '60+';
  campaigns: SivicVaccinationCampaign[];
}

export interface SivicDiagnosticBenchmarkEntry {
  catalunyaCases: number;
  catalunyaRatePer100k: number | null;
  deltaRatePer100k: number | null;
}

/** Comparative weekly infection benchmark against the Catalonia rate per 100k. */
export interface SivicEpidemiologyBenchmark {
  latestWeek: SivicWeekWindow;
  catalunyaTotalRatePer100k: number | null;
  byDiagnostic: Record<string, SivicDiagnosticBenchmarkEntry>;
}

export interface SivicCampaignBenchmarkEntry {
  catalunyaCoveragePct: number;
  deltaPoints: number;
}

/** Comparative 60+ vaccination benchmark against the Catalonia aggregate. */
export interface SivicVaccinationBenchmark {
  ageGroup: '60+';
  byCampaign: Record<string, SivicCampaignBenchmarkEntry>;
}
