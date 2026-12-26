import type {
  SivicCatalunyaEpidemiology,
  SivicEpidemiologySummary,
  SivicVaccinationSummary,
  SivicWeekWindow
} from '../../domain/sivicTypes.js';

export const FIXTURE_SIVIC_LATEST_WEEK: SivicWeekWindow = {
  year: 2026,
  epidemiologicalWeek: 51,
  weekStart: '2026-12-14',
  weekEnd: '2026-12-20'
};

export const FIXTURE_SIVIC_PREVIOUS_WEEK: SivicWeekWindow = {
  year: 2026,
  epidemiologicalWeek: 50,
  weekStart: '2026-12-07',
  weekEnd: '2026-12-13'
};

/** Offline SIVIC weekly infection surveillance fixtures (December 2026). */
export const FIXTURE_SIVIC_EPIDEMIOLOGY: Readonly<Record<string, SivicEpidemiologySummary>> = {
  '054': {
    absCode: '054',
    latestWeek: FIXTURE_SIVIC_LATEST_WEEK,
    previousWeek: FIXTURE_SIVIC_PREVIOUS_WEEK,
    totalCases: 245,
    previousTotalCases: 215,
    totalRatePer100k: 755.01,
    socioeconomicQuartile: 1,
    diagnostics: [
      { diagnostic: 'Altres IRA', cases: 158, previousWeekCases: 142, deltaCases: 16, ratePer100k: 486.9 },
      { diagnostic: 'Grip', cases: 41, previousWeekCases: 28, deltaCases: 13, ratePer100k: 126.35 },
      { diagnostic: 'Faringoamigdalitis', cases: 24, previousWeekCases: 22, deltaCases: 2, ratePer100k: 73.96 },
      { diagnostic: 'Faringoamigdalitis estreptocòccica', cases: 9, previousWeekCases: 8, deltaCases: 1, ratePer100k: 27.73 },
      { diagnostic: 'Pneumònia', cases: 6, previousWeekCases: 7, deltaCases: -1, ratePer100k: 18.49 },
      { diagnostic: 'COVID-19', cases: 4, previousWeekCases: 5, deltaCases: -1, ratePer100k: 12.33 },
      { diagnostic: 'Bronquiolitis', cases: 3, previousWeekCases: 3, deltaCases: 0, ratePer100k: 9.24 }
    ]
  },
  '121': {
    absCode: '121',
    latestWeek: FIXTURE_SIVIC_LATEST_WEEK,
    previousWeek: FIXTURE_SIVIC_PREVIOUS_WEEK,
    totalCases: 182,
    previousTotalCases: 165,
    totalRatePer100k: 733.87,
    socioeconomicQuartile: 2,
    diagnostics: [
      { diagnostic: 'Altres IRA', cases: 118, previousWeekCases: 109, deltaCases: 9, ratePer100k: 475.81 },
      { diagnostic: 'Grip', cases: 29, previousWeekCases: 21, deltaCases: 8, ratePer100k: 116.94 },
      { diagnostic: 'Faringoamigdalitis', cases: 19, previousWeekCases: 17, deltaCases: 2, ratePer100k: 76.61 },
      { diagnostic: 'Pneumònia', cases: 8, previousWeekCases: 9, deltaCases: -1, ratePer100k: 32.26 },
      { diagnostic: 'COVID-19', cases: 5, previousWeekCases: 6, deltaCases: -1, ratePer100k: 20.16 },
      { diagnostic: 'Bronquiolitis', cases: 3, previousWeekCases: 3, deltaCases: 0, ratePer100k: 12.1 }
    ]
  },
  '001': {
    absCode: '001',
    latestWeek: FIXTURE_SIVIC_LATEST_WEEK,
    previousWeek: FIXTURE_SIVIC_PREVIOUS_WEEK,
    totalCases: 52,
    previousTotalCases: 46,
    totalRatePer100k: 797.55,
    socioeconomicQuartile: 3,
    diagnostics: [
      { diagnostic: 'Altres IRA', cases: 33, previousWeekCases: 30, deltaCases: 3, ratePer100k: 506.13 },
      { diagnostic: 'Grip', cases: 9, previousWeekCases: 6, deltaCases: 3, ratePer100k: 138.04 },
      { diagnostic: 'Faringoamigdalitis', cases: 5, previousWeekCases: 5, deltaCases: 0, ratePer100k: 76.69 },
      { diagnostic: 'Pneumònia', cases: 3, previousWeekCases: 3, deltaCases: 0, ratePer100k: 46.01 },
      { diagnostic: 'COVID-19', cases: 1, previousWeekCases: 1, deltaCases: 0, ratePer100k: 15.34 },
      { diagnostic: 'Bronquiolitis', cases: 1, previousWeekCases: 1, deltaCases: 0, ratePer100k: 15.34 }
    ]
  }
};

