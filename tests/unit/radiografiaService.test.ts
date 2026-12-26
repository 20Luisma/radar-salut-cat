import { describe, expect, it } from 'vitest';
import {
  buildSelectableLocations,
  formatEapDisplayName,
  formatMunicipalityName,
  humanizeAbsLabel,
  isCrypticAbsName
} from '../../src/application/locationCatalog.js';
import { RadiografiaService } from '../../src/application/radiografiaService.js';
import {
  FIXTURE_ABS_AREAS,
  FIXTURE_ABS_DISPLAY_NAMES,
  FIXTURE_ABS_POPULATION,
  FIXTURE_DEA_DEVICES,
  FIXTURE_FACILITIES,
  FIXTURE_PRIMARY_CARE,
  FIXTURE_PRIMARY_CARE_CATALUNYA
} from '../../src/infrastructure/fixtures/offlineFixtures.js';
import {
  FIXTURE_SIVIC_EPIDEMIOLOGY,
  FIXTURE_SIVIC_EPIDEMIOLOGY_CATALUNYA,
  FIXTURE_SIVIC_VACCINATION,
  FIXTURE_SIVIC_VACCINATION_CATALUNYA
} from '../../src/infrastructure/fixtures/sivicFixtures.js';
import { DATASET_IDS, buildAttribution } from '../../src/infrastructure/socrata/datasets.js';
import type { SalutRepository } from '../../src/infrastructure/socrata/salutRepository.js';

function createFakeRepo(overrides: Partial<SalutRepository> = {}): SalutRepository {
  return {
    getAbsAreas: async () => ({
      ok: true,
      data: [...FIXTURE_ABS_AREAS],
      fromCache: false,
      stale: false,
      attribution: buildAttribution(DATASET_IDS.ABS_AREAS, 'ABS')
    }),
    getAbsDisplayNames: async () => ({
      ok: true,
      data: { ...FIXTURE_ABS_DISPLAY_NAMES },
      fromCache: false,
      stale: false,
      attribution: buildAttribution(DATASET_IDS.PRIMARY_CARE, 'EAP')
    }),
    getAbsPopulationMap: async () => ({
      ok: true,
      data: { ...FIXTURE_ABS_POPULATION },
      fromCache: false,
      stale: false,
      attribution: buildAttribution(DATASET_IDS.ABS_POPULATION, 'Pop')
    }),
    getPrimaryCareByAbs: async (code) => ({
      ok: true,
      data: FIXTURE_PRIMARY_CARE[code] ?? null,
      fromCache: false,
      stale: false,
      attribution: buildAttribution(DATASET_IDS.PRIMARY_CARE, 'PC')
    }),
    getPrimaryCareCatalunyaBenchmark: async () => ({
      ok: true,
      data: FIXTURE_PRIMARY_CARE_CATALUNYA,
      fromCache: false,
      stale: false,
      attribution: buildAttribution(DATASET_IDS.PRIMARY_CARE, 'PC CAT')
    }),
    getSivicEpidemiologyByAbs: async (code) => ({
      ok: true,
      data: FIXTURE_SIVIC_EPIDEMIOLOGY[code] ?? null,
      fromCache: false,
      stale: false,
      attribution: buildAttribution(DATASET_IDS.SIVIC_INFECTIONS, 'SIVIC Epi')
    }),
    getSivicEpidemiologyCatalunya: async () => ({
      ok: true,
      data: FIXTURE_SIVIC_EPIDEMIOLOGY_CATALUNYA,
      fromCache: false,
      stale: false,
      attribution: buildAttribution(DATASET_IDS.SIVIC_INFECTIONS, 'SIVIC Epi CAT')
    }),
    getSivicVaccinationByAbs: async (code) => ({
      ok: true,
      data: FIXTURE_SIVIC_VACCINATION[code] ?? null,
      fromCache: false,
      stale: false,
      attribution: buildAttribution(DATASET_IDS.SIVIC_VACCINATION, 'SIVIC Vac')
    }),
    getSivicVaccinationCatalunya: async () => ({
      ok: true,
      data: FIXTURE_SIVIC_VACCINATION_CATALUNYA,
      fromCache: false,
      stale: false,
      attribution: buildAttribution(DATASET_IDS.SIVIC_VACCINATION, 'SIVIC Vac CAT')
    }),
    getHealthFacilities: async () => ({
      ok: true,
      data: [...FIXTURE_FACILITIES],
      fromCache: false,
      stale: false,
      attribution: buildAttribution(DATASET_IDS.HEALTH_FACILITIES, 'Fac')
    }),
    getDeaInBoundingBox: async () => ({
      ok: true,
      data: [...FIXTURE_DEA_DEVICES],
      fromCache: false,
      stale: false,
      attribution: buildAttribution(DATASET_IDS.DEA_DEVICES, 'DEA')
    }),
    ...overrides
  };
}

