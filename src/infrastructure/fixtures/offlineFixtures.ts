import { computeBboxCentroid, computeMultiPolygonBbox } from '../../domain/geo.js';
import type {
  AbsArea,
  AbsPopulation,
  DeaDevice,
  GeoJsonMultiPolygon,
  HealthFacility,
  PrimaryCareSummary
} from '../../domain/types.js';

function makeAbsArea(
  code: string,
  name: string,
  healthSectorCode: string,
  healthSectorName: string,
  healthRegionCode: string,
  healthRegionName: string,
  minLng: number,
  minLat: number,
  maxLng: number,
  maxLat: number
): AbsArea {
  const geometry: GeoJsonMultiPolygon = {
    type: 'MultiPolygon',
    coordinates: [
      [
        [
          [minLng, minLat],
          [maxLng, minLat],
          [maxLng, maxLat],
          [minLng, maxLat],
          [minLng, minLat]
        ]
      ]
    ]
  };
  const bbox = computeMultiPolygonBbox(geometry);
  return {
    code,
    name,
    healthSectorCode,
    healthSectorName,
    healthRegionCode,
    healthRegionName,
    geometry,
    centroid: computeBboxCentroid(bbox),
    bbox
  };
}

/** Realistic offline ABS boundaries for Barcelona, Girona and Lleida (Agramunt). */
export const FIXTURE_ABS_AREAS: readonly AbsArea[] = [
  makeAbsArea('054', 'Barcelona - Eixample Dreta', '7801', 'Barcelona Ciutat', '78', 'Barcelona', 2.15, 41.38, 2.18, 41.405),
  makeAbsArea('121', 'Girona - Centre', '6401', 'Gironès - Pla de l’Estany', '64', 'Girona', 2.81, 41.97, 2.84, 41.995),
  makeAbsArea('001', 'Agramunt', '6112', 'Lleida Est', '61', 'Lleida', 1.07, 41.76, 1.13, 41.81)
];

/** Realistic offline registered population (CatSalut RCA 2026 structure). */
export const FIXTURE_ABS_POPULATION: Readonly<Record<string, AbsPopulation>> = {
  '054': {
    absCode: '054',
    absName: 'BARCELONA - EIXAMPLE DRETA',
    healthRegionName: 'BARCELONA',
    year: 2026,
    totalPopulation: 32450,
    population65Plus: 7139,
    pct65Plus: 22
  },
  '121': {
    absCode: '121',
    absName: 'GIRONA - CENTRE',
    healthRegionName: 'GIRONA',
    year: 2026,
    totalPopulation: 24800,
    population65Plus: 4960,
    pct65Plus: 20
  },
  '001': {
    absCode: '001',
    absName: 'AGRAMUNT',
    healthRegionName: 'LLEIDA',
    year: 2026,
    totalPopulation: 6520,
    population65Plus: 1565,
    pct65Plus: 24
  }
};

