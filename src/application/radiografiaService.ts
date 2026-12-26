import {
  computePopulationBenchmark,
  findNearestHealthResources
} from '../domain/benchmarks.js';
import { boundingBoxForRadius, filterAndSortByDistance, findAbsForPoint } from '../domain/geo.js';
import {
  computeSivicEpidemiologyBenchmark,
  computeSivicVaccinationBenchmark
} from '../domain/sivicNormalizers.js';
import type {
  AbsArea,
  AbsPopulation,
  DatasetAttribution,
  DeaDevice,
  GeoPoint,
  HealthFacility,
  HealthFacilityCategory,
  NearestHealthResources,
  PopulationBenchmark,
  RepositoryResult,
  SivicEpidemiologyBenchmark,
  SivicEpidemiologySummary,
  SivicVaccinationBenchmark,
  SivicVaccinationSummary
} from '../domain/types.js';
import { DATASET_IDS, buildAttribution } from '../infrastructure/socrata/datasets.js';
import type { SalutRepository } from '../infrastructure/socrata/salutRepository.js';
import {
  buildSelectableLocations,
  humanizeAbsLabel,
  isCrypticAbsName,
  type SelectableLocation
} from './locationCatalog.js';
import { normalizeSearchText } from './locationSearch.js';

export type { SelectableLocation };

export const DEFAULT_RADIUS_METERS = 2_000;
export const MIN_RADIUS_METERS = 250;
export const MAX_RADIUS_METERS = 15_000;
const MAX_FACILITIES_RETURNED = 50;
const MAX_DEA_RETURNED = 100;

export const WAITING_LISTS_OFFICIAL_LINK = {
  labelCa: "Llistes d'espera oficials (CatSalut)",
  labelEs: 'Listas de espera oficiales (CatSalut)',
  url: 'https://salut.gencat.cat/ca/coneix-catsalut/acces-sistema-salut/llistes-espera/',
  noteCa: 'Consulta oficial actualitzada per hospital i regió sanitària al portal del CatSalut.',
  noteEs: 'Consulta oficial actualizada por hospital y región sanitaria en el portal del CatSalut.'
} as const;

export const LEGAL_DISCLAIMER = {
  ca: 'Radar Salut CAT és un visor independent i no oficial. No ofereix consell mèdic ni diagnòstics. Les dades es mostren tal qual les publiquen els portals oficials de la Generalitat de Catalunya i el CatSalut; la seva exactitud, vigència i possibles errates corresponen exclusivament a l’organisme emissor.',
  es: 'Radar Salut CAT es un visor independiente y no oficial. No ofrece asesoramiento médico ni diagnósticos. Los datos se muestran tal cual los publican los portales oficiales de la Generalitat de Catalunya y el CatSalut; su exactitud, vigencia y posibles erratas corresponden exclusivamente al organismo emisor.'
} as const;

export interface AbsListItem {
  code: string;
  name: string;
  healthRegionName: string;
  healthSectorName: string;
  centroid: GeoPoint;
  population: AbsPopulation | null;
}

export interface SourceHealthEntry {
  ok: boolean;
  fromCache: boolean;
  stale: boolean;
  attribution: DatasetAttribution;
  error?: string;
}

export interface RadiografiaReport {
  query: { lat: number; lng: number; radiusMeters: number };
  generatedAt: string;
  abs: AbsArea | null;
  population: AbsPopulation | null;
  epidemiology: SivicEpidemiologySummary | null;
  vaccination: SivicVaccinationSummary | null;
  facilities: {
    total: number;
    countsByCategory: Record<HealthFacilityCategory, number>;
    items: Array<HealthFacility & { distanceMeters: number }>;
  };
  dea: {
    total: number;
    nearestMeters: number | null;
    items: Array<DeaDevice & { distanceMeters: number }>;
  };
  nearestResources: NearestHealthResources;
  benchmarks: {
    population: PopulationBenchmark | null;
    epidemiology: SivicEpidemiologyBenchmark | null;
    vaccination: SivicVaccinationBenchmark | null;
  };
  waitingLists: typeof WAITING_LISTS_OFFICIAL_LINK;
  sources: Record<
    'abs' | 'population' | 'epidemiology' | 'vaccination' | 'facilities' | 'dea',
    SourceHealthEntry
  >;
  disclaimer: { ca: string; es: string };
}

function emptyCategoryCounts(): Record<HealthFacilityCategory, number> {
  return {
    cap: 0,
    cuap: 0,
    hospital: 0,
    sociosanitari: 0,
    salut_mental: 0,
    cas: 0,
    altre: 0
  };
}