describe('RadiografiaService', () => {
  it('builds complete radiografia for Barcelona and Girona fixture points', async () => {
    const service = new RadiografiaService(createFakeRepo());

    const bcn = await service.getRadiografia(41.3888, 2.1618, 3_000);
    expect(bcn.abs?.code).toBe('054');
    expect(bcn.population?.year).toBe(2026);
    expect(bcn.epidemiology?.latestWeek.year).toBe(2026);
    expect(bcn.epidemiology?.socioeconomicQuartile).toBe(1);
    expect(bcn.vaccination?.campaigns[0]?.seasonYear).toBe(2026);
    expect(bcn.facilities.countsByCategory.cap).toBeGreaterThanOrEqual(1);
    expect(bcn.dea.total).toBe(1);
    expect(bcn.dea.nearestMeters).not.toBeNull();
    expect(bcn.waitingLists.url).toContain('llistes-espera');
    expect(bcn.nearestResources.cap?.id).toBe('fx-cap-bcn-1');
    expect(bcn.nearestResources.hospital?.id).toBe('fx-hosp-bcn-1');
    expect(bcn.benchmarks.population?.absCount).toBe(3);
    expect(bcn.benchmarks.epidemiology?.latestWeek.year).toBe(2026);
    expect(bcn.benchmarks.vaccination?.byCampaign['Grip: Campanya 2026']?.catalunyaCoveragePct).toBe(42.35);
    expect(bcn.sources.abs.ok).toBe(true);
    expect(bcn.sources.epidemiology.ok).toBe(true);
    expect(bcn.sources.vaccination.ok).toBe(true);

    const girona = await service.getRadiografia(41.9818, 2.8237, 2_000);
    expect(girona.abs?.code).toBe('121');
  });

  it('handles points inside Catalunya without a matching ABS polygon', async () => {
    const service = new RadiografiaService(createFakeRepo());
    const report = await service.getRadiografia(41.1189, 1.2445, 2_000);
    expect(report.abs).toBeNull();
    expect(report.population).toBeNull();
    expect(report.epidemiology).toBeNull();
    expect(report.vaccination).toBeNull();
    expect(report.dea.total).toBe(0);
    expect(report.dea.nearestMeters).toBeNull();
  });

  it('degrades gracefully when individual datasets fail', async () => {
    const service = new RadiografiaService(
      createFakeRepo({
        getAbsPopulationMap: async () => ({
          ok: false,
          data: null,
          fromCache: false,
          stale: false,
          error: 'HTTP 503',
          attribution: buildAttribution(DATASET_IDS.ABS_POPULATION, 'Pop')
        }),
        getDeaInBoundingBox: async () => {
          throw new Error('timeout');
        }
      })
    );

    const report = await service.getRadiografia(41.3888, 2.1618, 3_000);
    expect(report.abs?.code).toBe('054');
    expect(report.population).toBeNull();
    expect(report.dea.total).toBe(0);
    expect(report.sources.population.ok).toBe(false);
    expect(report.sources.population.error).toBe('HTTP 503');
    expect(report.sources.dea.ok).toBe(false);
    expect(report.sources.dea.error).toBe('timeout');
    expect(report.sources.facilities.ok).toBe(true);
  });

  it('lists ABS summaries with optional region filtering', async () => {
    const service = new RadiografiaService(createFakeRepo());
    const all = await service.listAbsSummaries();
    expect(all.items).toHaveLength(3);
    expect(all.items[0]?.name).toBe('Agramunt');

    const girona = await service.listAbsSummaries('girona');
    expect(girona.items).toHaveLength(1);
    expect(girona.items[0]?.code).toBe('121');
  });

  it('formats Catalan municipality names and builds deduplicated selectable locations', async () => {
    expect(formatMunicipalityName('CORNELLÀ DE LLOBREGAT')).toBe('Cornellà de Llobregat');
    expect(formatMunicipalityName("L'HOSPITALET DE LLOBREGAT")).toBe("L'Hospitalet de Llobregat");
    expect(formatMunicipalityName('   ')).toBe('');

    expect(isCrypticAbsName('Barcelona - 07D')).toBe(true);
    expect(isCrypticAbsName('Sabadell - 3B')).toBe(true);
    expect(isCrypticAbsName('Cornellà de Llobregat - 2')).toBe(true);
    expect(isCrypticAbsName('Esparreguera')).toBe(false);
    expect(humanizeAbsLabel('Barcelona - 07D', ['Consultori Test', 'CAP Roger de Flor'])).toBe(
      'Barcelona — CAP Roger de Flor / Consultori Test'
    );
    expect(humanizeAbsLabel('Esparreguera', ['CAP Esparreguera'])).toBe('Esparreguera');
    expect(humanizeAbsLabel('Barcelona - 07D', [])).toBe('Barcelona - 07D');

    expect(formatEapDisplayName('EAP Barcelona 1A - Barceloneta')).toBe('Barcelona — Barceloneta');
    expect(formatEapDisplayName('EAP Cornellà de Llobregat 2 -St Ildefons')).toBe(
      'Cornellà de Llobregat — St Ildefons'
    );
    expect(formatEapDisplayName('EAP Agramunt')).toBe('Agramunt');
    expect(formatEapDisplayName('   ')).toBe('');

    const crypticAreas = FIXTURE_ABS_AREAS.map((area) =>
      area.code === '054' ? { ...area, name: 'Barcelona - 07D' } : area
    );
    const humanized = buildSelectableLocations(crypticAreas, FIXTURE_FACILITIES);
    expect(humanized.items.find((item) => item.id === 'abs:054')?.label).toBe(
      'Barcelona — CAP Roger de Flor'
    );
    const fromEap = buildSelectableLocations(crypticAreas, FIXTURE_FACILITIES, {
      '054': 'EAP Barcelona 7D - Lisboa'
    });
    expect(fromEap.items.find((item) => item.id === 'abs:054')?.label).toBe('Barcelona — Lisboa');

    const service = new RadiografiaService(createFakeRepo());
    const catalog = await service.listSelectableLocations();
    expect(catalog.regions).toEqual(['Barcelona', 'Girona', 'Lleida']);
    expect(catalog.items.some((item) => item.id === 'abs:054')).toBe(true);
    expect(catalog.items.some((item) => item.id === 'muni:barcelona' && item.label === 'Barcelona')).toBe(true);
    expect(catalog.items.some((item) => item.id === 'muni:agramunt')).toBe(false);
  });
});
