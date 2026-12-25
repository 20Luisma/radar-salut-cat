export interface AppConfig {
  port: number;
  host: string;
  offlineFixtures: boolean;
  cacheDir: string;
  logDir: string;
  fetchTimeoutMs: number;
  sentryDsn: string | null;
  trustProxy: boolean;
  rateLimitMaxPerMinute: number;
}

function readInt(raw: string | undefined, fallback: number): number {
  const num = Number(raw);
  return Number.isInteger(num) && num > 0 ? num : fallback;
}

/** Loads runtime configuration from environment variables with safe local defaults. */
export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const sentry = env['SENTRY_DSN']?.trim() || '';
  return {
    port: readInt(env['PORT'], 4190),
    host: env['HOST']?.trim() || '127.0.0.1',
    offlineFixtures: env['OFFLINE_FIXTURES'] === 'true',
    cacheDir: env['CACHE_DIR']?.trim() || './storage/.cache',
    logDir: env['LOG_DIR']?.trim() || './storage/logs',
    fetchTimeoutMs: readInt(env['FETCH_TIMEOUT_MS'], 10_000),
    sentryDsn: sentry.length > 0 ? sentry : null,
    trustProxy: env['TRUST_PROXY'] === 'true',
    rateLimitMaxPerMinute: readInt(env['RATE_LIMIT_MAX_PER_MINUTE'], 60)
  };
}
