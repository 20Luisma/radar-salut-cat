import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LocationSearchService, normalizeSearchText } from '../../src/application/locationSearch.js';
import { JsonDiskCache } from '../../src/infrastructure/cache/jsonCache.js';
import { loadConfig } from '../../src/infrastructure/config.js';
import { FIXTURE_ABS_AREAS, FIXTURE_FACILITIES } from '../../src/infrastructure/fixtures/offlineFixtures.js';
import { ErrorLogger } from '../../src/infrastructure/logger.js';
import { DATASET_IDS, buildAttribution } from '../../src/infrastructure/socrata/datasets.js';
import type { SalutRepository } from '../../src/infrastructure/socrata/salutRepository.js';

const tempDirs: string[] = [];

async function makeTempDir(): Promise<string> {
  const dir = await mkdtemp(path.join(tmpdir(), 'radar-salut-search-'));
  tempDirs.push(dir);
  return dir;
}

function makeFakeRepo(): SalutRepository {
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
      data: {},
      fromCache: false,
      stale: false,
      attribution: buildAttribution(DATASET_IDS.PRIMARY_CARE, 'EAP')
    }),
    getAbsPopulationMap: async () => ({
      ok: true,
      data: {},
      fromCache: false,
      stale: false,
      attribution: buildAttribution(DATASET_IDS.ABS_POPULATION, 'Pop')
    }),
    getPrimaryCareByAbs: async () => ({
      ok: true,
      data: null,
      fromCache: false,
      stale: false,
      attribution: buildAttribution(DATASET_IDS.PRIMARY_CARE, 'PC')
    }),
    getPrimaryCareCatalunyaBenchmark: async () => ({
      ok: true,
      data: null,
      fromCache: false,
      stale: false,
      attribution: buildAttribution(DATASET_IDS.PRIMARY_CARE, 'PC CAT')
    }),
    getSivicEpidemiologyByAbs: async () => ({
      ok: true,
      data: null,
      fromCache: false,
      stale: false,
      attribution: buildAttribution(DATASET_IDS.SIVIC_INFECTIONS, 'SIVIC Epi')
    }),
    getSivicEpidemiologyCatalunya: async () => ({
      ok: true,
      data: null,
      fromCache: false,
      stale: false,
      attribution: buildAttribution(DATASET_IDS.SIVIC_INFECTIONS, 'SIVIC Epi CAT')
    }),
    getSivicVaccinationByAbs: async () => ({
      ok: true,
      data: null,
      fromCache: false,
      stale: false,
      attribution: buildAttribution(DATASET_IDS.SIVIC_VACCINATION, 'SIVIC Vac')
    }),
    getSivicVaccinationCatalunya: async () => ({
      ok: true,
      data: null,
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
      data: [],
      fromCache: false,
      stale: false,
      attribution: buildAttribution(DATASET_IDS.DEA_DEVICES, 'DEA')
    })
  };
}

afterEach(async () => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) await rm(dir, { recursive: true, force: true });
  }
});

describe('LocationSearchService', () => {
  it('normalizes diacritics and finds ABS, municipalities and facilities locally', async () => {
    const dir = await makeTempDir();
    expect(normalizeSearchText('  Atenció Primària  ')).toBe('atencio primaria');

    const service = new LocationSearchService({
      repo: makeFakeRepo(),
      cache: new JsonDiskCache(dir),
      config: loadConfig({ OFFLINE_FIXTURES: 'true', CACHE_DIR: dir, LOG_DIR: dir }),
      logger: new ErrorLogger(dir)
    });

    expect(await service.search('a')).toEqual([]);
    const eixample = await service.search('eixample');
    expect(eixample[0]?.type).toBe('abs');
    expect(eixample[0]?.absCode).toBe('054');

    const girona = await service.search('güell');
    expect(girona.some((item) => item.type === 'facility' && item.label === 'CAP Güell')).toBe(true);

    const bcn = await service.search('barcelona', 4);
    expect(bcn).toHaveLength(4);
    expect(bcn.some((item) => item.type === 'municipality')).toBe(true);
  });

  it('uses cached Nominatim fallback in live mode and degrades silently on failure', async () => {
    const dir = await makeTempDir();
    const logger = new ErrorLogger(dir);
    const warnSpy = vi.spyOn(logger, 'warn');
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValueOnce(
      new Response(
        JSON.stringify([
          { lat: '41.4036', lon: '2.1744', display_name: 'Sagrada Família, Barcelona, Catalunya' },
          { lat: '40.4168', lon: '-3.7038', display_name: 'Madrid, Spain' }
        ]),
        { status: 200 }
      )
    );

    const service = new LocationSearchService({
      repo: makeFakeRepo(),
      cache: new JsonDiskCache(dir),
      config: loadConfig({ OFFLINE_FIXTURES: 'false', CACHE_DIR: dir, LOG_DIR: dir }),
      logger,
      fetchFn: fetchMock
    });

    const first = await service.search('sagrada familia');
    expect(first).toHaveLength(1);
    expect(first[0]?.type).toBe('address');
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const cached = await service.search('sagrada familia');
    expect(cached).toHaveLength(1);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    fetchMock.mockResolvedValueOnce(new Response('error', { status: 503 }));
    const failed = await service.search('carrer inexistent');
    expect(failed).toEqual([]);
    expect(warnSpy).toHaveBeenCalledWith('nominatim_search_failed', expect.any(Object));
  });
});