/** Realistic offline Central de Resultats (2022) summaries per ABS. */
export const FIXTURE_PRIMARY_CARE: Readonly<Record<string, PrimaryCareSummary>> = {
  '054': {
    absCode: '054',
    year: 2022,
    spendingPerCapitaEur: 242.5,
    indicators: [
      { code: 'APDG00101', name: 'Població assignada', year: 2022, unit: 'Persones', value: 31800 },
      { code: 'APDG00401', name: 'Despesa contractació', year: 2022, unit: '€', value: 7711500 },
      { code: 'APDG00601', name: 'Visites presencials a l’atenció primària', year: 2022, unit: '%', value: 64.2, numerator: 89880, denominator: 140000 },
      { code: 'APDG00701', name: 'Població assignada i atesa', year: 2022, unit: '%', value: 76.5, numerator: 24327, denominator: 31800 },
      { code: 'APEE00101', name: 'Cobertura vacunal de la població infantil', year: 2022, unit: '%', value: 93.4, numerator: 2802, denominator: 3000 },
      { code: 'APEE00103', name: 'Cobertura vacunal antigripal 60+', year: 2022, unit: '%', value: 58.1, numerator: 4648, denominator: 8000 },
      { code: 'APEE00202', name: 'Bon control diabetis mellitus tipus 2', year: 2022, unit: '%', value: 54.6, numerator: 983, denominator: 1800 },
      { code: 'APEE00401', name: 'Bon control tensió arterial', year: 2022, unit: '%', value: 58.2, numerator: 3201, denominator: 5500 },
      { code: 'APAD00201', name: 'Pacients polimedicats (>10 principis actius)', year: 2022, unit: '%', value: 4.8, numerator: 1168, denominator: 24327 },
      { code: 'APAD00301', name: 'Ús inadequat de benzodiazepines en ansietat', year: 2022, unit: '%', value: 0.9, numerator: 180, denominator: 20000 },
      { code: 'APAD00401', name: "Ús inadequat d'antibiòtics en faringitis en adults", year: 2022, unit: '%', value: 48.5, numerator: 970, denominator: 2000 },
      { code: 'APEI00101', name: 'Despesa farmacèutica pública', year: 2022, unit: '€', value: 215.4, numerator: 6849720, denominator: 31800 },
      { code: 'APEI00201', name: 'Receptes per persona', year: 2022, unit: 'Receptes', value: 17.8, numerator: 566040, denominator: 31800 },
      { code: 'APEI00301', name: 'Cost per pacient tractat', year: 2022, unit: '€', value: 162.3, numerator: 1623000, denominator: 10000 },
      { code: 'APTI00101', name: "Utilització de l'eConsulta (usuaris)", year: 2022, unit: '%', value: 36.4, numerator: 36400, denominator: 100000 },
      { code: 'APTI00201', name: 'Utilització de La Meva Salut (usuaris)', year: 2022, unit: '%', value: 64.2, numerator: 20416, denominator: 31800 }
    ]
  },
  '121': {
    absCode: '121',
    year: 2022,
    spendingPerCapitaEur: 235.1,
    indicators: [
      { code: 'APDG00101', name: 'Població assignada', year: 2022, unit: 'Persones', value: 24100 },
      { code: 'APDG00401', name: 'Despesa contractació', year: 2022, unit: '€', value: 5665910 },
      { code: 'APDG00601', name: 'Visites presencials a l’atenció primària', year: 2022, unit: '%', value: 68.5, numerator: 72610, denominator: 106000 },
      { code: 'APDG00701', name: 'Població assignada i atesa', year: 2022, unit: '%', value: 79.1, numerator: 19063, denominator: 24100 },
      { code: 'APEE00101', name: 'Cobertura vacunal de la població infantil', year: 2022, unit: '%', value: 94.2, numerator: 2261, denominator: 2400 },
      { code: 'APEE00103', name: 'Cobertura vacunal antigripal 60+', year: 2022, unit: '%', value: 61.3, numerator: 3678, denominator: 6000 },
      { code: 'APEE00202', name: 'Bon control diabetis mellitus tipus 2', year: 2022, unit: '%', value: 57.2, numerator: 744, denominator: 1300 },
      { code: 'APEE00401', name: 'Bon control tensió arterial', year: 2022, unit: '%', value: 60.1, numerator: 2404, denominator: 4000 },
      { code: 'APAD00201', name: 'Pacients polimedicats (>10 principis actius)', year: 2022, unit: '%', value: 4.5, numerator: 858, denominator: 19063 },
      { code: 'APAD00301', name: 'Ús inadequat de benzodiazepines en ansietat', year: 2022, unit: '%', value: 0.72, numerator: 108, denominator: 15000 },
      { code: 'APAD00401', name: "Ús inadequat d'antibiòtics en faringitis en adults", year: 2022, unit: '%', value: 51.2, numerator: 768, denominator: 1500 },
      { code: 'APEI00101', name: 'Despesa farmacèutica pública', year: 2022, unit: '€', value: 228.6, numerator: 5509260, denominator: 24100 },
      { code: 'APEI00201', name: 'Receptes per persona', year: 2022, unit: 'Receptes', value: 18.6, numerator: 448260, denominator: 24100 },
      { code: 'APEI00301', name: 'Cost per pacient tractat', year: 2022, unit: '€', value: 168.9, numerator: 1351200, denominator: 8000 },
      { code: 'APTI00101', name: "Utilització de l'eConsulta (usuaris)", year: 2022, unit: '%', value: 33.8, numerator: 27040, denominator: 80000 },
      { code: 'APTI00201', name: 'Utilització de La Meva Salut (usuaris)', year: 2022, unit: '%', value: 59.5, numerator: 14340, denominator: 24100 }
    ]
  },
  '001': {
    absCode: '001',
    year: 2022,
    spendingPerCapitaEur: 230.95,
    indicators: [
      { code: 'APDG00101', name: 'Població assignada', year: 2022, unit: 'Persones', value: 6499 },
      { code: 'APDG00401', name: 'Despesa contractació', year: 2022, unit: '€', value: 1500932.47 },
      { code: 'APDG00601', name: 'Visites presencials a l’atenció primària', year: 2022, unit: '%', value: 72.1, numerator: 22351, denominator: 31000 },
      { code: 'APDG00701', name: 'Població assignada i atesa', year: 2022, unit: '%', value: 81.4, numerator: 5290, denominator: 6499 },
      { code: 'APEE00101', name: 'Cobertura vacunal de la població infantil', year: 2022, unit: '%', value: 95.0, numerator: 570, denominator: 600 },
      { code: 'APEE00103', name: 'Cobertura vacunal antigripal 60+', year: 2022, unit: '%', value: 63.0, numerator: 1008, denominator: 1600 },
      { code: 'APEE00202', name: 'Bon control diabetis mellitus tipus 2', year: 2022, unit: '%', value: 58.5, numerator: 234, denominator: 400 },
      { code: 'APEE00401', name: 'Bon control tensió arterial', year: 2022, unit: '%', value: 59.2, numerator: 4327, denominator: 7308 },
      { code: 'APAD00201', name: 'Pacients polimedicats (>10 principis actius)', year: 2022, unit: '%', value: 5.1, numerator: 270, denominator: 5290 },
      { code: 'APAD00301', name: 'Ús inadequat de benzodiazepines en ansietat', year: 2022, unit: '%', value: 1.23, numerator: 299, denominator: 24346 },
      { code: 'APAD00401', name: "Ús inadequat d'antibiòtics en faringitis en adults", year: 2022, unit: '%', value: 54.4, numerator: 1266, denominator: 2327 },
      { code: 'APEI00101', name: 'Despesa farmacèutica pública', year: 2022, unit: '€', value: 282.59, numerator: 1836582.91, denominator: 6499 },
      { code: 'APEI00201', name: 'Receptes per persona', year: 2022, unit: 'Receptes', value: 20.55, numerator: 133522, denominator: 6499 },
      { code: 'APEI00301', name: 'Cost per pacient tractat', year: 2022, unit: '€', value: 199.79, numerator: 469310.84, denominator: 2349 },
      { code: 'APTI00101', name: "Utilització de l'eConsulta (usuaris)", year: 2022, unit: '%', value: 22.31, numerator: 13608, denominator: 60982 },
      { code: 'APTI00201', name: 'Utilització de La Meva Salut (usuaris)', year: 2022, unit: '%', value: 47.84, numerator: 3109, denominator: 6499 }
    ]
  }
};

