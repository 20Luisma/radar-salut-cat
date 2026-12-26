import { pointInBoundingBox } from '../../domain/geo.js';
import {
  aggregatePrimaryCareIndicators,
  buildAbsPopulationMap,
  normalizeAbsCode,
  parseAbsRow,
  parseDeaRow,
  parseFacilityRow
} from '../../domain/normalizers.js';
import type {
  AbsArea,
  AbsPopulation,
  BoundingBox,
  DatasetAttribution,
  DeaDevice,
  HealthFacility,
  PrimaryCareSummary,
  RepositoryResult,
  SivicCatalunyaEpidemiology,
  SivicEpidemiologySummary,
  SivicVaccinationSummary
} from '../../domain/types.js';
import type { JsonDiskCache } from '../cache/jsonCache.js';
import type { AppConfig } from '../config.js';
import {
  FIXTURE_ABS_AREAS,
  FIXTURE_ABS_DISPLAY_NAMES,
  FIXTURE_ABS_POPULATION,
  FIXTURE_DEA_DEVICES,
  FIXTURE_FACILITIES,
  FIXTURE_PRIMARY_CARE,
  FIXTURE_PRIMARY_CARE_CATALUNYA
} from '../fixtures/offlineFixtures.js';
import type { ErrorLogger } from '../logger.js';
import {
  CACHE_TTL_MS,
  DATASET_IDS,
  PRIMARY_CARE_INDICATOR_CODES,
  buildAttribution
} from './datasets.js';
import { SivicDataLoader } from './sivicRepository.js';
import { escapeSoqlLiteral, type SocrataClient } from './socrataClient.js';

export interface SalutRepository {
  getAbsAreas(): Promise<RepositoryResult<AbsArea[]>>;
  getAbsDisplayNames(): Promise<RepositoryResult<Record<string, string>>>;
  getAbsPopulationMap(): Promise<RepositoryResult<Record<string, AbsPopulation>>>;
  getPrimaryCareByAbs(absCode: string): Promise<RepositoryResult<PrimaryCareSummary | null>>;
  getPrimaryCareCatalunyaBenchmark(): Promise<RepositoryResult<PrimaryCareSummary | null>>;
  getSivicEpidemiologyByAbs(
    absCode: string,
    absPopulation?: number
  ): Promise<RepositoryResult<SivicEpidemiologySummary | null>>;
  getSivicEpidemiologyCatalunya(): Promise<RepositoryResult<SivicCatalunyaEpidemiology | null>>;
  getSivicVaccinationByAbs(
    absCode: string
  ): Promise<RepositoryResult<SivicVaccinationSummary | null>>;
  getSivicVaccinationCatalunya(): Promise<RepositoryResult<SivicVaccinationSummary | null>>;
  getHealthFacilities(): Promise<RepositoryResult<HealthFacility[]>>;
  getDeaInBoundingBox(bbox: BoundingBox): Promise<RepositoryResult<DeaDevice[]>>;
}

export interface SalutRepositoryDeps {
  config: AppConfig;
  cache: JsonDiskCache;
  client: SocrataClient;
  logger: ErrorLogger;
}

const DEA_GRID_STEP = 0.05;
const DEA_PAGE_SIZE = 2000;
const DEA_MAX_PAGES = 10;
const DEA_SELECT_COLUMNS =
  'numero_inscripcio,nom_centre,espai_fisic,tipus_via,nom_via,numero_via,codi_postal,municipi,comarca,provincia,latitud,longitud,georeferencia';
const DEFAULT_POPULATION_YEAR = 2026;
const INDICATOR_IN_CLAUSE = PRIMARY_CARE_INDICATOR_CODES.map((code) => `'${code}'`).join(',');

function quantizeBoundingBox(bbox: BoundingBox): { quantized: BoundingBox; cacheKey: string } {
  const minLat = Number((Math.floor(bbox.minLat / DEA_GRID_STEP) * DEA_GRID_STEP).toFixed(2));
  const maxLat = Number((Math.ceil(bbox.maxLat / DEA_GRID_STEP) * DEA_GRID_STEP).toFixed(2));
  const minLng = Number((Math.floor(bbox.minLng / DEA_GRID_STEP) * DEA_GRID_STEP).toFixed(2));
  const maxLng = Number((Math.ceil(bbox.maxLng / DEA_GRID_STEP) * DEA_GRID_STEP).toFixed(2));
  return {
    quantized: { minLat, maxLat, minLng, maxLng },
    cacheKey: `dea_${minLat.toFixed(2)}_${maxLat.toFixed(2)}_${minLng.toFixed(2)}_${maxLng.toFixed(2)}`
  };
}

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

