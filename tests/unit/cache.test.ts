import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { JsonDiskCache, sanitizeCacheKey } from '../../src/infrastructure/cache/jsonCache.js';

const tempDirs: string[] = [];

async function makeTempDir(): Promise<string> {
  const dir = await mkdtemp(path.join(tmpdir(), 'radar-salut-cache-'));
  tempDirs.push(dir);
  return dir;
}

afterEach(async () => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) {
      await rm(dir, { recursive: true, force: true });
    }
  }
});

describe('JsonDiskCache', () => {
  it('sanitizes malicious keys safely', () => {
    expect(sanitizeCacheKey('../../etc/passwd')).toBe('etc_passwd');
    expect(sanitizeCacheKey('abs_054/2026')).toBe('abs_054_2026');
    expect(sanitizeCacheKey('///...///')).toBe('entry');
  });

  it('writes atomically, reads fresh and detects stale entries', async () => {
    const dir = await makeTempDir();
    const cache = new JsonDiskCache(dir);

    await cache.write('sample', { count: 42 }, 1_000, 10_000);
    const fresh = await cache.read<{ count: number }>('sample', 10_500);
    expect(fresh).toEqual({ data: { count: 42 }, stale: false, savedAt: 10_000 });

    const stale = await cache.read<{ count: number }>('sample', 11_500);
    expect(stale).toEqual({ data: { count: 42 }, stale: true, savedAt: 10_000 });
  });

  it('preserves distinct cache-key identities even after filename sanitization', async () => {
    const dir = await makeTempDir();
    const cache = new JsonDiskCache(dir);

    await cache.write('054', { id: 'plain' }, 10_000, 1_000);
    await cache.write('054/', { id: 'slash' }, 10_000, 1_000);

    expect((await cache.read<{ id: string }>('054', 2_000))?.data).toEqual({ id: 'plain' });
    expect((await cache.read<{ id: string }>('054/', 2_000))?.data).toEqual({ id: 'slash' });
  });

  it('returns null for missing or corrupted JSON files', async () => {
    const dir = await makeTempDir();
    const cache = new JsonDiskCache(dir);

    expect(await cache.read('missing')).toBeNull();
    await writeFile(path.join(dir, 'broken.json'), '{not-json', 'utf8');
    expect(await cache.read('broken')).toBeNull();
    await writeFile(path.join(dir, 'invalid_shape.json'), '{"foo":1}', 'utf8');
    expect(await cache.read('invalid_shape')).toBeNull();
  });
});