/** Realistic offline health facilities (CAP, CUAP, Hospital). */
export const FIXTURE_FACILITIES: readonly HealthFacility[] = [
  {
    id: 'fx-cap-bcn-1',
    name: 'CAP Roger de Flor',
    category: 'cap',
    rawCategory: "Salut|Centres sanitaris|1. Centres d'atenció primària (CAP)|",
    address: 'CR ROGER DE FLOR, 194',
    postalCode: '08013',
    municipality: 'BARCELONA',
    comarca: 'BARCELONES',
    phone: '93 208 26 26',
    schedule: 'De dilluns a divendres de 8 a 20 h',
    location: { lat: 41.3965, lng: 2.1748 },
    updatedAt: '2026-12-25T02:01:15.000Z'
  },
  {
    id: 'fx-cuap-bcn-1',
    name: 'CUAP Dos de Maig',
    category: 'cuap',
    rawCategory: 'Salut|Centres sanitaris|2. Centres amb atenció continuada|',
    address: 'CR DOS DE MAIG, 301',
    postalCode: '08025',
    municipality: 'BARCELONA',
    comarca: 'BARCELONES',
    phone: '93 507 27 00',
    schedule: 'Atenció continuada 24 h',
    location: { lat: 41.4021, lng: 2.1778 },
    updatedAt: '2026-12-25T02:01:15.000Z'
  },
  {
    id: 'fx-hosp-bcn-1',
    name: 'Hospital de la Santa Creu i Sant Pau',
    category: 'hospital',
    rawCategory: 'Salut|Centres sanitaris|3. Hospitals|',
    address: 'CR SANT QUINTÍ, 89',
    postalCode: '08041',
    municipality: 'BARCELONA',
    comarca: 'BARCELONES',
    phone: '93 291 90 00',
    schedule: 'Urgències 24 h',
    location: { lat: 41.4126, lng: 2.1743 },
    updatedAt: '2026-12-25T02:01:15.000Z'
  },
  {
    id: 'fx-cap-gir-1',
    name: 'CAP Güell',
    category: 'cap',
    rawCategory: "Salut|Centres sanitaris|1. Centres d'atenció primària (CAP)|",
    address: 'PG DE OLOT, 15',
    postalCode: '17006',
    municipality: 'GIRONA',
    comarca: 'GIRONES',
    phone: '972 20 82 54',
    schedule: 'De dilluns a diumenge de 8 a 20 h',
    location: { lat: 41.9815, lng: 2.8152 },
    updatedAt: '2026-12-25T02:01:15.000Z'
  },
  {
    id: 'fx-cap-agr-1',
    name: 'CAP Agramunt',
    category: 'cap',
    rawCategory: "Salut|Centres sanitaris|1. Centres d'atenció primària (CAP)|",
    address: 'AV DE LES GARRIGUES, 12',
    postalCode: '25310',
    municipality: 'AGRAMUNT',
    comarca: 'URGELL',
    phone: '973 39 03 08',
    schedule: 'De dilluns a divendres de 8 a 20 h',
    location: { lat: 41.7879, lng: 1.0972 },
    updatedAt: '2026-12-25T02:01:15.000Z'
  }
];

