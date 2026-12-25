import { mkdir, readFile, rename, unlink, writeFile } from 'node:fs/promises';
import { createHash, randomBytes } from 'node:crypto';
import path from 'node:path';

interface CacheEnvelope<T> {
  savedAt: number;
  ttlMs: number;
  data: T;
}

export interface CacheReadResult<T> {
  data: T;
  stale: boolean;
  savedAt: number;
}

/** Sanitizes an arbitrary cache key into a safe filename stem. */
export function sanitizeCacheKey(key: string): string {
  const cleaned = key.replace(/[^a-zA-Z0-9_-]/g, '_').replace(/_+/g, '_');
  const trimmed = cleaned.replace(/^_+|_+$/g, '').slice(0, 120);
  return trimmed.length > 0 ? trimmed : 'entry';
}

function isCacheEnvelope<T>(value: unknown): value is CacheEnvelope<T> {
  if (typeof value !== 'object' || value === null) return false;
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate['savedAt'] === 'number' &&
    Number.isFinite(candidate['savedAt']) &&
    typeof candidate['ttlMs'] === 'number' &&
    Number.isFinite(candidate['ttlMs']) &&
    'data' in candidate
  );
}

/** Atomic JSON disk cache with TTL and stale-while-error support. */
export class JsonDiskCache {
  private readonly resolvedDir: string;

  constructor(cacheDir: string) {
    this.resolvedDir = path.resolve(cacheDir);
  }

  private resolvePath(key: string): string {
    const digest = createHash('sha256').update(key).digest('hex').slice(0, 8);
    const stem = sanitizeCacheKey(key).slice(0, 100);
    const fileName = `${stem}_${digest}.json`;
    const target = path.resolve(this.resolvedDir, fileName);
    if (!target.startsWith(`${this.resolvedDir}${path.sep}`)) {
      throw new Error('Invalid cache path');
    }
    return target;
  }

  /** Reads a cached JSON envelope; returns `null` if missing or corrupted. */
  async read<T>(key: string, now = Date.now()): Promise<CacheReadResult<T> | null> {
    try {
      const raw = await readFile(this.resolvePath(key), 'utf8');
      const parsed: unknown = JSON.parse(raw);
      if (!isCacheEnvelope<T>(parsed)) {
        return null;
      }
      const stale = now - parsed.savedAt > parsed.ttlMs;
      return { data: parsed.data, stale, savedAt: parsed.savedAt };
    } catch {
      return null;
    }
  }

  /** Atomically writes a JSON envelope via temp file and rename, cleaning up temp files on error. */
  async write<T>(key: string, data: T, ttlMs: number, now = Date.now()): Promise<void> {
    await mkdir(this.resolvedDir, { recursive: true });
    const targetPath = this.resolvePath(key);
    const suffix = `${process.pid}.${randomBytes(4).toString('hex')}.tmp`;
    const tmpPath = `${targetPath}.${suffix}`;
    const envelope: CacheEnvelope<T> = { savedAt: now, ttlMs, data };
    try {
      await writeFile(tmpPath, JSON.stringify(envelope), 'utf8');
      await rename(tmpPath, targetPath);
    } catch (err) {
      await unlink(tmpPath).catch(() => {});
      throw err;
    }
  }
}
