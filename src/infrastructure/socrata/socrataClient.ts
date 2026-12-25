import { SOCRATA_BASE_URL } from './datasets.js';

const DATASET_ID_PATTERN = /^[a-z0-9]{4}-[a-z0-9]{4}$/;

export interface SocrataQueryParams {
  select?: string;
  where?: string;
  group?: string;
  order?: string;
  limit?: number;
  offset?: number;
}

export interface SocrataClientOptions {
  baseUrl?: string;
  timeoutMs: number;
  fetchFn?: typeof fetch;
}

/** Escapes single quotes and strips control chars for safe SoQL string literals. */
export function escapeSoqlLiteral(value: string): string {
  const sanitized = value.replace(/[\u0000-\u001f\u007f]/g, '');
  return sanitized.replace(/'/g, "''");
}

function appendParam(url: URL, key: string, value: string | number | undefined): void {
  if (value === undefined) return;
  url.searchParams.set(key, String(value));
}

/** Minimal resilient client for Socrata SODA JSON APIs with timeouts and validation. */
export class SocrataClient {
  private readonly baseUrl: string;
  private readonly timeoutMs: number;
  private readonly fetchFn: typeof fetch;

  constructor(options: SocrataClientOptions) {
    this.baseUrl = (options.baseUrl ?? SOCRATA_BASE_URL).replace(/\/+$/, '');
    this.timeoutMs = options.timeoutMs;
    this.fetchFn = options.fetchFn ?? fetch;
  }

  /** Executes a SoQL JSON query against a validated Socrata dataset identifier. */
  async query<T extends Record<string, unknown>>(
    datasetId: string,
    params: SocrataQueryParams = {}
  ): Promise<T[]> {
    if (!DATASET_ID_PATTERN.test(datasetId)) {
      throw new Error(`Invalid Socrata dataset ID: ${datasetId}`);
    }

    const url = new URL(`${this.baseUrl}/resource/${datasetId}.json`);
    appendParam(url, '$select', params.select);
    appendParam(url, '$where', params.where);
    appendParam(url, '$group', params.group);
    appendParam(url, '$order', params.order);
    appendParam(url, '$limit', params.limit);
    appendParam(url, '$offset', params.offset);

    const response = await this.fetchFn(url.toString(), {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        'User-Agent': 'radar-salut-cat/0.1'
      },
      signal: AbortSignal.timeout(this.timeoutMs)
    });

    if (!response.ok) {
      throw new Error(`Socrata HTTP ${response.status} on ${datasetId}`);
    }

    const payload: unknown = await response.json();
    if (!Array.isArray(payload)) {
      throw new Error(`Unexpected non-array Socrata payload for ${datasetId}`);
    }
    return payload as T[];
  }
}