/** Resilient Socrata repository with disk caching, stale-while-error fallback, and offline fixtures. */
export class SalutDataRepository implements SalutRepository {
  private readonly config: AppConfig;
  private readonly cache: JsonDiskCache;
  private readonly client: SocrataClient;
  private readonly logger: ErrorLogger;
  private readonly sivic: SivicDataLoader;

  constructor(deps: SalutRepositoryDeps) {
    this.config = deps.config;
    this.cache = deps.cache;
    this.client = deps.client;
    this.logger = deps.logger;
    this.sivic = new SivicDataLoader({
      config: deps.config,
      client: deps.client,
      fetchWithCache: (cacheKey, ttlMs, attribution, loader) =>
        this.fetchWithCache(cacheKey, ttlMs, attribution, loader)
    });
  }

  private async fetchWithCache<T>(
    cacheKey: string,
    ttlMs: number,
    attribution: DatasetAttribution,
    loader: () => Promise<T>
  ): Promise<RepositoryResult<T>> {
    const cached = await this.cache.read<T>(cacheKey);
    if (cached && !cached.stale) {
      return { ok: true, data: cached.data, fromCache: true, stale: false, attribution };
    }

    try {
      const fresh = await loader();
      try {
        await this.cache.write(cacheKey, fresh, ttlMs);
      } catch (writeErr) {
        this.logger.warn('cache_write_failed', { cacheKey, error: errorMessage(writeErr) });
      }
      return { ok: true, data: fresh, fromCache: false, stale: false, attribution };
    } catch (err) {
      const message = errorMessage(err);
      this.logger.warn('socrata_fetch_failed', { cacheKey, error: message });
      if (cached) {
        return { ok: true, data: cached.data, fromCache: true, stale: true, attribution };
      }
      return { ok: false, data: null, fromCache: false, stale: false, error: message, attribution };
    }
  }

  async getAbsAreas(): Promise<RepositoryResult<AbsArea[]>> {
    const attribution = buildAttribution(DATASET_IDS.ABS_AREAS, 'Àrees Bàsiques de Salut (ABS)');
    if (this.config.offlineFixtures) {
      return { ok: true, data: [...FIXTURE_ABS_AREAS], fromCache: false, stale: false, attribution };
    }
    return this.fetchWithCache('abs_areas_v1', CACHE_TTL_MS.ABS_AREAS, attribution, async () => {
      const rows = await this.client.query(DATASET_IDS.ABS_AREAS, { limit: 500 });
      const areas = rows.map(parseAbsRow).filter((item): item is AbsArea => item !== null);
      if (rows.length > 0 && areas.length === 0) {
        throw new Error('Failed to parse ABS rows from Socrata');
      }
      return areas;
    });
  }

  async getAbsDisplayNames(): Promise<RepositoryResult<Record<string, string>>> {
    const attribution = buildAttribution(
      DATASET_IDS.PRIMARY_CARE,
      'Central de Resultats — Noms oficials EAP/ABS (AQuAS)'
    );
    if (this.config.offlineFixtures) {
      return {
        ok: true,
        data: { ...FIXTURE_ABS_DISPLAY_NAMES },
        fromCache: false,
        stale: false,
        attribution
      };
    }
    return this.fetchWithCache(
      'abs_display_names_v1',
      CACHE_TTL_MS.ABS_AREAS,
      attribution,
      async () => {
        const rows = await this.client.query(DATASET_IDS.PRIMARY_CARE, {
          select: 'distinct codi_abs_c,up_c,abs_c',
          where: "any='2022' AND codi_indicador='APDG00101'",
          limit: 500
        });
        const map: Record<string, string> = {};
        for (const row of rows) {
          const code = normalizeAbsCode(row['codi_abs_c']);
          const upRaw = typeof row['up_c'] === 'string' ? row['up_c'].trim() : '';
          const absRaw = typeof row['abs_c'] === 'string' ? row['abs_c'].trim() : '';
          const chosen = upRaw || absRaw;
          if (code && chosen) {
            map[code] = chosen;
          }
        }
        return map;
      }
    );
  }

