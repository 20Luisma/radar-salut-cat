import type { IncomingMessage, ServerResponse } from 'node:http';
import type { LocationSearchService } from '../../application/locationSearch.js';
import {
  DEFAULT_RADIUS_METERS,
  MAX_RADIUS_METERS,
  MIN_RADIUS_METERS,
  type RadiografiaService
} from '../../application/radiografiaService.js';
import { isValidGeoPoint, isWithinCatalunya } from '../../domain/geo.js';
import type { AppConfig } from '../../infrastructure/config.js';
import { extractClientIp, type IpRateLimiter } from './rateLimiter.js';

export interface ApiRouterDeps {
  config: AppConfig;
  radiografiaService: RadiografiaService;
  searchService: LocationSearchService;
  rateLimiter: IpRateLimiter;
}

/** Sends a non-cacheable JSON HTTP response with optional extra headers. */
export function sendJson(
  res: ServerResponse,
  statusCode: number,
  payload: unknown,
  extraHeaders?: Record<string, string>
): void {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  if (extraHeaders) {
    for (const [name, value] of Object.entries(extraHeaders)) {
      res.setHeader(name, value);
    }
  }
  res.end(JSON.stringify(payload));
}

function enforceRateLimit(
  req: IncomingMessage,
  res: ServerResponse,
  deps: ApiRouterDeps,
  bucketPrefix: string,
  maxOverride?: number
): boolean {
  const ip = extractClientIp(req, deps.config.trustProxy);
  const decision = deps.rateLimiter.check(`${bucketPrefix}:${ip}`, Date.now(), maxOverride);
  if (decision.allowed) {
    res.setHeader('X-RateLimit-Remaining', String(decision.remaining));
    return true;
  }
  sendJson(
    res,
    429,
    { error: 'rate_limit_exceeded', retryAfterSeconds: decision.retryAfterSeconds },
    {
      'Retry-After': String(decision.retryAfterSeconds),
      'X-RateLimit-Remaining': '0'
    }
  );
  return false;
}

function parseStrictNumber(raw: string | null): number | null {
  if (raw === null || raw.trim().length === 0) return null;
  const num = Number(raw);
  return Number.isFinite(num) ? num : null;
}

async function handleLocationsRoute(
  req: IncomingMessage,
  res: ServerResponse,
  deps: ApiRouterDeps
): Promise<void> {
  if (!enforceRateLimit(req, res, deps, 'abs', deps.config.rateLimitMaxPerMinute * 2)) return;
  const result = await deps.radiografiaService.listSelectableLocations();
  sendJson(res, 200, { count: result.items.length, regions: result.regions, items: result.items });
}

async function handleAbsRoute(
  req: IncomingMessage,
  res: ServerResponse,
  parsedUrl: URL,
  deps: ApiRouterDeps
): Promise<void> {
  if (!enforceRateLimit(req, res, deps, 'abs', deps.config.rateLimitMaxPerMinute * 2)) return;
  const region = parsedUrl.searchParams.get('region')?.trim() || undefined;
  const result = await deps.radiografiaService.listAbsSummaries(region);
  sendJson(res, 200, { count: result.items.length, items: result.items, sources: result.sources });
}

async function handleSearchRoute(
  req: IncomingMessage,
  res: ServerResponse,
  parsedUrl: URL,
  deps: ApiRouterDeps
): Promise<void> {
  if (!enforceRateLimit(req, res, deps, 'search')) return;
  const query = parsedUrl.searchParams.get('q')?.trim() ?? '';
  if (query.length < 2 || query.length > 120) {
    sendJson(res, 400, {
      error: 'invalid_query',
      message: 'El parámetro q debe tener entre 2 y 120 caracteres.'
    });
    return;
  }
  const rawLimit = parsedUrl.searchParams.get('limit');
  const limit = rawLimit === null ? 8 : parseStrictNumber(rawLimit);
  if (limit === null || !Number.isInteger(limit) || limit < 1 || limit > 15) {
    sendJson(res, 400, {
      error: 'invalid_query',
      message: 'El parámetro limit debe ser un entero entre 1 y 15.'
    });
    return;
  }
  const results = await deps.searchService.search(query, limit);
  sendJson(res, 200, { query, count: results.length, results });
}

async function handleRadiografiaRoute(
  req: IncomingMessage,
  res: ServerResponse,
  parsedUrl: URL,
  deps: ApiRouterDeps
): Promise<void> {
  if (!enforceRateLimit(req, res, deps, 'radiografia')) return;
  const lat = parseStrictNumber(parsedUrl.searchParams.get('lat'));
  const lng = parseStrictNumber(parsedUrl.searchParams.get('lng'));
  if (lat === null || lng === null || !isValidGeoPoint({ lat, lng })) {
    sendJson(res, 400, {
      error: 'invalid_coordinates',
      message: 'Los parámetros lat y lng deben ser coordenadas WGS84 válidas.'
    });
    return;
  }
  if (!isWithinCatalunya({ lat, lng })) {
    sendJson(res, 400, {
      error: 'out_of_catalunya',
      message: 'Las coordenadas indicadas están fuera de los límites de Catalunya.'
    });
    return;
  }
  const rawRadius = parsedUrl.searchParams.get('radius');
  const radius = rawRadius === null ? DEFAULT_RADIUS_METERS : parseStrictNumber(rawRadius);
  if (
    radius === null ||
    !Number.isInteger(radius) ||
    radius < MIN_RADIUS_METERS ||
    radius > MAX_RADIUS_METERS
  ) {
    sendJson(res, 400, {
      error: 'invalid_radius',
      message: `El parámetro radius debe ser un entero entre ${MIN_RADIUS_METERS} y ${MAX_RADIUS_METERS} metros.`
    });
    return;
  }
  const report = await deps.radiografiaService.getRadiografia(lat, lng, radius);
  sendJson(res, 200, report);
}

/** Handles all `/api/*` routes; returns `false` for non-API paths. */
export async function handleApiRequest(
  req: IncomingMessage,
  res: ServerResponse,
  parsedUrl: URL,
  deps: ApiRouterDeps
): Promise<boolean> {
  if (!parsedUrl.pathname.startsWith('/api/')) {
    return false;
  }
  switch (parsedUrl.pathname) {
    case '/api/health': {
      const uptimeSeconds = Math.round(process.uptime());
      const ready = Boolean(deps.radiografiaService);
      if (!ready) {
        sendJson(res, 503, {
          status: 'degraded',
          service: 'radar-salut-cat',
          uptimeSeconds,
          timestamp: new Date().toISOString()
        });
        return true;
      }
      sendJson(res, 200, {
        status: 'ok',
        service: 'radar-salut-cat',
        mode: deps.config.offlineFixtures ? 'fixtures' : 'live',
        uptimeSeconds,
        timestamp: new Date().toISOString()
      });
      return true;
    }
    case '/api/locations':
      await handleLocationsRoute(req, res, deps);
      return true;
    case '/api/abs':
      await handleAbsRoute(req, res, parsedUrl, deps);
      return true;
    case '/api/search':
      await handleSearchRoute(req, res, parsedUrl, deps);
      return true;
    case '/api/radiografia':
      await handleRadiografiaRoute(req, res, parsedUrl, deps);
      return true;
    default:
      sendJson(res, 404, { error: 'not_found' });
      return true;
  }
}
