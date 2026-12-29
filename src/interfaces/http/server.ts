import http, { type IncomingMessage, type ServerResponse } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { LocationSearchService } from '../../application/locationSearch.js';
import { RadiografiaService } from '../../application/radiografiaService.js';
import { JsonDiskCache } from '../../infrastructure/cache/jsonCache.js';
import type { AppConfig } from '../../infrastructure/config.js';
import type { ErrorLogger } from '../../infrastructure/logger.js';
import { SalutDataRepository } from '../../infrastructure/socrata/salutRepository.js';
import { SocrataClient } from '../../infrastructure/socrata/socrataClient.js';
import { handleMcpRequest } from '../mcp/mcpHandler.js';
import { handleApiRequest, sendJson } from './apiRouter.js';
import { IpRateLimiter } from './rateLimiter.js';

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.txt': 'text/plain; charset=utf-8'
};

const LEAFLET_ASSETS: Readonly<Record<string, string>> = {
  '/vendor/leaflet/leaflet.js': 'leaflet.js',
  '/vendor/leaflet/leaflet.css': 'leaflet.css',
  '/vendor/leaflet/images/marker-icon.png': 'images/marker-icon.png',
  '/vendor/leaflet/images/marker-icon-2x.png': 'images/marker-icon-2x.png',
  '/vendor/leaflet/images/marker-shadow.png': 'images/marker-shadow.png',
  '/vendor/leaflet/images/layers.png': 'images/layers.png',
  '/vendor/leaflet/images/layers-2x.png': 'images/layers-2x.png'
};

const CSP_HEADER =
  "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: https://*.tile.openstreetmap.org; connect-src 'self'; object-src 'none'; frame-ancestors 'self'; base-uri 'self'";

export interface HttpServerDeps {
  config: AppConfig;
  logger: ErrorLogger;
  publicDir: string;
  leafletDir?: string;
  radiografiaService?: RadiografiaService;
  searchService?: LocationSearchService;
  rateLimiter?: IpRateLimiter;
  mcpRateLimiter?: IpRateLimiter;
}

interface ResolvedServerDeps {
  config: AppConfig;
  logger: ErrorLogger;
  publicDir: string;
  leafletDir: string;
  radiografiaService: RadiografiaService;
  searchService: LocationSearchService;
  rateLimiter: IpRateLimiter;
  mcpRateLimiter: IpRateLimiter;
}

function applySecurityHeaders(res: ServerResponse): void {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Content-Security-Policy', CSP_HEADER);
}

function resolvePublicFile(publicDir: string, pathname: string): string | null {
  if (pathname.includes('\0')) return null;
  const rel = pathname === '/' ? 'index.html' : pathname;
  const normalized = path.posix.normalize(rel).replace(/^\/+/, '');
  const segments = normalized.split('/').filter(Boolean);
  if (segments.some((seg) => seg === '..' || seg.startsWith('.'))) return null;
  const resolvedRoot = path.resolve(publicDir);
  const target = path.resolve(resolvedRoot, ...segments);
  if (target !== resolvedRoot && !target.startsWith(`${resolvedRoot}${path.sep}`)) return null;
  return target;
}

async function tryServeStaticFile(
  res: ServerResponse,
  method: string,
  filePath: string,
  cacheControl: string
): Promise<boolean> {
  try {
    const info = await stat(filePath);
    if (!info.isFile()) return false;
    const ext = path.extname(filePath).toLowerCase();
    res.statusCode = 200;
    res.setHeader('Content-Type', MIME_TYPES[ext] ?? 'application/octet-stream');
    res.setHeader('Cache-Control', cacheControl);
    res.end(method === 'HEAD' ? undefined : await readFile(filePath));
    return true;
  } catch {
    return false;
  }
}

function buildResolvedDeps(deps: HttpServerDeps): ResolvedServerDeps {
  const needsDefaultRepo = !deps.radiografiaService || !deps.searchService;
  let radiografiaService = deps.radiografiaService;
  let searchService = deps.searchService;

  if (needsDefaultRepo) {
    const cache = new JsonDiskCache(deps.config.cacheDir);
    const client = new SocrataClient({ timeoutMs: deps.config.fetchTimeoutMs });
    const repo = new SalutDataRepository({ config: deps.config, cache, client, logger: deps.logger });
    radiografiaService ??= new RadiografiaService(repo);
    searchService ??= new LocationSearchService({
      repo,
      cache,
      config: deps.config,
      logger: deps.logger
    });
  }

  return {
    config: deps.config,
    logger: deps.logger,
    publicDir: deps.publicDir,
    leafletDir: deps.leafletDir ?? path.resolve(process.cwd(), 'node_modules/leaflet/dist'),
    radiografiaService: radiografiaService as RadiografiaService,
    searchService: searchService as LocationSearchService,
    rateLimiter:
      deps.rateLimiter ??
      new IpRateLimiter({
        windowMs: 60_000,
        maxRequests: deps.config.rateLimitMaxPerMinute
      }),
    mcpRateLimiter:
      deps.mcpRateLimiter ??
      new IpRateLimiter({
        windowMs: 60_000,
        maxRequests: Math.max(10, Math.floor(deps.config.rateLimitMaxPerMinute / 2))
      })
  };
}

async function handleRequest(
  req: IncomingMessage,
  res: ServerResponse,
  deps: ResolvedServerDeps
): Promise<void> {
  applySecurityHeaders(res);
  let parsed: URL;
  try {
    parsed = new URL(req.url ?? '/', 'http://127.0.0.1');
  } catch {
    sendJson(res, 400, { error: 'invalid_url' });
    return;
  }

  if (parsed.pathname === '/mcp') {
    await handleMcpRequest(req, res, deps);
    return;
  }

  const method = req.method ?? 'GET';
  if (method !== 'GET' && method !== 'HEAD') {
    sendJson(res, 405, { error: 'method_not_allowed' });
    return;
  }

  if (await handleApiRequest(req, res, parsed, deps)) {
    return;
  }

  const leafletRel = Object.hasOwn(LEAFLET_ASSETS, parsed.pathname)
    ? LEAFLET_ASSETS[parsed.pathname]
    : undefined;
  if (leafletRel) {
    const assetPath = path.resolve(deps.leafletDir, leafletRel);
    if (await tryServeStaticFile(res, method, assetPath, 'public, max-age=86400')) {
      return;
    }
  }

  const filePath = resolvePublicFile(deps.publicDir, parsed.pathname);
  if (filePath && (await tryServeStaticFile(res, method, filePath, 'no-cache'))) {
    return;
  }

  res.statusCode = 404;
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.end('404 — Recurso no encontrado');
}

/** Creates the native Node HTTP server with strict security headers, REST API, MCP and static serving. */
export function createHttpServer(deps: HttpServerDeps): http.Server {
  const resolved = buildResolvedDeps(deps);
  return http.createServer((req, res) => {
    void handleRequest(req, res, resolved).catch((err) => {
      resolved.logger.error('http_request_error', err);
      if (!res.headersSent) {
        sendJson(res, 500, { error: 'internal_error' });
      }
    });
  });
}
