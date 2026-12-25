import { expect, test } from '@playwright/test';

test.describe('Radar Salut CAT Bootstrap E2E', () => {
  test('renders accessible home page and live health status', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('lang', 'ca');
    await expect(page.getByRole('heading', { name: 'Radar Salut CAT', exact: true })).toBeVisible();
    await expect(page.locator('#health-status')).toContainText('Servei actiu (fixtures)');
  });

  test('returns 404 on unknown route and 200 on /llms.txt', async ({ request }) => {
    const llms = await request.get('/llms.txt');
    expect(llms.status()).toBe(200);
    expect(llms.headers()['content-type']).toContain('text/plain');

    const missing = await request.get('/ruta-inexistente');
    expect(missing.status()).toBe(404);
  });
});
