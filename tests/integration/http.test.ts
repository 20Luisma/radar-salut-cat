import http from 'node:http';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { loadConfig } from '../../src/infrastructure/config.js';
import { ErrorLogger } from '../../src/infrastructure/logger.js';
import { createHttpServer } from '../../src/interfaces/http/server.js';

const servers: Array<{ close: (cb: () => void) => void }> = [];

async function startTestServer() {
  const config = loadConfig({ OFFLINE_FIXTURES: 'true', SENTRY_DSN: '' });
  const logger = new ErrorLogger('/tmp/radar-salut-cat-logs', config.sentryDsn);
  expect(logger.hasRemoteSink()).toBe(false);
  logger.info('test_boot');
  logger.warn('test_warn');
  logger.error('test_err', new Error('sample'));

  const server = createHttpServer({
    config,
    logger,
    publicDir: path.resolve(process.cwd(), 'public')
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  servers.push(server);
  const addr = server.address() as AddressInfo;
  return `http://127.0.0.1:${addr.port}`;
}

afterEach(async () => {
  while (servers.length > 0) {
    const s = servers.pop();
    if (s) {
      await new Promise<void>((resolve) => s.close(() => resolve()));
    }
  }
});

describe('HTTP server bootstrap & security', () => {
  it('serves /api/health, /, /llms.txt and security headers', async () => {
    const baseUrl = await startTestServer();

    const health = await fetch(`${baseUrl}/api/health`);
    expect(health.status).toBe(200);
    expect(health.headers.get('x-content-type-options')).toBe('nosniff');
    expect(health.headers.get('x-frame-options')).toBe('SAMEORIGIN');
    expect(health.headers.get('referrer-policy')).toBe('strict-origin-when-cross-origin');
    expect(health.headers.get('content-security-policy')).toContain("default-src 'self'");
    const body = (await health.json()) as { status: string; service: string; mode: string };
    expect(body).toMatchObject({ status: 'ok', service: 'radar-salut-cat', mode: 'fixtures' });

    const home = await fetch(`${baseUrl}/`);
    expect(home.status).toBe(200);
    expect(home.headers.get('content-type')).toBe('text/html; charset=utf-8');

    const headHome = await fetch(`${baseUrl}/`, { method: 'HEAD' });
    expect(headHome.status).toBe(200);

    const llms = await fetch(`${baseUrl}/llms.txt`);
    expect(llms.status).toBe(200);
    expect(llms.headers.get('content-type')).toBe('text/plain; charset=utf-8');
    expect(await llms.text()).toContain('Radar Salut CAT');
  });

  it('serves vendored Leaflet assets and blocks traversal attempts', async () => {
    const baseUrl = await startTestServer();

    const js = await fetch(`${baseUrl}/vendor/leaflet/leaflet.js`);
    expect(js.status).toBe(200);
    expect(js.headers.get('content-type')).toBe('application/javascript; charset=utf-8');

    const css = await fetch(`${baseUrl}/vendor/leaflet/leaflet.css`);
    expect(css.status).toBe(200);
    expect(css.headers.get('content-type')).toBe('text/css; charset=utf-8');

    expect((await fetch(`${baseUrl}/vendor/leaflet/../package.json`)).status).toBe(404);
  });

  it('rejects non-GET methods, blocks path traversal/dotfiles, and returns 404', async () => {
    const baseUrl = await startTestServer();

    expect((await fetch(`${baseUrl}/api/health`, { method: 'POST' })).status).toBe(405);
    expect((await fetch(`${baseUrl}/../.env`)).status).toBe(404);
    expect((await fetch(`${baseUrl}/.env`)).status).toBe(404);
    expect((await fetch(`${baseUrl}/no-existe`)).status).toBe(404);
  });

  it('returns 400 on malformed raw URLs like //[', async () => {
    const baseUrl = await startTestServer();
    const port = Number(new URL(baseUrl).port);

    const badUrlStatus = await new Promise<number>((resolveStatus, reject) => {
      const req = http.request({ host: '127.0.0.1', port, method: 'GET', path: '//[' }, (res) => {
        res.resume();
        res.on('end', () => resolveStatus(res.statusCode ?? 0));
      });
      req.on('error', reject);
      req.end();
    });
    expect(badUrlStatus).toBe(400);
  });
});
