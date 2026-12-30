import type { IncomingMessage, ServerResponse } from 'node:http';
import type { LocationSearchService } from '../../application/locationSearch.js';
import {
  DEFAULT_RADIUS_METERS,
  MAX_RADIUS_METERS,
  MIN_RADIUS_METERS,
  type RadiografiaReport,
  type RadiografiaService
} from '../../application/radiografiaService.js';
import { isValidGeoPoint, isWithinCatalunya } from '../../domain/geo.js';
import type { AppConfig } from '../../infrastructure/config.js';
import { sendJson } from '../http/apiRouter.js';
import { extractClientIp, type IpRateLimiter } from '../http/rateLimiter.js';

const MAX_MCP_BODY_BYTES = 64 * 1024;
const MCP_PROTOCOL_VERSION = '2025-03-26';

export interface McpHandlerDeps {
  config: AppConfig;
  radiografiaService: RadiografiaService;
  searchService: LocationSearchService;
  mcpRateLimiter: IpRateLimiter;
}

interface JsonRpcRequest {
  jsonrpc: '2.0';
  id?: string | number | null;
  method: string;
  params?: Record<string, unknown>;
}

const READ_ONLY_ANNOTATIONS = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: true
} as const;

const MCP_TOOLS = [
  {
    name: 'search_catalunya_health_location',
    title: 'Search Catalonia Health Locations',
    description:
      'Search Basic Health Areas (ABS), municipalities, health facilities or addresses in Catalonia.',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', minLength: 2, maxLength: 120 },
        limit: { type: 'integer', minimum: 1, maximum: 15 }
      },
      required: ['query']
    },
    annotations: READ_ONLY_ANNOTATIONS
  },
  {
    name: 'get_health_radiografia',
    title: 'Get Territorial Health Overview',
    description:
      'Get a live 2026 territorial health overview (ABS metadata, bbox & centroid, RCA population 65+, SIVIC weekly respiratory infections, SIVIC 60+ flu/COVID-19 vaccination coverage, nearby CAP/CUAP/hospitals and DEA defibrillators) for WGS84 coordinates inside Catalonia.',
    inputSchema: {
      type: 'object',
      properties: {
        lat: { type: 'number' },
        lng: { type: 'number' },
        radiusMeters: {
          type: 'integer',
          minimum: MIN_RADIUS_METERS,
          maximum: MAX_RADIUS_METERS
        }
      },
      required: ['lat', 'lng']
    },
    annotations: READ_ONLY_ANNOTATIONS
  },
  {
    name: 'list_catalunya_abs',
    title: 'List Catalonia Basic Health Areas (ABS)',
    description: 'List Basic Health Areas (ABS) in Catalonia with registered population summaries.',
    inputSchema: {
      type: 'object',
      properties: {
        region: { type: 'string' }
      }
    },
    annotations: READ_ONLY_ANNOTATIONS
  }
] as const;

function applyMcpCorsHeaders(res: ServerResponse): void {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader(
    'Access-Control-Allow-Headers',
    'Content-Type, Accept, Mcp-Session-Id, MCP-Protocol-Version'
  );
  res.setHeader('Access-Control-Max-Age', '86400');
}

function sendRpcError(
  res: ServerResponse,
  id: string | number | null,
  code: number,
  message: string
): void {
  sendJson(res, 200, { jsonrpc: '2.0', id, error: { code, message } });
}

