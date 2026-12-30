import type { AddressInfo } from 'node:net';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { loadConfig } from '../../src/infrastructure/config.js';
import { ErrorLogger } from '../../src/infrastructure/logger.js';
import { IpRateLimiter } from '../../src/interfaces/http/rateLimiter.js';
import { createHttpServer } from '../../src/interfaces/http/server.js';

const servers: Array<{ close: (cb: () => void) => void }> = [];

async function startServer(overrides: { rateLimitMax?: number; mcpMax?: number } = {}) {
  const config = loadConfig({ OFFLINE_FIXTURES: 'true', SENTRY_DSN: '' });
  const logger = new ErrorLogger('/tmp/radar-salut-cat-api-tests', config.sentryDsn);
  const server = createHttpServer({
    config,
    logger,
    publicDir: path.resolve(process.cwd(), 'public'),
    rateLimiter: new IpRateLimiter({ windowMs: 60_000, maxRequests: overrides.rateLimitMax ?? 60 }),
    mcpRateLimiter: new IpRateLimiter({ windowMs: 60_000, maxRequests: overrides.mcpMax ?? 30 })
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  servers.push(server);
  const addr = server.address() as AddressInfo;
  return `http://127.0.0.1:${addr.port}`;
}

async function postMcp(baseUrl: string, body: unknown, contentType = 'application/json') {
  return fetch(`${baseUrl}/mcp`, {
    method: 'POST',
    headers: { 'Content-Type': contentType },
    body: typeof body === 'string' ? body : JSON.stringify(body)
  });
}

afterEach(async () => {
  while (servers.length > 0) {
    const server = servers.pop();
    if (server) {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  }
});

describe('REST API endpoints', () => {
  it('serves /api/abs, /api/search, and /api/radiografia with strict validation', async () => {
    const baseUrl = await startServer();

    const absRes = await fetch(`${baseUrl}/api/abs`);
    expect(absRes.status).toBe(200);
    const absData = (await absRes.json()) as { count: number; items: Array<{ code: string }> };
    expect(absData.count).toBe(3);

    const locRes = await fetch(`${baseUrl}/api/locations`);
    expect(locRes.status).toBe(200);
    const locData = (await locRes.json()) as {
      count: number;
      regions: string[];
      items: Array<{ id: string; label: string; region: string }>;
    };
    expect(locData.count).toBeGreaterThanOrEqual(3);
    expect(locData.regions.length).toBeGreaterThanOrEqual(3);
    expect(locData.items.some((item) => item.id === 'abs:121')).toBe(true);

    const absGirona = await fetch(`${baseUrl}/api/abs?region=girona`);
    expect(((await absGirona.json()) as { count: number }).count).toBe(1);

    const searchOk = await fetch(`${baseUrl}/api/search?q=eixample`);
    expect(searchOk.status).toBe(200);
    expect(((await searchOk.json()) as { count: number }).count).toBeGreaterThanOrEqual(1);
    expect((await fetch(`${baseUrl}/api/search?q=a`)).status).toBe(400);
    expect((await fetch(`${baseUrl}/api/search?q=barcelona&limit=99`)).status).toBe(400);

    const radioOk = await fetch(`${baseUrl}/api/radiografia?lat=41.3888&lng=2.1618&radius=2500`);
    expect(radioOk.status).toBe(200);
    const report = (await radioOk.json()) as {
      abs: { code: string; geometry?: { type: string } } | null;
      population: { year: number } | null;
      epidemiology: { latestWeek: { year: number; epidemiologicalWeek: number } } | null;
      vaccination: { campaigns: Array<{ campaign: string }> } | null;
      nearestResources: { hospital: { id: string } | null };
      benchmarks: {
        population: { absCount: number } | null;
        epidemiology: { catalunyaTotalRatePer100k: number | null } | null;
        vaccination: { byCampaign: Record<string, { catalunyaCoveragePct: number }> } | null;
      };
      waitingLists: { url: string };
    };
    expect(report.abs?.code).toBe('054');
    expect(report.abs?.geometry?.type).toBe('MultiPolygon');
    expect(report.population?.year).toBe(2026);
    expect(report.epidemiology?.latestWeek.year).toBe(2026);
    expect(report.vaccination?.campaigns[0]?.campaign).toBe('Grip: Campanya 2026');
    expect(report.nearestResources.hospital?.id).toBe('fx-hosp-bcn-1');
    expect(report.benchmarks.population?.absCount).toBe(3);
    expect(report.benchmarks.epidemiology?.catalunyaTotalRatePer100k).not.toBeNull();
    expect(report.benchmarks.vaccination?.byCampaign['Grip: Campanya 2026']?.catalunyaCoveragePct).toBe(42.35);
    expect(report.waitingLists.url).toContain('llistes-espera');
    expect(JSON.stringify(report)).not.toContain('titular');

    expect((await fetch(`${baseUrl}/api/radiografia?lat=40.4168&lng=-3.7038`)).status).toBe(400);
    expect((await fetch(`${baseUrl}/api/radiografia?lat=abc&lng=2`)).status).toBe(400);
    expect((await fetch(`${baseUrl}/api/radiografia?lat=41.39&lng=2.16&radius=99999`)).status).toBe(400);
    expect((await fetch(`${baseUrl}/api/unknown`)).status).toBe(404);
  });

  it('enforces per-IP rate limiting with 429 and Retry-After', async () => {
    const baseUrl = await startServer({ rateLimitMax: 2 });
    expect((await fetch(`${baseUrl}/api/search?q=girona`)).status).toBe(200);
    expect((await fetch(`${baseUrl}/api/search?q=girona`)).status).toBe(200);
    const limited = await fetch(`${baseUrl}/api/search?q=girona`);
    expect(limited.status).toBe(429);
    expect(Number(limited.headers.get('retry-after'))).toBeGreaterThanOrEqual(1);
  });
});

describe('MCP endpoint (/mcp)', () => {
  it('supports initialize, notifications/initialized, ping, tools/list and tools/call', async () => {
    const baseUrl = await startServer();

    const init = await postMcp(baseUrl, { jsonrpc: '2.0', id: 1, method: 'initialize' });
    expect(init.status).toBe(200);
    const initJson = (await init.json()) as { result: { serverInfo: { name: string } } };
    expect(initJson.result.serverInfo.name).toBe('radar-salut-cat');

    const notif = await postMcp(baseUrl, { jsonrpc: '2.0', method: 'notifications/initialized' });
    expect(notif.status).toBe(202);

    const ping = await postMcp(baseUrl, { jsonrpc: '2.0', id: 2, method: 'ping' });
    expect(((await ping.json()) as { result: Record<string, unknown> }).result).toEqual({});

    const toolsRes = await postMcp(baseUrl, { jsonrpc: '2.0', id: 3, method: 'tools/list' });
    const toolsJson = (await toolsRes.json()) as {
      result: {
        tools: Array<{
          name: string;
          title?: string;
          annotations?: { readOnlyHint?: boolean; destructiveHint?: boolean };
        }>;
      };
    };
    expect(toolsJson.result.tools.map((t) => t.name)).toEqual([
      'search_catalunya_health_location',
      'get_health_radiografia',
      'list_catalunya_abs'
    ]);
    for (const tool of toolsJson.result.tools) {
      expect(tool.title).toBeTruthy();
      expect(tool.annotations?.readOnlyHint).toBe(true);
      expect(tool.annotations?.destructiveHint).toBe(false);
    }

    const callSearch = await postMcp(baseUrl, {
      jsonrpc: '2.0',
      id: 4,
      method: 'tools/call',
      params: { name: 'search_catalunya_health_location', arguments: { query: 'agramunt', limit: 3 } }
    });
    expect(((await callSearch.json()) as { result: { structuredContent: { count: number } } }).result.structuredContent.count).toBeGreaterThanOrEqual(1);

    const callRadio = await postMcp(baseUrl, {
      jsonrpc: '2.0',
      id: 5,
      method: 'tools/call',
      params: { name: 'get_health_radiografia', arguments: { lat: 41.3888, lng: 2.1618, radiusMeters: 2500 } }
    });
    const callRadioJson = (await callRadio.json()) as {
      result: {
        content: Array<{ type: string; text: string }>;
        structuredContent: {
          abs: {
            code: string;
            name: string;
            bbox: unknown;
            centroid: unknown;
            geometry?: unknown;
          };
        };
      };
    };
    const mcpAbs = callRadioJson.result.structuredContent.abs;
    expect(mcpAbs.code).toBe('054');
    expect(mcpAbs.name).toBeTruthy();
    expect(mcpAbs.bbox).toBeTruthy();
    expect(mcpAbs.centroid).toBeTruthy();
    expect(mcpAbs.geometry).toBeUndefined();
    const parsedContent = JSON.parse(callRadioJson.result.content[0]?.text ?? '{}') as {
      abs?: { code?: string; geometry?: unknown };
    };
    expect(parsedContent.abs?.code).toBe('054');
    expect(parsedContent.abs?.geometry).toBeUndefined();

    const callList = await postMcp(baseUrl, {
      jsonrpc: '2.0',
      id: 6,
      method: 'tools/call',
      params: { name: 'list_catalunya_abs', arguments: { region: 'lleida' } }
    });
    expect(((await callList.json()) as { result: { structuredContent: { count: number } } }).result.structuredContent.count).toBe(1);
  });

  it('supports CORS preflight OPTIONS and rejects invalid methods, media types and JSON-RPC errors', async () => {
    const baseUrl = await startServer({ mcpMax: 10 });

    const preflight = await fetch(`${baseUrl}/mcp`, { method: 'OPTIONS' });
    expect(preflight.status).toBe(204);
    expect(preflight.headers.get('access-control-allow-origin')).toBe('*');
    expect(preflight.headers.get('access-control-allow-methods')).toContain('POST, OPTIONS');

    expect((await fetch(`${baseUrl}/mcp`, { method: 'GET' })).status).toBe(405);
    expect((await postMcp(baseUrl, '{}', 'text/plain')).status).toBe(415);
    expect((await postMcp(baseUrl, 'x'.repeat(70 * 1024))).status).toBe(413);

    const badJson = await postMcp(baseUrl, '{broken');
    expect(((await badJson.json()) as { error: { code: number } }).error.code).toBe(-32700);

    const badReq = await postMcp(baseUrl, { jsonrpc: '1.0', id: 1, method: 'ping' });
    expect(((await badReq.json()) as { error: { code: number } }).error.code).toBe(-32600);

    const unknownMethod = await postMcp(baseUrl, { jsonrpc: '2.0', id: 2, method: 'nope' });
    expect(((await unknownMethod.json()) as { error: { code: number } }).error.code).toBe(-32601);

    const badArgs = await postMcp(baseUrl, {
      jsonrpc: '2.0',
      id: 3,
      method: 'tools/call',
      params: { name: 'get_health_radiografia', arguments: { lat: 40.4, lng: -3.7 } }
    });
    expect(((await badArgs.json()) as { error: { code: number } }).error.code).toBe(-32602);
  });

  it('enforces MCP rate limiting', async () => {
    const baseUrl = await startServer({ mcpMax: 1 });
    expect((await postMcp(baseUrl, { jsonrpc: '2.0', id: 1, method: 'ping' })).status).toBe(200);
    expect((await postMcp(baseUrl, { jsonrpc: '2.0', id: 2, method: 'ping' })).status).toBe(429);
  });
});