  async getAbsPopulationMap(): Promise<RepositoryResult<Record<string, AbsPopulation>>> {
    const attribution = buildAttribution(
      DATASET_IDS.ABS_POPULATION,
      'Població per Àrea Bàsica de Salut (CatSalut RCA)'
    );
    if (this.config.offlineFixtures) {
      return {
        ok: true,
        data: { ...FIXTURE_ABS_POPULATION },
        fromCache: false,
        stale: false,
        attribution
      };
    }
    return this.fetchWithCache(
      'abs_population_v1',
      CACHE_TTL_MS.ABS_POPULATION,
      attribution,
      async () => {
        const maxRows = await this.client.query(DATASET_IDS.ABS_POPULATION, {
          select: 'max(any) as max_any',
          limit: 1
        });
        const rawYear = Number(maxRows[0]?.['max_any']);
        const year = Number.isInteger(rawYear) && rawYear > 2000 ? rawYear : DEFAULT_POPULATION_YEAR;
        const [totalRows, seniorRows] = await Promise.all([
          this.client.query(DATASET_IDS.ABS_POPULATION, {
            select: 'abs_codi,abs_nom,rs_nom,sum(poblacio_oficial) as poblacio_total',
            where: `any='${year}'`,
            group: 'abs_codi,abs_nom,rs_nom',
            limit: 500
          }),
          this.client.query(DATASET_IDS.ABS_POPULATION, {
            select: 'abs_codi,sum(poblacio_oficial) as poblacio_65_mes',
            where: `any='${year}' AND edat >= 65`,
            group: 'abs_codi',
            limit: 500
          })
        ]);
        return buildAbsPopulationMap(totalRows, seniorRows, year);
      }
    );
  }

  async getPrimaryCareByAbs(absCode: string): Promise<RepositoryResult<PrimaryCareSummary | null>> {
    const attribution = buildAttribution(
      DATASET_IDS.PRIMARY_CARE,
      'Central de Resultats — Atenció Primària (AQuAS)'
    );
    const normalized = normalizeAbsCode(absCode);
    if (!normalized) {
      return { ok: true, data: null, fromCache: false, stale: false, attribution };
    }
    if (this.config.offlineFixtures) {
      const data = Object.hasOwn(FIXTURE_PRIMARY_CARE, normalized)
        ? (FIXTURE_PRIMARY_CARE[normalized] ?? null)
        : null;
      return {
        ok: true,
        data,
        fromCache: false,
        stale: false,
        attribution
      };
    }
    const cacheKey = `primary_care_abs_${normalized}_v2`;
    return this.fetchWithCache(cacheKey, CACHE_TTL_MS.PRIMARY_CARE, attribution, async () => {
      const safeCode = escapeSoqlLiteral(normalized);
      const rows = await this.client.query(DATASET_IDS.PRIMARY_CARE, {
        select: 'any,codi_indicador,indicador,nom_variable,unitats,sum(valor) as sum_valor',
        where: `codi_abs_c='${safeCode}' AND nom_variable in('n','d','d2','ind_0') AND codi_indicador in(${INDICATOR_IN_CLAUSE})`,
        group: 'any,codi_indicador,indicador,nom_variable,unitats',
        order: 'any DESC',
        limit: 200
      });
      return aggregatePrimaryCareIndicators(normalized, rows);
    });
  }

