import type { IncomingMessage } from 'node:http';

export interface RateLimitOptions {
  windowMs: number;
  maxRequests: number;
}

export interface RateLimitDecision {
  allowed: boolean;
  remaining: number;
  resetAtMs: number;
  retryAfterSeconds: number;
}

interface BucketEntry {
  count: number;
  resetAtMs: number;
}

const PRUNE_THRESHOLD = 1_000;

function readHeaderValue(req: IncomingMessage, name: string): string {
  const raw = req.headers[name];
  const value = Array.isArray(raw) ? raw[0] : raw;
  return typeof value === 'string' ? value.trim() : '';
}

/**
 * Extracts client IP safely, trusting proxy headers only when `trustProxy` is enabled.
 * Prefers `X-Real-IP` and falls back to the last entry of `X-Forwarded-For`.
 */
export function extractClientIp(req: IncomingMessage, trustProxy: boolean): string {
  if (trustProxy) {
    const realIp = readHeaderValue(req, 'x-real-ip');
    if (realIp.length > 0) {
      return realIp;
    }
    const header = req.headers['x-forwarded-for'];
    const rawList = Array.isArray(header) ? header.join(',') : header;
    if (typeof rawList === 'string' && rawList.length > 0) {
      const hops = rawList
        .split(',')
        .map((part) => part.trim())
        .filter((part) => part.length > 0);
      const lastHop = hops[hops.length - 1];
      if (lastHop) {
        return lastHop;
      }
    }
  }
  return req.socket.remoteAddress || 'unknown';
}

/** In-memory fixed-window per-IP rate limiter with automatic stale bucket pruning. */
export class IpRateLimiter {
  private readonly buckets = new Map<string, BucketEntry>();
  private readonly windowMs: number;
  private readonly maxRequests: number;

  constructor(options: RateLimitOptions) {
    this.windowMs = options.windowMs;
    this.maxRequests = options.maxRequests;
  }

  private prune(now: number): void {
    if (this.buckets.size <= PRUNE_THRESHOLD) return;
    for (const [key, entry] of this.buckets.entries()) {
      if (entry.resetAtMs <= now) {
        this.buckets.delete(key);
      }
    }
    if (this.buckets.size > PRUNE_THRESHOLD) {
      const overflow = this.buckets.size - PRUNE_THRESHOLD;
      let removed = 0;
      for (const key of this.buckets.keys()) {
        this.buckets.delete(key);
        removed += 1;
        if (removed >= overflow) break;
      }
    }
  }

  check(key: string, now = Date.now(), maxOverride?: number): RateLimitDecision {
    const limit = maxOverride ?? this.maxRequests;
    const existing = this.buckets.get(key);
    if (!existing || existing.resetAtMs <= now) {
      this.prune(now);
      const resetAtMs = now + this.windowMs;
      this.buckets.set(key, { count: 1, resetAtMs });
      return {
        allowed: true,
        remaining: Math.max(0, limit - 1),
        resetAtMs,
        retryAfterSeconds: 0
      };
    }

    if (existing.count >= limit) {
      const retryAfterSeconds = Math.max(1, Math.ceil((existing.resetAtMs - now) / 1_000));
      return {
        allowed: false,
        remaining: 0,
        resetAtMs: existing.resetAtMs,
        retryAfterSeconds
      };
    }

    existing.count += 1;
    return {
      allowed: true,
      remaining: Math.max(0, limit - existing.count),
      resetAtMs: existing.resetAtMs,
      retryAfterSeconds: 0
    };
  }
}
