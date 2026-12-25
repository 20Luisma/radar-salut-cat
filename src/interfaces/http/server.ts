import http, { type IncomingMessage, type ServerResponse } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import type { AppConfig } from '../../infrastructure/config.js';
import type { ErrorLogger } from '../../infrastructure/logger.js';

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8'
};

const CSP_HEADER =
  "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: https://*.tile.openstreetmap.org; connect-src 'self'; object-src 'none'; frame-ancestors 'self'; base-uri 'self'";

export interface HttpServerDeps {
  config: AppConfig;
  logger: ErrorLogger;
  publicDir: string;
}

function applySecurityHeaders(res: ServerResponse): void {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Content-Security-Policy', CSP_HEADER);
}

function resolvePublicFile(publicDir: string, pathname: string): string | null {
  if (pathname.includes('\0')) {
    return null;
  }
  const rel = pathname === '/' ? 'index.html' : pathname;
  const normalized = path.posix.normalize(rel).replace(/^\/+/, '');
  const segments = normalized.split('/').filter(Boolean);
  if (segments.some((seg) => seg === '..' || seg.startsWith('.'))) {
    return null;
  }
  const resolvedRoot = path.resolve(publicDir);
  const target = path.resolve(resolvedRoot, ...segments);
  if (target !== resolvedRoot && !target.startsWith(`${resolvedRoot}${path.sep}`)) {
    return null;
  }
  return target;
}

function sendJson(res: ServerResponse, statusCode: number, payload: Record<string, unknown>): void {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(payload));
}

async function handleRequest(
  req: IncomingMessage,
  res: ServerResponse,
  deps: HttpServerDeps
): Promise<void> {
  applySecurityHeaders(res);
  const method = req.method ?? 'GET';
  if (method !== 'GET' && method !== 'HEAD') {
    sendJson(res, 405, { error: 'method_not_allowed' });
    return;
  }

  const parsed = new URL(req.url ?? '/', 'http://127.0.0.1');
  if (parsed.pathname === '/api/health') {
    sendJson(res, 200, {
      status: 'ok',
      service: 'radar-salut-cat',
      mode: deps.config.offlineFixtures ? 'fixtures' : 'live',
      timestamp: new Date().toISOString()
    });
    return;
  }

  const filePath = resolvePublicFile(deps.publicDir, parsed.pathname);
  if (filePath) {
    try {
      const info = await stat(filePath);
      if (info.isFile()) {
        const ext = path.extname(filePath).toLowerCase();
        res.statusCode = 200;
        res.setHeader('Content-Type', MIME_TYPES[ext] ?? 'application/octet-stream');
        res.setHeader('Cache-Control', 'no-cache');
        if (method === 'HEAD') {
          res.end();
          return;
        }
        const content = await readFile(filePath);
        res.end(content);
        return;
      }
    } catch {
      // Fall through to 404 below.
    }
  }

  res.statusCode = 404;
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.end('404 — Recurso no encontrado');
}

/** Creates the native Node HTTP server with strict security headers and safe static serving. */
export function createHttpServer(deps: HttpServerDeps): http.Server {
  return http.createServer((req, res) => {
    void handleRequest(req, res, deps).catch((err) => {
      deps.logger.error('http_request_error', err);
      if (!res.headersSent) {
        sendJson(res, 500, { error: 'internal_error' });
      }
    });
  });
}
