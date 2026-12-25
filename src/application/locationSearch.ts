import { isWithinCatalunya } from '../domain/geo.js';
import type { AbsArea, GeoPoint, HealthFacility } from '../domain/types.js';
import type { JsonDiskCache } from '../infrastructure/cache/jsonCache.js';
import type { AppConfig } from '../infrastructure/config.js';
import type { ErrorLogger } from '../infrastructure/logger.js';
import type { SalutRepository } from '../infrastructure/socrata/salutRepository.js';

export type LocationResultType = 'abs' | 'municipality' | 'facility' | 'address';

export interface LocationSearchResult {
  id: string;
  label: string;
  type: LocationResultType;
  subtitle: string;
  absCode?: string;
  location: GeoPoint;
}

export interface LocationSearchDeps {
  repo: SalutRepository;
  cache: JsonDiskCache;
  config: AppConfig;
  logger: ErrorLogger;
  fetchFn?: typeof fetch;
}

interface ScoredResult {
  rank: number;
  result: LocationSearchResult;
}

const NOMINATIM_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const NOMINATIM_MIN_INTERVAL_MS = 1_100;
const NOMINATIM_USER_AGENT = 'radar-salut-cat/0.2 (+https://github.com/20Luisma/radar-salut-cat)';
const NOMINATIM_URL = 'https://nominatim.openstreetmap.org/search';

const TYPE_PRIORITY: Record<LocationResultType, number> = {
  abs: 0,
  municipality: 1,
  facility: 2,
  address: 3
};