/** Official-style EAP neighborhood display names for offline fixtures. */
export const FIXTURE_ABS_DISPLAY_NAMES: Readonly<Record<string, string>> = {
  '054': 'EAP Barcelona 7D - Eixample Dreta',
  '121': 'EAP Girona - Centre',
  '001': 'EAP Agramunt'
};

/** Official verified Catalunya 2022 Central de Resultats aggregate benchmark. */
export const FIXTURE_PRIMARY_CARE_CATALUNYA: PrimaryCareSummary = {
  absCode: 'CAT',
  year: 2022,
  spendingPerCapitaEur: 197.78,
  indicators: [
    { code: 'APDG00101', name: 'Població assignada', year: 2022, unit: 'Persones', value: 7653253 },
    { code: 'APDG00401', name: 'Despesa contractació', year: 2022, unit: '€', value: 1513692528.23 },
    { code: 'APDG00601', name: 'Visites presencials', year: 2022, unit: '%', value: 58.48, numerator: 35063014, denominator: 59958850 },
    { code: 'APDG00701', name: 'Població assignada i atesa', year: 2022, unit: '%', value: 82.3, numerator: 6374858, denominator: 7745527 },
    { code: 'APEE00101', name: 'Cobertura vacunal infantil', year: 2022, unit: '%', value: 90.41, numerator: 9582069, denominator: 10598396 },
    { code: 'APEE00103', name: 'Cobertura vacunal grip 60+', year: 2022, unit: '%', value: 33.81, numerator: 2206476, denominator: 6525026 },
    { code: 'APEE00202', name: 'Bon control diabetis tipus 2', year: 2022, unit: '%', value: 67.29, numerator: 2845666, denominator: 4229142 },
    { code: 'APEE00401', name: 'Bon control tensió arterial', year: 2022, unit: '%', value: 56.28, numerator: 3891094, denominator: 6914371 },
    { code: 'APAD00201', name: 'Pacients polimedicats (>10)', year: 2022, unit: '%', value: 3.91, numerator: 299537, denominator: 7653253 },
    { code: 'APAD00301', name: 'Ús inadequat de benzodiazepines en ansietat', year: 2022, unit: '%', value: 0.77, numerator: 185340, denominator: 24147689 },
    { code: 'APAD00401', name: "Ús inadequat d'antibiòtics en faringitis en adults", year: 2022, unit: '%', value: 52.93, numerator: 1507333, denominator: 2848033 },
    { code: 'APEI00101', name: 'Despesa farmacèutica pública', year: 2022, unit: '€', value: 237.72, numerator: 1828372039, denominator: 7691387 },
    { code: 'APEI00201', name: 'Receptes per persona', year: 2022, unit: 'Receptes', value: 19.45, numerator: 150570762, denominator: 7741983 },
    { code: 'APEI00301', name: 'Cost per pacient tractat', year: 2022, unit: '€', value: 172.09, numerator: 449279861, denominator: 2610733 },
    { code: 'APTI00101', name: "Utilització de l'eConsulta (usuaris)", year: 2022, unit: '%', value: 30.99, numerator: 18721977, denominator: 60421794 },
    { code: 'APTI00201', name: 'Utilització de La Meva Salut (usuaris)', year: 2022, unit: '%', value: 56.76, numerator: 4343693, denominator: 7653253 }
  ]
};

/** Realistic offline DEA devices (strictly excluding any `titular` field). */
export const FIXTURE_DEA_DEVICES: readonly DeaDevice[] = [
  {
    registrationId: 'DEA-FX-001',
    centerName: 'Centre Cívic Fort Pienc',
    physicalSpace: 'Vestíbul principal',
    address: 'Plaça de Fort Pienc, 4',
    postalCode: '08013',
    municipality: 'Barcelona',
    comarca: 'Barcelonès',
    province: 'Barcelona',
    location: { lat: 41.3948, lng: 2.1811 }
  },
  {
    registrationId: 'DEA-FX-002',
    centerName: 'Biblioteca Pública de Girona',
    physicalSpace: 'Entrada planta baixa',
    address: 'Carrer de l’Emili Grahit, 4C',
    postalCode: '17002',
    municipality: 'Girona',
    comarca: 'Gironès',
    province: 'Girona',
    location: { lat: 41.9792, lng: 2.8211 }
  },
  {
    registrationId: 'DEA-FX-003',
    centerName: 'Ajuntament d’Agramunt',
    physicalSpace: 'Accés principal',
    address: 'Plaça de l’Església, 1',
    postalCode: '25310',
    municipality: 'Agramunt',
    comarca: 'Urgell',
    province: 'Lleida',
    location: { lat: 41.7867, lng: 1.0984 }
  }
];
