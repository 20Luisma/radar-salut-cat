import { normalizeAbsCode } from '../../domain/normalizers.js';
import {
  aggregateSivicCatalunyaEpidemiology,
  aggregateSivicEpidemiology,
  aggregateSivicVaccination,
  parseSivicWeekWindows
} from '../../domain/sivicNormalizers.js';
import type {
  SivicCatalunyaEpidemiology,
  SivicEpidemiologySummary,
  SivicVaccinationSummary,
  SivicWeekWindow
} from '../../domain/sivicTypes.js';
import type { DatasetAttribution, RepositoryResult } from '../../domain/types.js';
import type { AppConfig } from '../config.js';
import {
  FIXTURE_SIVIC_EPIDEMIOLOGY,
  FIXTURE_SIVIC_EPIDEMIOLOGY_CATALUNYA,
  FIXTURE_SIVIC_LATEST_WEEK,
  FIXTURE_SIVIC_PREVIOUS_WEEK,
  FIXTURE_SIVIC_VACCINATION,
  FIXTURE_SIVIC_VACCINATION_CATALUNYA
} from '../fixtures/sivicFixtures.js';
import { CACHE_TTL_MS, DATASET_IDS, buildAttribution } from './datasets.js';
import { escapeSoqlLiteral, type SocrataClient } from './socrataClient.js';

export type CachedFetcher = <T>(
  cacheKey: string,
  ttlMs: number,
  attribution: DatasetAttribution,
  loader: () => Promise<T>
) => Promise<RepositoryResult<T>>;

export interface SivicLoaderDeps {
  config: AppConfig;
  client: SocrataClient;
  fetchWithCache: CachedFetcher;
}

const AGE_GROUPS_60_PLUS_CLAUSE =
  "grup_edat in('60 a 64','65 a 69','70 a 74','75 a 79','80 o més')";
const CAMPAIGN_FILTER_CLAUSE =
  "(campanya like 'Grip: Campanya 202%' OR campanya like 'COVID-19: Campanya 202%')";

/** Loads live 2026 SIVIC epidemiology (`44sy-txnv`) and vaccination (`hxw8-ertk`) datasets. */
export class SivicDataLoader {
  private readonly config: AppConfig;
  private readonly client: SocrataClient;
  private readonly fetchWithCache: CachedFetcher;

  constructor(deps: SivicLoaderDeps) {
    this.config = deps.config;
    this.client = deps.client;
    this.fetchWithCache = deps.fetchWithCache;
  }

  private async getLatestWeekWindows(): Promise<
    RepositoryResult<[SivicWeekWindow | null, SivicWeekWindow | null]>
  > {
    const attribution = buildAttribution(
      DATASET_IDS.SIVIC_INFECTIONS,
      'SIVIC — Vigilància setmanal d’infeccions a Atenció Primària'
    );
    if (this.config.offlineFixtures) {
      return {
        ok: true,
        data: [FIXTURE_SIVIC_LATEST_WEEK, FIXTURE_SIVIC_PREVIOUS_WEEK],
        fromCache: false,
        stale: false,
        attribution
      };
    }
    return this.fetchWithCache(
      'sivic_weeks_v1',
      CACHE_TTL_MS.SIVIC_INFECTIONS,
      attribution,
      async () => {
        const rows = await this.client.query(DATASET_IDS.SIVIC_INFECTIONS, {
          select: 'data_inici,data_final,setmana_epidemiologica,any',
          group: 'data_inici,data_final,setmana_epidemiologica,any',
          order: 'data_final DESC',
          limit: 2
        });
        return parseSivicWeekWindows(rows);
      }
    );
  }

  async getEpidemiologyByAbs(
    absCode: string,
    absPopulation?: number
  ): Promise<RepositoryResult<SivicEpidemiologySummary | null>> {
    const attribution = buildAttribution(
      DATASET_IDS.SIVIC_INFECTIONS,
      'SIVIC — Vigilància setmanal d’infeccions a Atenció Primària'
    );
    const normalized = normalizeAbsCode(absCode);
    if (!normalized) {
      return { ok: true, data: null, fromCache: false, stale: false, attribution };
    }
    if (this.config.offlineFixtures) {
      const data = Object.hasOwn(FIXTURE_SIVIC_EPIDEMIOLOGY, normalized)
        ? (FIXTURE_SIVIC_EPIDEMIOLOGY[normalized] ?? null)
        : null;
      return { ok: true, data, fromCache: false, stale: false, attribution };
    }

    const weeksRes = await this.getLatestWeekWindows();
    if (!weeksRes.ok) {
      return {
        ok: false,
        data: null,
        fromCache: false,
        stale: false,
        error: weeksRes.error,
        attribution
      };
    }
    const [latestWeek, previousWeek] = weeksRes.data;
    if (!latestWeek) {
      return { ok: true, data: null, fromCache: weeksRes.fromCache, stale: weeksRes.stale, attribution };
    }

    const cacheKey = `sivic_epi_abs_${normalized}_${latestWeek.weekEnd}_v1`;
    return this.fetchWithCache(cacheKey, CACHE_TTL_MS.SIVIC_INFECTIONS, attribution, async () => {
      const safeCode = escapeSoqlLiteral(normalized);
      const latestIso = `${latestWeek.weekEnd}T00:00:00.000`;
      const dateFilter = previousWeek
        ? `data_final in('${latestIso}','${previousWeek.weekEnd}T00:00:00.000')`
        : `data_final='${latestIso}'`;
      const rows = await this.client.query(DATASET_IDS.SIVIC_INFECTIONS, {
        select: 'data_final,diagnostic,sum(casos) as casos,max(index_socioeconomic) as ise',
        where: `codi_abs='${safeCode}' AND ${dateFilter}`,
        group: 'data_final,diagnostic',
        limit: 100
      });
      return aggregateSivicEpidemiology(normalized, rows, latestWeek, previousWeek, absPopulation);
    });
  }

