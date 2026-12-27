import { expect, test } from '@playwright/test';

test('serves favicon, Open Graph card, and social meta tags', async ({ page, request }) => {
  const fav = await request.get('/favicon.svg');
  expect(fav.status()).toBe(200);
  expect(fav.headers()['content-type']).toContain('image/svg+xml');

  const og = await request.get('/og-image.png');
  expect(og.status()).toBe(200);
  expect(og.headers()['content-type']).toContain('image/png');
  expect((await og.body()).byteLength).toBeGreaterThan(15_000);

  await page.goto('/');
  await expect(page.locator('link[rel="icon"]')).toHaveAttribute('href', '/favicon.svg');
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', 'https://salut.creawebes.com/');
  await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
    'content',
    'https://salut.creawebes.com/og-image.png'
  );
  await expect(page.locator('meta[name="twitter:card"]')).toHaveAttribute('content', 'summary_large_image');
});
