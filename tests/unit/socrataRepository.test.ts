import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { JsonDiskCache } from '../../src/infrastructure/cache/jsonCache.js';
import { loadConfig } from '../../src/infrastructure/config.js';
import { ErrorLogger } from '../../src/infrastructure/logger.js';
import { DATASET_IDS } from '../../src/infrastructure/socrata/datasets.js';
import { SalutDataRepository } from '../../src/infrastructure/socrata/salutRepository.js';
import { SocrataClient, escapeSoqlLiteral } from '../../src/infrastructure/socrata/socrataClient.js';

const tempDirs: string[] = [];

async function makeTempDir(): Promise<string> {
  const dir = await mkdtemp(path.join(tmpdir(), 'radar-salut-repo-'));
  tempDirs.push(dir);
  return dir;
}

afterEach(async () => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) {
      await rm(dir, { recursive: true, force: true });
    }
  }
});

describe('SocrataClient', () => {
  it('escapes SoQL literals and validates dataset IDs', async () => {
    expect(escapeSoqlLiteral("d'Olot\n\t")).toBe("d''Olot");
    const client = new SocrataClient({ timeoutMs: 1_000, fetchFn: vi.fn() });
    await expect(client.query('../invalid')).rejects.toThrow('Invalid Socrata dataset ID');
  });

  it('builds query strings and handles HTTP and payload errors', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValueOnce(
      new Response(JSON.stringify([{ ok: 1 }]), { status: 200 })
    );
    const client = new SocrataClient({ timeoutMs: 2_000, fetchFn: fetchMock });
    const rows = await client.query(DATASET_IDS.ABS_AREAS, {
      select: 'codi,nom',
      where: "codi='001'",
      limit: 5,
      offset: 0
    });
    expect(rows).toEqual([{ ok: 1 }]);
    const calledUrl = new URL(String(fetchMock.mock.calls[0]?.[0]));
    expect(calledUrl.searchParams.get('$select')).toBe('codi,nom');
    expect(calledUrl.searchParams.get('$where')).toBe("codi='001'");
    expect(calledUrl.searchParams.get('$limit')).toBe('5');
    expect(calledUrl.searchParams.get('$offset')).toBe('0');

    fetchMock.mockResolvedValueOnce(new Response('rate limited', { status: 429 }));
    await expect(client.query(DATASET_IDS.ABS_AREAS)).rejects.toThrow('Socrata HTTP 429');

    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ not: 'array' }), { status: 200 }));
    await expect(client.query(DATASET_IDS.ABS_AREAS)).rejects.toThrow('non-array');
  });
});

