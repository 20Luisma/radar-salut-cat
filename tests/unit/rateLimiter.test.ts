import type { IncomingMessage } from 'node:http';
import { describe, expect, it } from 'vitest';
import { IpRateLimiter, extractClientIp } from '../../src/interfaces/http/rateLimiter.js';

function fakeReq(headers: Record<string, string | string[] | undefined>, remoteAddress = '127.0.0.1'): IncomingMessage {
  return { headers, socket: { remoteAddress } } as unknown as IncomingMessage;
}

describe('rateLimiter', () => {
  it('prefers X-Real-IP and last X-Forwarded-For hop respecting trustProxy flag', () => {
    const req = fakeReq({ 'x-forwarded-for': '192.0.2.1, 203.0.113.10' }, '127.0.0.1');
    expect(extractClientIp(req, false)).toBe('127.0.0.1');
    expect(extractClientIp(req, true)).toBe('203.0.113.10');

    const realIpReq = fakeReq(
      { 'x-real-ip': '198.51.100.9', 'x-forwarded-for': '192.0.2.2, 203.0.113.10' },
      '127.0.0.1'
    );
    expect(extractClientIp(realIpReq, true)).toBe('198.51.100.9');

    const arrReq = fakeReq({ 'x-forwarded-for': ['192.0.2.3', '198.51.100.7'] }, '127.0.0.1');
    expect(extractClientIp(arrReq, true)).toBe('198.51.100.7');
    expect(extractClientIp(fakeReq({}, ''), false)).toBe('unknown');
  });

  it('counts requests, blocks overflow, supports maxOverride, and resets after window', () => {
    const limiter = new IpRateLimiter({ windowMs: 10_000, maxRequests: 2 });

    expect(limiter.check('ip:1', 1_000)).toMatchObject({ allowed: true, remaining: 1 });
    expect(limiter.check('ip:1', 2_000)).toMatchObject({ allowed: true, remaining: 0 });
    const blocked = limiter.check('ip:1', 3_000);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSeconds).toBeGreaterThanOrEqual(1);

    expect(limiter.check('ip:1', 3_000, 4)).toMatchObject({ allowed: true, remaining: 1 });
    expect(limiter.check('ip:1', 12_000)).toMatchObject({ allowed: true, remaining: 1 });
  });

  it('prunes stale and overflowing buckets safely', () => {
    const limiter = new IpRateLimiter({ windowMs: 1_000, maxRequests: 2 });
    for (let i = 0; i < 1_010; i++) {
      limiter.check(`client-${i}`, 1_000);
    }
    expect(limiter.check('fresh-after-overflow', 1_100).allowed).toBe(true);
    expect(limiter.check('fresh-after-expiry', 5_000).allowed).toBe(true);
  });
});