  async getPrimaryCareCatalunyaBenchmark(): Promise<RepositoryResult<PrimaryCareSummary | null>> {
    const attribution = buildAttribution(
      DATASET_IDS.PRIMARY_CARE,
      'Central de Resultats — Mitjana Catalunya (AQuAS)'
    );
    if (this.config.offlineFixtures) {
      return {
        ok: true,
        data: FIXTURE_PRIMARY_CARE_CATALUNYA,
        fromCache: false,
        stale: false,
        attribution
      };
    }
    return this.fetchWithCache(
      'primary_care_catalunya_benchmark_v2',
      CACHE_TTL_MS.ABS_AREAS,
      attribution,
      async () => {
        const rows = await this.client.query(DATASET_IDS.PRIMARY_CARE, {
          select: 'any,codi_indicador,nom_variable,sum(valor) as sum_valor',
          where: `any='2022' AND nom_variable in('n','d','d2','ind_0') AND codi_indicador in(${INDICATOR_IN_CLAUSE})`,
          group: 'any,codi_indicador,nom_variable',
          limit: 100
        });
        return aggregatePrimaryCareIndicators('CAT', rows);
      }
    );
  }

  async getSivicEpidemiologyByAbs(
    absCode: string,
    absPopulation?: number
  ): Promise<RepositoryResult<SivicEpidemiologySummary | null>> {
    return this.sivic.getEpidemiologyByAbs(absCode, absPopulation);
  }

  async getSivicEpidemiologyCatalunya(): Promise<RepositoryResult<SivicCatalunyaEpidemiology | null>> {
    return this.sivic.getEpidemiologyCatalunya();
  }

  async getSivicVaccinationByAbs(
    absCode: string
  ): Promise<RepositoryResult<SivicVaccinationSummary | null>> {
    return this.sivic.getVaccinationByAbs(absCode);
  }

  async getSivicVaccinationCatalunya(): Promise<RepositoryResult<SivicVaccinationSummary | null>> {
    return this.sivic.getVaccinationCatalunya();
  }

  async getHealthFacilities(): Promise<RepositoryResult<HealthFacility[]>> {
    const attribution = buildAttribution(
      DATASET_IDS.HEALTH_FACILITIES,
      'Equipaments sanitaris de Catalunya'
    );
    if (this.config.offlineFixtures) {
      return { ok: true, data: [...FIXTURE_FACILITIES], fromCache: false, stale: false, attribution };
    }
    return this.fetchWithCache(
      'health_facilities_v1',
      CACHE_TTL_MS.HEALTH_FACILITIES,
      attribution,
      async () => {
        const rows = await this.client.query(DATASET_IDS.HEALTH_FACILITIES, {
          where: "starts_with(categoria,'Salut')",
          limit: 2500
        });
        return rows.map(parseFacilityRow).filter((item): item is HealthFacility => item !== null);
      }
    );
  }

  async getDeaInBoundingBox(bbox: BoundingBox): Promise<RepositoryResult<DeaDevice[]>> {
    const attribution = buildAttribution(
      DATASET_IDS.DEA_DEVICES,
      'Registre de desfibril·ladors (DEA) de Catalunya'
    );
    if (this.config.offlineFixtures) {
      const devices = FIXTURE_DEA_DEVICES.filter((device) =>
        pointInBoundingBox(device.location, bbox)
      );
      return { ok: true, data: devices, fromCache: false, stale: false, attribution };
    }
    const { quantized, cacheKey } = quantizeBoundingBox(bbox);
    const result = await this.fetchWithCache(
      cacheKey,
      CACHE_TTL_MS.DEA_DEVICES,
      attribution,
      async () => {
        const where = [
          `latitud >= ${quantized.minLat}`,
          `latitud <= ${quantized.maxLat}`,
          `longitud >= ${quantized.minLng}`,
          `longitud <= ${quantized.maxLng}`
        ].join(' AND ');
        const allRows: Record<string, unknown>[] = [];
        for (let pageIndex = 0; pageIndex < DEA_MAX_PAGES; pageIndex++) {
          const page = await this.client.query(DATASET_IDS.DEA_DEVICES, {
            select: DEA_SELECT_COLUMNS,
            where,
            order: 'numero_inscripcio ASC',
            limit: DEA_PAGE_SIZE,
            offset: pageIndex * DEA_PAGE_SIZE
          });
          allRows.push(...page);
          if (page.length < DEA_PAGE_SIZE) {
            break;
          }
        }
        return allRows.map(parseDeaRow).filter((item): item is DeaDevice => item !== null);
      }
    );
    if (!result.ok) {
      return result;
    }
    return {
      ...result,
      data: result.data.filter((device) => pointInBoundingBox(device.location, bbox))
    };
  }
}