describe('SalutDataRepository', () => {
  it('serves all datasets from offline fixtures with zero network calls', async () => {
    const dir = await makeTempDir();
    const fetchMock = vi.fn<typeof fetch>();
    const repo = new SalutDataRepository({
      config: loadConfig({ OFFLINE_FIXTURES: 'true', CACHE_DIR: dir, LOG_DIR: dir }),
      cache: new JsonDiskCache(dir),
      client: new SocrataClient({ timeoutMs: 1_000, fetchFn: fetchMock }),
      logger: new ErrorLogger(dir)
    });

    expect((await repo.getAbsAreas()).ok).toBe(true);
    expect((await repo.getAbsDisplayNames()).data?.['054']).toContain('Eixample');
    expect((await repo.getAbsPopulationMap()).ok).toBe(true);
    expect((await repo.getPrimaryCareByAbs('54')).data?.absCode).toBe('054');
    expect((await repo.getPrimaryCareByAbs('toString')).data).toBeNull();
    expect((await repo.getPrimaryCareByAbs('__proto__')).data).toBeNull();
    expect((await repo.getPrimaryCareByAbs('')).data).toBeNull();
    expect((await repo.getPrimaryCareCatalunyaBenchmark()).data?.spendingPerCapitaEur).toBe(197.78);
    expect((await repo.getHealthFacilities()).data?.length).toBeGreaterThan(0);
    const deas = await repo.getDeaInBoundingBox({
      minLat: 41.38,
      maxLat: 41.41,
      minLng: 2.15,
      maxLng: 2.19
    });
    expect(deas.ok && deas.data.length).toBe(1);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('caches live responses and falls back to stale cache when Socrata fails', async () => {
    const dir = await makeTempDir();
    const cache = new JsonDiskCache(dir);
    const logger = new ErrorLogger(dir);
    const warnSpy = vi.spyOn(logger, 'warn');
    const fetchMock = vi.fn<typeof fetch>();

    const repo = new SalutDataRepository({
      config: loadConfig({ OFFLINE_FIXTURES: 'false', CACHE_DIR: dir, LOG_DIR: dir }),
      cache,
      client: new SocrataClient({ timeoutMs: 1_000, fetchFn: fetchMock }),
      logger
    });

    const absSample = [
      {
        codi: '001',
        nom: 'Agramunt',
        codi_sector_sanitari: '6112',
        nom_sector_sanitari: 'Lleida Est',
        codi_regio_sanitaria: '61',
        nom_regio_sanitaria: 'Lleida',
        geometry: {
          type: 'MultiPolygon',
          coordinates: [
            [
              [
                [1.0, 41.7],
                [1.2, 41.7],
                [1.2, 41.9],
                [1.0, 41.9],
                [1.0, 41.7]
              ]
            ]
          ]
        }
      }
    ];
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(absSample), { status: 200 }));

    const first = await repo.getAbsAreas();
    expect(first.ok && first.fromCache).toBe(false);
    expect(first.ok && first.data).toHaveLength(1);

    const second = await repo.getAbsAreas();
    expect(second.ok && second.fromCache).toBe(true);
    expect(second.ok && second.stale).toBe(false);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // Force stale cache entry and simulate upstream outage (503).
    await cache.write('abs_areas_v1', first.ok ? first.data : [], 1, Date.now() - 10_000);
    fetchMock.mockResolvedValueOnce(new Response('unavailable', { status: 503 }));
    const staleFallback = await repo.getAbsAreas();
    expect(staleFallback.ok).toBe(true);
    expect(staleFallback.fromCache).toBe(true);
    expect(staleFallback.stale).toBe(true);
    expect(warnSpy).toHaveBeenCalledWith('socrata_fetch_failed', expect.any(Object));
  });

  it('returns ok:false without throwing when uncached live requests fail', async () => {
    const dir = await makeTempDir();
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(new Response('boom', { status: 500 }));
    const repo = new SalutDataRepository({
      config: loadConfig({ OFFLINE_FIXTURES: 'false', CACHE_DIR: dir, LOG_DIR: dir }),
      cache: new JsonDiskCache(dir),
      client: new SocrataClient({ timeoutMs: 1_000, fetchFn: fetchMock }),
      logger: new ErrorLogger(dir)
    });

    const fac = await repo.getHealthFacilities();
    expect(fac.ok).toBe(false);
    expect(fac.data).toBeNull();

    const dea = await repo.getDeaInBoundingBox({ minLat: 41.3, maxLat: 41.4, minLng: 2.1, maxLng: 2.2 });
    expect(dea.ok).toBe(false);
    expect(dea.data).toBeNull();
  });

  it('queries live population, primary care, facilities and DEA bounding boxes properly', async () => {
    const dir = await makeTempDir();
    const fetchMock = vi.fn<typeof fetch>();
    fetchMock
      .mockResolvedValueOnce(new Response(JSON.stringify([{ max_any: '2026' }]), { status: 200 }))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify([{ abs_codi: '1', abs_nom: 'AGRAMUNT', rs_nom: 'LLEIDA', poblacio_total: '1000' }]),
          { status: 200 }
        )
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify([{ abs_codi: '1', poblacio_65_mes: '200' }]), { status: 200 })
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify([
            { any: '2022', codi_indicador: 'APDG00101', indicador: 'Població assignada', nom_variable: 'ind_0', sum_valor: '1000' }
          ]),
          { status: 200 }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify([
            { idequipament: '1', nom: 'CAP Test', categoria: 'Salut|1. CAP|', latitud: '41.39', longitud: '2.17' }
          ]),
          { status: 200 }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify([
            { numero_inscripcio: '1', nom_centre: 'Inside', latitud: '41.39', longitud: '2.17', titular: 'SECRET' },
            { numero_inscripcio: '2', nom_centre: 'Outside', latitud: '41.44', longitud: '2.17', titular: 'SECRET2' }
          ]),
          { status: 200 }
        )
      );

    const repo = new SalutDataRepository({
      config: loadConfig({ OFFLINE_FIXTURES: 'false', CACHE_DIR: dir, LOG_DIR: dir }),
      cache: new JsonDiskCache(dir),
      client: new SocrataClient({ timeoutMs: 1_000, fetchFn: fetchMock }),
      logger: new ErrorLogger(dir)
    });

    const pop = await repo.getAbsPopulationMap();
    expect(pop.ok && pop.data['001']?.pct65Plus).toBe(20);

    const pc = await repo.getPrimaryCareByAbs('1');
    expect(pc.ok && pc.data?.year).toBe(2022);

    const fac = await repo.getHealthFacilities();
    expect(fac.ok && fac.data).toHaveLength(1);

    const dea = await repo.getDeaInBoundingBox({ minLat: 41.38, maxLat: 41.41, minLng: 2.16, maxLng: 2.18 });
    expect(dea.ok && dea.data).toHaveLength(1);
    expect(JSON.stringify(dea)).not.toContain('SECRET');
    const deaUrl = new URL(String(fetchMock.mock.calls[5]?.[0]));
    expect(deaUrl.searchParams.get('$select')).not.toContain('titular');
    expect(deaUrl.searchParams.get('$order')).toBe('numero_inscripcio ASC');

    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify([
          { any: '2022', codi_indicador: 'APDG00101', nom_variable: 'ind_0', sum_valor: '1000' },
          { any: '2022', codi_indicador: 'APDG00401', nom_variable: 'ind_0', sum_valor: '200000' }
        ]),
        { status: 200 }
      )
    );
    const catBench = await repo.getPrimaryCareCatalunyaBenchmark();
    expect(catBench.ok && catBench.data?.spendingPerCapitaEur).toBe(200);

    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify([
          { codi_abs_c: '16', up_c: 'EAP Barcelona 1A - Barceloneta' },
          { codi_abs_c: '110', abs_c: 'CORNELLÀ DE LLOBREGAT 3 - GAVARRA' }
        ]),
        { status: 200 }
      )
    );
    const names = await repo.getAbsDisplayNames();
    expect(names.ok && names.data['016']).toBe('EAP Barcelona 1A - Barceloneta');
    expect(names.ok && names.data['110']).toBe('CORNELLÀ DE LLOBREGAT 3 - GAVARRA');
  });

  it('rejects non-empty unparseable ABS payloads instead of caching empty data', async () => {
    const dir = await makeTempDir();
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(JSON.stringify([{ broken: true }]), { status: 200 }));
    const repo = new SalutDataRepository({
      config: loadConfig({ OFFLINE_FIXTURES: 'false', CACHE_DIR: dir, LOG_DIR: dir }),
      cache: new JsonDiskCache(dir),
      client: new SocrataClient({ timeoutMs: 1_000, fetchFn: fetchMock }),
      logger: new ErrorLogger(dir)
    });

    const result = await repo.getAbsAreas();
    expect(result.ok).toBe(false);
    expect(result.data).toBeNull();
  });

  it('paginates DEA queries across multiple pages until a short page is returned', async () => {
    const dir = await makeTempDir();
    const fullPage = Array.from({ length: 2000 }, (_, i) => ({
      numero_inscripcio: String(i + 1),
      nom_centre: `DEA ${i + 1}`,
      latitud: i === 0 ? '41.39' : '41.44',
      longitud: '2.17'
    }));
    const secondPage = [
      {
        numero_inscripcio: '2001',
        nom_centre: 'DEA Page 2',
        latitud: '41.395',
        longitud: '2.175'
      }
    ];
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(JSON.stringify(fullPage), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify(secondPage), { status: 200 }));

    const repo = new SalutDataRepository({
      config: loadConfig({ OFFLINE_FIXTURES: 'false', CACHE_DIR: dir, LOG_DIR: dir }),
      cache: new JsonDiskCache(dir),
      client: new SocrataClient({ timeoutMs: 1_000, fetchFn: fetchMock }),
      logger: new ErrorLogger(dir)
    });

    const dea = await repo.getDeaInBoundingBox({ minLat: 41.38, maxLat: 41.41, minLng: 2.16, maxLng: 2.18 });
    expect(dea.ok).toBe(true);
    expect(dea.ok && dea.data.map((d) => d.registrationId)).toEqual(['1', '2001']);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(new URL(String(fetchMock.mock.calls[1]?.[0])).searchParams.get('$offset')).toBe('2000');
  });

  it('serves live and fixture SIVIC epidemiology and vaccination data with caching and stale fallback', async () => {
    const dir = await makeTempDir();
    const offlineRepo = new SalutDataRepository({
      config: loadConfig({ OFFLINE_FIXTURES: 'true', CACHE_DIR: dir, LOG_DIR: dir }),
      cache: new JsonDiskCache(dir),
      client: new SocrataClient({ timeoutMs: 1_000, fetchFn: vi.fn() }),
      logger: new ErrorLogger(dir)
    });
    expect((await offlineRepo.getSivicEpidemiologyByAbs('54', 32450)).data?.latestWeek.year).toBe(2026);
    expect((await offlineRepo.getSivicEpidemiologyByAbs('')).data).toBeNull();
    expect((await offlineRepo.getSivicEpidemiologyCatalunya()).data?.totalCases).toBeGreaterThan(0);
    expect((await offlineRepo.getSivicVaccinationByAbs('54')).data?.campaigns.length).toBe(3);
    expect((await offlineRepo.getSivicVaccinationByAbs('')).data).toBeNull();
    expect((await offlineRepo.getSivicVaccinationCatalunya()).data?.absCode).toBe('CAT');

    const liveDir = await makeTempDir();
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify([
            { data_inici: '2026-12-14T00:00:00.000', data_final: '2026-12-20T00:00:00.000', setmana_epidemiologica: '51', any: '2026' },
            { data_inici: '2026-12-07T00:00:00.000', data_final: '2026-12-13T00:00:00.000', setmana_epidemiologica: '50', any: '2026' }
          ]),
          { status: 200 }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify([
            { data_final: '2026-12-20T00:00:00.000', diagnostic: 'Grip', casos: '30', ise: '2' },
            { data_final: '2026-12-13T00:00:00.000', diagnostic: 'Grip', casos: '21', ise: '2' }
          ]),
          { status: 200 }
        )
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify([{ diagnostic: 'Grip', casos: '11850' }]), { status: 200 })
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify([
            { campanya: 'Grip: Campanya 2026', vacunats: '3221', poblacio: '6786' },
            { campanya: 'COVID-19: Campanya 2026', vacunats: '2634', poblacio: '6786' }
          ]),
          { status: 200 }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify([{ campanya: 'Grip: Campanya 2026', vacunats: '954304', poblacio: '2253111' }]),
          { status: 200 }
        )
      );

    const liveRepo = new SalutDataRepository({
      config: loadConfig({ OFFLINE_FIXTURES: 'false', CACHE_DIR: liveDir, LOG_DIR: liveDir }),
      cache: new JsonDiskCache(liveDir),
      client: new SocrataClient({ timeoutMs: 1_000, fetchFn: fetchMock }),
      logger: new ErrorLogger(liveDir)
    });

    const absEpi = await liveRepo.getSivicEpidemiologyByAbs('51', 20_000);
    expect(absEpi.ok && absEpi.data?.totalCases).toBe(30);
    expect(absEpi.ok && absEpi.data?.socioeconomicQuartile).toBe(2);
    const weekUrl = new URL(String(fetchMock.mock.calls[0]?.[0]));
    expect(weekUrl.searchParams.get('$order')).toBe('data_final DESC');

    const catEpi = await liveRepo.getSivicEpidemiologyCatalunya();
    expect(catEpi.ok && catEpi.data?.byDiagnostic['Grip']).toBe(11_850);

    const absVac = await liveRepo.getSivicVaccinationByAbs('051');
    expect(absVac.ok && absVac.data?.campaigns[0]?.coveragePct).toBe(47.47);

    const catVac = await liveRepo.getSivicVaccinationCatalunya();
    expect(catVac.ok && catVac.data?.campaigns[0]?.coveragePct).toBe(42.35);

    const cachedEpi = await liveRepo.getSivicEpidemiologyByAbs('051', 20_000);
    expect(cachedEpi.ok && cachedEpi.fromCache).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(5);

    const failDir = await makeTempDir();
    const failRepo = new SalutDataRepository({
      config: loadConfig({ OFFLINE_FIXTURES: 'false', CACHE_DIR: failDir, LOG_DIR: failDir }),
      cache: new JsonDiskCache(failDir),
      client: new SocrataClient({
        timeoutMs: 1_000,
        fetchFn: vi.fn<typeof fetch>().mockResolvedValue(new Response('boom', { status: 503 }))
      }),
      logger: new ErrorLogger(failDir)
    });
    expect((await failRepo.getSivicEpidemiologyByAbs('051')).ok).toBe(false);
    expect((await failRepo.getSivicEpidemiologyCatalunya()).ok).toBe(false);
  });
});