  async getEpidemiologyCatalunya(): Promise<RepositoryResult<SivicCatalunyaEpidemiology | null>> {
    const attribution = buildAttribution(
      DATASET_IDS.SIVIC_INFECTIONS,
      'SIVIC — Mitjana Catalunya d’infeccions a Atenció Primària'
    );
    if (this.config.offlineFixtures) {
      return {
        ok: true,
        data: FIXTURE_SIVIC_EPIDEMIOLOGY_CATALUNYA,
        fromCache: false,
        stale: false,
        attribution
      };
    }

    const weeksRes = await this.getLatestWeekWindows();
    if (!weeksRes.ok) {
      return {
        ok: false,
        data: null,
        fromCache: false,
        stale: false,
        error: weeksRes.error,
        attribution
      };
    }
    const [latestWeek] = weeksRes.data;
    if (!latestWeek) {
      return { ok: true, data: null, fromCache: weeksRes.fromCache, stale: weeksRes.stale, attribution };
    }

    const cacheKey = `sivic_epi_cat_${latestWeek.weekEnd}_v1`;
    return this.fetchWithCache(cacheKey, CACHE_TTL_MS.SIVIC_INFECTIONS, attribution, async () => {
      const rows = await this.client.query(DATASET_IDS.SIVIC_INFECTIONS, {
        select: 'diagnostic,sum(casos) as casos',
        where: `data_final='${latestWeek.weekEnd}T00:00:00.000'`,
        group: 'diagnostic',
        limit: 50
      });
      return aggregateSivicCatalunyaEpidemiology(rows, latestWeek);
    });
  }

  async getVaccinationByAbs(
    absCode: string
  ): Promise<RepositoryResult<SivicVaccinationSummary | null>> {
    const attribution = buildAttribution(
      DATASET_IDS.SIVIC_VACCINATION,
      'SIVIC — Vacunació Grip i COVID-19 (60+)'
    );
    const normalized = normalizeAbsCode(absCode);
    if (!normalized) {
      return { ok: true, data: null, fromCache: false, stale: false, attribution };
    }
    if (this.config.offlineFixtures) {
      const data = Object.hasOwn(FIXTURE_SIVIC_VACCINATION, normalized)
        ? (FIXTURE_SIVIC_VACCINATION[normalized] ?? null)
        : null;
      return { ok: true, data, fromCache: false, stale: false, attribution };
    }

    const cacheKey = `sivic_vac_abs_${normalized}_v1`;
    return this.fetchWithCache(cacheKey, CACHE_TTL_MS.SIVIC_VACCINATION, attribution, async () => {
      const safeCode = escapeSoqlLiteral(normalized);
      const rows = await this.client.query(DATASET_IDS.SIVIC_VACCINATION, {
        select: 'campanya,sum(recompte) as vacunats,sum(poblacio) as poblacio',
        where: `codi_abs='${safeCode}' AND ${AGE_GROUPS_60_PLUS_CLAUSE} AND ${CAMPAIGN_FILTER_CLAUSE}`,
        group: 'campanya',
        order: 'campanya DESC',
        limit: 30
      });
      return aggregateSivicVaccination(normalized, rows);
    });
  }

  async getVaccinationCatalunya(): Promise<RepositoryResult<SivicVaccinationSummary | null>> {
    const attribution = buildAttribution(
      DATASET_IDS.SIVIC_VACCINATION,
      'SIVIC — Mitjana Catalunya de vacunació Grip i COVID-19 (60+)'
    );
    if (this.config.offlineFixtures) {
      return {
        ok: true,
        data: FIXTURE_SIVIC_VACCINATION_CATALUNYA,
        fromCache: false,
        stale: false,
        attribution
      };
    }

    return this.fetchWithCache(
      'sivic_vac_cat_v1',
      CACHE_TTL_MS.SIVIC_VACCINATION,
      attribution,
      async () => {
        const rows = await this.client.query(DATASET_IDS.SIVIC_VACCINATION, {
          select: 'campanya,sum(recompte) as vacunats,sum(poblacio) as poblacio',
          where: `${AGE_GROUPS_60_PLUS_CLAUSE} AND ${CAMPAIGN_FILTER_CLAUSE}`,
          group: 'campanya',
          order: 'campanya DESC',
          limit: 30
        });
        return aggregateSivicVaccination('CAT', rows);
      }
    );
  }
}