function toSourceEntry<T>(
  settled: PromiseSettledResult<RepositoryResult<T>>,
  fallbackAttribution: DatasetAttribution
): SourceHealthEntry {
  if (settled.status === 'rejected') {
    const message =
      settled.reason instanceof Error ? settled.reason.message : String(settled.reason);
    return {
      ok: false,
      fromCache: false,
      stale: false,
      attribution: fallbackAttribution,
      error: message
    };
  }
  const value = settled.value;
  if (value.ok) {
    return {
      ok: true,
      fromCache: value.fromCache,
      stale: value.stale,
      attribution: value.attribution
    };
  }
  return {
    ok: false,
    fromCache: false,
    stale: false,
    attribution: value.attribution,
    error: value.error
  };
}

/** Orchestrates open health datasets resiliently using `Promise.allSettled`. */
export class RadiografiaService {
  constructor(private readonly repo: SalutRepository) {}

  async listAbsSummaries(regionFilter?: string): Promise<{
    items: AbsListItem[];
    sources: { abs: SourceHealthEntry; population: SourceHealthEntry };
  }> {
    const [absSettled, popSettled] = await Promise.allSettled([
      this.repo.getAbsAreas(),
      this.repo.getAbsPopulationMap()
    ]);

    const areas =
      absSettled.status === 'fulfilled' && absSettled.value.ok ? absSettled.value.data : [];
    const popMap =
      popSettled.status === 'fulfilled' && popSettled.value.ok ? popSettled.value.data : {};
    const regionNorm = regionFilter ? normalizeSearchText(regionFilter) : '';

    const items: AbsListItem[] = [];
    for (const area of areas) {
      if (regionNorm && !normalizeSearchText(area.healthRegionName).includes(regionNorm)) {
        continue;
      }
      const population = Object.hasOwn(popMap, area.code) ? (popMap[area.code] ?? null) : null;
      items.push({
        code: area.code,
        name: area.name,
        healthRegionName: area.healthRegionName,
        healthSectorName: area.healthSectorName,
        centroid: area.centroid,
        population
      });
    }
    items.sort((a, b) => a.name.localeCompare(b.name));

    return {
      items,
      sources: {
        abs: toSourceEntry(
          absSettled,
          buildAttribution(DATASET_IDS.ABS_AREAS, 'Àrees Bàsiques de Salut (ABS)')
        ),
        population: toSourceEntry(
          popSettled,
          buildAttribution(
            DATASET_IDS.ABS_POPULATION,
            'Població per Àrea Bàsica de Salut (CatSalut RCA)'
          )
        )
      }
    };
  }

  async listSelectableLocations(): Promise<{ items: SelectableLocation[]; regions: string[] }> {
    const [absSettled, facSettled, namesSettled] = await Promise.allSettled([
      this.repo.getAbsAreas(),
      this.repo.getHealthFacilities(),
      this.repo.getAbsDisplayNames()
    ]);
    const areas =
      absSettled.status === 'fulfilled' && absSettled.value.ok ? absSettled.value.data : [];
    const facilities =
      facSettled.status === 'fulfilled' && facSettled.value.ok ? facSettled.value.data : [];
    const displayNames =
      namesSettled.status === 'fulfilled' && namesSettled.value.ok ? namesSettled.value.data : {};
    return buildSelectableLocations(areas, facilities, displayNames);
  }