/** Offline Catalunya-wide SIVIC totals (week 51, December 2026). */
export const FIXTURE_SIVIC_EPIDEMIOLOGY_CATALUNYA: SivicCatalunyaEpidemiology = {
  latestWeek: FIXTURE_SIVIC_LATEST_WEEK,
  totalCases: 78_920,
  byDiagnostic: {
    'Altres IRA': 53_447,
    Grip: 11_850,
    Faringoamigdalitis: 8_860,
    'Faringoamigdalitis estreptocòccica': 3_431,
    'Pneumònia': 1_844,
    'COVID-19': 630,
    Bronquiolitis: 705
  }
};

/** Offline 60+ SIVIC seasonal vaccination fixtures (campaigns 2026 & 2025). */
export const FIXTURE_SIVIC_VACCINATION: Readonly<Record<string, SivicVaccinationSummary>> = {
  '054': {
    absCode: '054',
    ageGroup: '60+',
    campaigns: [
      { campaign: 'Grip: Campanya 2026', vaccine: 'grip', seasonYear: 2026, vaccinated: 4120, targetPopulation: 8650, coveragePct: 47.63 },
      { campaign: 'Grip: Campanya 2025', vaccine: 'grip', seasonYear: 2025, vaccinated: 4410, targetPopulation: 8480, coveragePct: 52.0 },
      { campaign: 'COVID-19: Campanya 2026', vaccine: 'covid', seasonYear: 2026, vaccinated: 3180, targetPopulation: 8650, coveragePct: 36.76 }
    ]
  },
  '121': {
    absCode: '121',
    ageGroup: '60+',
    campaigns: [
      { campaign: 'Grip: Campanya 2026', vaccine: 'grip', seasonYear: 2026, vaccinated: 2980, targetPopulation: 6420, coveragePct: 46.42 },
      { campaign: 'Grip: Campanya 2025', vaccine: 'grip', seasonYear: 2025, vaccinated: 3190, targetPopulation: 6300, coveragePct: 50.63 },
      { campaign: 'COVID-19: Campanya 2026', vaccine: 'covid', seasonYear: 2026, vaccinated: 2290, targetPopulation: 6420, coveragePct: 35.67 }
    ]
  },
  '001': {
    absCode: '001',
    ageGroup: '60+',
    campaigns: [
      { campaign: 'Grip: Campanya 2026', vaccine: 'grip', seasonYear: 2026, vaccinated: 940, targetPopulation: 2020, coveragePct: 46.53 },
      { campaign: 'Grip: Campanya 2025', vaccine: 'grip', seasonYear: 2025, vaccinated: 1015, targetPopulation: 1980, coveragePct: 51.26 },
      { campaign: 'COVID-19: Campanya 2026', vaccine: 'covid', seasonYear: 2026, vaccinated: 710, targetPopulation: 2020, coveragePct: 35.15 }
    ]
  }
};

/** Offline Catalunya-wide 60+ vaccination benchmark (December 2026). */
export const FIXTURE_SIVIC_VACCINATION_CATALUNYA: SivicVaccinationSummary = {
  absCode: 'CAT',
  ageGroup: '60+',
  campaigns: [
    { campaign: 'Grip: Campanya 2026', vaccine: 'grip', seasonYear: 2026, vaccinated: 954_304, targetPopulation: 2_253_111, coveragePct: 42.35 },
    { campaign: 'Grip: Campanya 2025', vaccine: 'grip', seasonYear: 2025, vaccinated: 1_052_424, targetPopulation: 2_182_852, coveragePct: 48.21 },
    { campaign: 'COVID-19: Campanya 2026', vaccine: 'covid', seasonYear: 2026, vaccinated: 719_934, targetPopulation: 2_253_111, coveragePct: 31.95 }
  ]
};