function readJsonBody(req: IncomingMessage): Promise<{ ok: true; text: string } | { ok: false }> {
  return new Promise((resolve) => {
    const chunks: Buffer[] = [];
    let totalBytes = 0;
    let settled = false;

    req.on('data', (chunk: Buffer) => {
      if (settled) return;
      totalBytes += chunk.length;
      if (totalBytes > MAX_MCP_BODY_BYTES) {
        settled = true;
        resolve({ ok: false });
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (!settled) {
        settled = true;
        resolve({ ok: true, text: Buffer.concat(chunks).toString('utf8') });
      }
    });
    req.on('error', () => {
      if (!settled) {
        settled = true;
        resolve({ ok: true, text: '' });
      }
    });
  });
}

function asRecord(raw: unknown): Record<string, unknown> {
  return typeof raw === 'object' && raw !== null && !Array.isArray(raw)
    ? (raw as Record<string, unknown>)
    : {};
}

function toMcpRadiografia(report: RadiografiaReport) {
  if (!report.abs) {
    return report;
  }
  const { geometry: _omittedGeometry, ...absWithoutGeometry } = report.abs;
  return { ...report, abs: absWithoutGeometry };
}

async function executeToolCall(
  name: string,
  args: Record<string, unknown>,
  deps: McpHandlerDeps
): Promise<{ ok: true; result: unknown } | { ok: false; message: string }> {
  if (name === 'search_catalunya_health_location') {
    const query = typeof args['query'] === 'string' ? args['query'].trim() : '';
    if (query.length < 2 || query.length > 120) {
      return { ok: false, message: 'Parameter query must be a string (2..120 chars).' };
    }
    const rawLimit = args['limit'];
    const limit = rawLimit === undefined ? 8 : Number(rawLimit);
    if (!Number.isInteger(limit) || limit < 1 || limit > 15) {
      return { ok: false, message: 'Parameter limit must be an integer (1..15).' };
    }
    const results = await deps.searchService.search(query, limit);
    return { ok: true, result: { query, count: results.length, results } };
  }

  if (name === 'get_health_radiografia') {
    const lat = typeof args['lat'] === 'number' ? args['lat'] : Number.NaN;
    const lng = typeof args['lng'] === 'number' ? args['lng'] : Number.NaN;
    if (!isValidGeoPoint({ lat, lng }) || !isWithinCatalunya({ lat, lng })) {
      return { ok: false, message: 'Parameters lat and lng must be valid coordinates in Catalonia.' };
    }
    const rawRadius = args['radiusMeters'];
    const radius = rawRadius === undefined ? DEFAULT_RADIUS_METERS : Number(rawRadius);
    if (!Number.isInteger(radius) || radius < MIN_RADIUS_METERS || radius > MAX_RADIUS_METERS) {
      return {
        ok: false,
        message: `Parameter radiusMeters must be an integer (${MIN_RADIUS_METERS}..${MAX_RADIUS_METERS}).`
      };
    }
    const report = await deps.radiografiaService.getRadiografia(lat, lng, radius);
    return { ok: true, result: toMcpRadiografia(report) };
  }

  if (name === 'list_catalunya_abs') {
    const region = typeof args['region'] === 'string' ? args['region'].trim() : undefined;
    const summary = await deps.radiografiaService.listAbsSummaries(region || undefined);
    return { ok: true, result: { count: summary.items.length, items: summary.items } };
  }

  return { ok: false, message: `Unknown MCP tool: ${name}` };
}

/** Handles stateless read-only JSON-RPC 2.0 requests on `POST /mcp`. */
export async function handleMcpRequest(
  req: IncomingMessage,
  res: ServerResponse,
  deps: McpHandlerDeps
): Promise<void> {
  applyMcpCorsHeaders(res);
  const method = req.method ?? 'GET';
  if (method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }
  if (method !== 'POST') {
    sendJson(res, 405, { error: 'method_not_allowed' });
    return;
  }

  const ip = extractClientIp(req, deps.config.trustProxy);
  const decision = deps.mcpRateLimiter.check(`mcp:${ip}`);
  if (!decision.allowed) {
    sendJson(
      res,
      429,
      { error: 'rate_limit_exceeded', retryAfterSeconds: decision.retryAfterSeconds },
      { 'Retry-After': String(decision.retryAfterSeconds), 'X-RateLimit-Remaining': '0' }
    );
    return;
  }

  const contentType = req.headers['content-type'] ?? '';
  if (!contentType.toLowerCase().includes('application/json')) {
    sendJson(res, 415, { error: 'unsupported_media_type' });
    return;
  }

  const bodyResult = await readJsonBody(req);
  if (!bodyResult.ok) {
    sendJson(res, 413, { error: 'payload_too_large' });
    return;
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(bodyResult.text);
  } catch {
    sendRpcError(res, null, -32700, 'Parse error');
    return;
  }

  const candidate = asRecord(parsed);
  const id =
    typeof candidate['id'] === 'string' || typeof candidate['id'] === 'number'
      ? candidate['id']
      : null;
  if (candidate['jsonrpc'] !== '2.0' || typeof candidate['method'] !== 'string') {
    sendRpcError(res, id, -32600, 'Invalid Request');
    return;
  }
  const rpc = candidate as unknown as JsonRpcRequest;

  if (rpc.method === 'notifications/initialized') {
    res.statusCode = 202;
    res.end();
    return;
  }
  if (rpc.method === 'initialize') {
    sendJson(res, 200, {
      jsonrpc: '2.0',
      id,
      result: {
        protocolVersion: MCP_PROTOCOL_VERSION,
        capabilities: { tools: {} },
        serverInfo: { name: 'radar-salut-cat', version: '0.2.0' }
      }
    });
    return;
  }
  if (rpc.method === 'ping') {
    sendJson(res, 200, { jsonrpc: '2.0', id, result: {} });
    return;
  }
  if (rpc.method === 'tools/list') {
    sendJson(res, 200, { jsonrpc: '2.0', id, result: { tools: MCP_TOOLS } });
    return;
  }
  if (rpc.method === 'tools/call') {
    const params = asRecord(rpc.params);
    const toolName = typeof params['name'] === 'string' ? params['name'] : '';
    const outcome = await executeToolCall(toolName, asRecord(params['arguments']), deps);
    if (!outcome.ok) {
      sendRpcError(res, id, -32602, outcome.message);
      return;
    }
    sendJson(res, 200, {
      jsonrpc: '2.0',
      id,
      result: {
        content: [{ type: 'text', text: JSON.stringify(outcome.result) }],
        structuredContent: outcome.result
      }
    });
    return;
  }

  sendRpcError(res, id, -32601, `Method not found: ${rpc.method}`);
}