  async getRadiografia(
    lat: number,
    lng: number,
    radiusMeters = DEFAULT_RADIUS_METERS
  ): Promise<RadiografiaReport> {
    const center: GeoPoint = { lat, lng };
    const bbox = boundingBoxForRadius(center, radiusMeters);

    const [
      absSettled,
      popSettled,
      facSettled,
      deaSettled,
      namesSettled,
      catEpiSettled,
      catVacSettled
    ] = await Promise.allSettled([
      this.repo.getAbsAreas(),
      this.repo.getAbsPopulationMap(),
      this.repo.getHealthFacilities(),
      this.repo.getDeaInBoundingBox(bbox),
      this.repo.getAbsDisplayNames(),
      this.repo.getSivicEpidemiologyCatalunya(),
      this.repo.getSivicVaccinationCatalunya()
    ]);

    const areas =
      absSettled.status === 'fulfilled' && absSettled.value.ok ? absSettled.value.data : [];
    const popMap =
      popSettled.status === 'fulfilled' && popSettled.value.ok ? popSettled.value.data : {};
    const allFacilities =
      facSettled.status === 'fulfilled' && facSettled.value.ok ? facSettled.value.data : [];
    const bboxDeas =
      deaSettled.status === 'fulfilled' && deaSettled.value.ok ? deaSettled.value.data : [];
    const displayNames =
      namesSettled.status === 'fulfilled' && namesSettled.value.ok ? namesSettled.value.data : {};
    const catEpi =
      catEpiSettled.status === 'fulfilled' && catEpiSettled.value.ok
        ? catEpiSettled.value.data
        : null;
    const catVac =
      catVacSettled.status === 'fulfilled' && catVacSettled.value.ok
        ? catVacSettled.value.data
        : null;

    const rawAbs = findAbsForPoint(center, areas);
    const eapDisplay =
      rawAbs && Object.hasOwn(displayNames, rawAbs.code) ? displayNames[rawAbs.code] : undefined;
    const abs =
      rawAbs && isCrypticAbsName(rawAbs.name) && eapDisplay
        ? { ...rawAbs, name: humanizeAbsLabel(rawAbs.name, [], eapDisplay) }
        : rawAbs;
    const population =
      abs && Object.hasOwn(popMap, abs.code) ? (popMap[abs.code] ?? null) : null;

    let epidemiology: SivicEpidemiologySummary | null = null;
    let vaccination: SivicVaccinationSummary | null = null;
    let epiSource: SourceHealthEntry = {
      ok: true,
      fromCache: false,
      stale: false,
      attribution: buildAttribution(
        DATASET_IDS.SIVIC_INFECTIONS,
        'SIVIC — Vigilància setmanal d’infeccions a Atenció Primària'
      )
    };
    let vacSource: SourceHealthEntry = {
      ok: true,
      fromCache: false,
      stale: false,
      attribution: buildAttribution(
        DATASET_IDS.SIVIC_VACCINATION,
        'SIVIC — Vacunació Grip i COVID-19 (60+)'
      )
    };
    if (abs) {
      const [epiSettled, vacSettled] = await Promise.allSettled([
        this.repo.getSivicEpidemiologyByAbs(abs.code, population?.totalPopulation),
        this.repo.getSivicVaccinationByAbs(abs.code)
      ]);
      epiSource = toSourceEntry(epiSettled, epiSource.attribution);
      if (epiSettled.status === 'fulfilled' && epiSettled.value.ok) {
        epidemiology = epiSettled.value.data;
      }
      vacSource = toSourceEntry(vacSettled, vacSource.attribution);
      if (vacSettled.status === 'fulfilled' && vacSettled.value.ok) {
        vaccination = vacSettled.value.data;
      }
    }

    const nearbyFacilitiesAll = filterAndSortByDistance(allFacilities, center, radiusMeters);
    const countsByCategory = emptyCategoryCounts();
    for (const facility of nearbyFacilitiesAll) {
      countsByCategory[facility.category] += 1;
    }

    const nearbyDeaAll = filterAndSortByDistance(bboxDeas, center, radiusMeters);
    const nearestResources = findNearestHealthResources(allFacilities, center);
    const catalunyaTotalPop = Object.values(popMap).reduce(
      (sum, item) => sum + item.totalPopulation,
      0
    );
    const benchmarks = {
      population: computePopulationBenchmark(popMap, population),
      epidemiology: computeSivicEpidemiologyBenchmark(epidemiology, catEpi, catalunyaTotalPop),
      vaccination: computeSivicVaccinationBenchmark(vaccination, catVac)
    };

    return {
      query: { lat, lng, radiusMeters },
      generatedAt: new Date().toISOString(),
      abs,
      population,
      epidemiology,
      vaccination,
      facilities: {
        total: nearbyFacilitiesAll.length,
        countsByCategory,
        items: nearbyFacilitiesAll.slice(0, MAX_FACILITIES_RETURNED)
      },
      dea: {
        total: nearbyDeaAll.length,
        nearestMeters: nearbyDeaAll[0]?.distanceMeters ?? null,
        items: nearbyDeaAll.slice(0, MAX_DEA_RETURNED)
      },
      nearestResources,
      benchmarks,
      waitingLists: WAITING_LISTS_OFFICIAL_LINK,
      sources: {
        abs: toSourceEntry(
          absSettled,
          buildAttribution(DATASET_IDS.ABS_AREAS, 'Àrees Bàsiques de Salut (ABS)')
        ),
        population: toSourceEntry(
          popSettled,
          buildAttribution(
            DATASET_IDS.ABS_POPULATION,
            'Població per Àrea Bàsica de Salut (CatSalut RCA)'
          )
        ),
        epidemiology: epiSource,
        vaccination: vacSource,
        facilities: toSourceEntry(
          facSettled,
          buildAttribution(DATASET_IDS.HEALTH_FACILITIES, 'Equipaments sanitaris de Catalunya')
        ),
        dea: toSourceEntry(
          deaSettled,
          buildAttribution(
            DATASET_IDS.DEA_DEVICES,
            'Registre de desfibril·ladors (DEA) de Catalunya'
          )
        )
      },
      disclaimer: LEGAL_DISCLAIMER
    };
  }
}