/** Normalizes user input for accent- and case-insensitive substring matching. */
export function normalizeSearchText(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function matchScore(haystack: string, query: string): number | null {
  if (haystack.startsWith(query)) return 0;
  if (haystack.includes(query)) return 1;
  return null;
}

function collectAbsMatches(areas: readonly AbsArea[], query: string): ScoredResult[] {
  const scored: ScoredResult[] = [];
  for (const area of areas) {
    const labelNorm = normalizeSearchText(area.name);
    const score =
      matchScore(labelNorm, query) ??
      matchScore(normalizeSearchText(area.code), query) ??
      matchScore(normalizeSearchText(area.healthRegionName), query) ??
      matchScore(normalizeSearchText(area.healthSectorName), query);
    if (score === null) continue;
    scored.push({
      rank: score * 10 + TYPE_PRIORITY.abs,
      result: {
        id: `abs:${area.code}`,
        label: area.name,
        type: 'abs',
        subtitle: `ABS ${area.code} · ${area.healthRegionName}`,
        absCode: area.code,
        location: area.centroid
      }
    });
  }
  return scored;
}

function collectFacilityAndMunicipalityMatches(
  facilities: readonly HealthFacility[],
  query: string
): ScoredResult[] {
  const scored: ScoredResult[] = [];
  const seenMunicipalities = new Set<string>();

  for (const facility of facilities) {
    const muniNorm = normalizeSearchText(facility.municipality);
    if (muniNorm.length > 0 && !seenMunicipalities.has(muniNorm)) {
      const muniScore = matchScore(muniNorm, query);
      if (muniScore !== null) {
        seenMunicipalities.add(muniNorm);
        scored.push({
          rank: muniScore * 10 + TYPE_PRIORITY.municipality,
          result: {
            id: `muni:${muniNorm}`,
            label: facility.municipality,
            type: 'municipality',
            subtitle: facility.comarca || 'Catalunya',
            location: facility.location
          }
        });
      }
    }

    const facScore =
      matchScore(normalizeSearchText(facility.name), query) ??
      matchScore(muniNorm, query) ??
      matchScore(normalizeSearchText(facility.postalCode), query);
    if (facScore === null) continue;
    scored.push({
      rank: facScore * 10 + TYPE_PRIORITY.facility,
      result: {
        id: `fac:${facility.id}`,
        label: facility.name,
        type: 'facility',
        subtitle: `${facility.municipality} · ${facility.category.toUpperCase()}`,
        location: facility.location
      }
    });
  }
  return scored;
}

/** Searches local ABS/municipalities/facilities with optional throttled Nominatim fallback. */
export class LocationSearchService {
  private readonly repo: SalutRepository;
  private readonly cache: JsonDiskCache;
  private readonly config: AppConfig;
  private readonly logger: ErrorLogger;
  private readonly fetchFn: typeof fetch;
  private lastNominatimAt = 0;

  constructor(deps: LocationSearchDeps) {
    this.repo = deps.repo;
    this.cache = deps.cache;
    this.config = deps.config;
    this.logger = deps.logger;
    this.fetchFn = deps.fetchFn ?? fetch;
  }

  async search(rawQuery: string, limit = 8): Promise<LocationSearchResult[]> {
    const normalized = normalizeSearchText(rawQuery);
    if (normalized.length < 2) {
      return [];
    }
    const safeLimit = Math.max(1, Math.min(15, Math.floor(limit)));
    const [absSettled, facSettled] = await Promise.allSettled([
      this.repo.getAbsAreas(),
      this.repo.getHealthFacilities()
    ]);

    const areas =
      absSettled.status === 'fulfilled' && absSettled.value.ok ? absSettled.value.data : [];
    const facilities =
      facSettled.status === 'fulfilled' && facSettled.value.ok ? facSettled.value.data : [];

    const scored = [
      ...collectAbsMatches(areas, normalized),
      ...collectFacilityAndMunicipalityMatches(facilities, normalized)
    ];
    scored.sort((a, b) => a.rank - b.rank || a.result.label.localeCompare(b.result.label));

    const results: LocationSearchResult[] = [];
    const seenIds = new Set<string>();
    for (const entry of scored) {
      if (seenIds.has(entry.result.id)) continue;
      seenIds.add(entry.result.id);
      results.push(entry.result);
      if (results.length >= safeLimit) return results;
    }

    if (!this.config.offlineFixtures && results.length < Math.min(safeLimit, 5)) {
      const remote = await this.searchNominatim(rawQuery.trim(), normalized);
      for (const item of remote) {
        if (seenIds.has(item.id)) continue;
        seenIds.add(item.id);
        results.push(item);
        if (results.length >= safeLimit) break;
      }
    }
    return results;
  }

  private async searchNominatim(
    query: string,
    normalizedKey: string
  ): Promise<LocationSearchResult[]> {
    const cacheKey = `nominatim_${normalizedKey}`;
    const cached = await this.cache.read<LocationSearchResult[]>(cacheKey);
    if (cached && !cached.stale) {
      return cached.data;
    }

    const waitMs = this.lastNominatimAt + NOMINATIM_MIN_INTERVAL_MS - Date.now();
    if (waitMs > 0) {
      await new Promise<void>((resolve) => setTimeout(resolve, waitMs));
    }
    this.lastNominatimAt = Date.now();

    const url = new URL(NOMINATIM_URL);
    url.searchParams.set('format', 'jsonv2');
    url.searchParams.set('countrycodes', 'es');
    url.searchParams.set('viewbox', '0.10,42.95,3.40,40.45');
    url.searchParams.set('bounded', '1');
    url.searchParams.set('limit', '5');
    url.searchParams.set('q', query);

    try {
      const response = await this.fetchFn(url.toString(), {
        method: 'GET',
        headers: {
          Accept: 'application/json',
          'User-Agent': NOMINATIM_USER_AGENT
        },
        signal: AbortSignal.timeout(Math.min(this.config.fetchTimeoutMs, 5_000))
      });
      if (!response.ok) {
        throw new Error(`Nominatim HTTP ${response.status}`);
      }
      const payload: unknown = await response.json();
      if (!Array.isArray(payload)) {
        return [];
      }
      const parsed: LocationSearchResult[] = [];
      for (const entry of payload) {
        if (typeof entry !== 'object' || entry === null) continue;
        const row = entry as Record<string, unknown>;
        const lat = Number(row['lat']);
        const lng = Number(row['lon']);
        const label = typeof row['display_name'] === 'string' ? row['display_name'] : '';
        if (!label || !isWithinCatalunya({ lat, lng })) continue;
        parsed.push({
          id: `addr:${lat.toFixed(5)},${lng.toFixed(5)}`,
          label: label.split(',')[0]?.trim() || label,
          type: 'address',
          subtitle: label,
          location: { lat, lng }
        });
      }
      await this.cache.write(cacheKey, parsed, NOMINATIM_TTL_MS).catch(() => {});
      return parsed;
    } catch (err) {
      this.logger.warn('nominatim_search_failed', {
        query: normalizedKey,
        error: err instanceof Error ? err.message : String(err)
      });
      return cached ? cached.data : [];
    }
  }
}
