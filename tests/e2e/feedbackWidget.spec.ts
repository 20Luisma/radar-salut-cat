import { expect, test } from '@playwright/test';

test('opens private feedback widget, submits message, and closes via Escape without CSP errors', async ({
  page
}) => {
  const consoleErrors: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });

  const transparentPng = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
    'base64'
  );
  await page.route(/^https?:\/\/(?!127\.0\.0\.1(?::\d+)?\/|localhost(?::\d+)?\/)/, async (route) => {
    const reqUrl = route.request().url();
    if (reqUrl.includes('tile.openstreetmap.org')) {
      await route.fulfill({ status: 200, contentType: 'image/png', body: transparentPng });
      return;
    }
    await route.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
  });

  await page.route('**/api/feedback', async (route) => {
    await route.fulfill({
      status: 201,
      contentType: 'application/json',
      body: JSON.stringify({ ok: true, id: 'fb-e2e-salut' })
    });
  });

  await page.goto('/');
  await expect(page.locator('footer a[href="https://www.creawebes.com/"]')).toBeVisible();
  await expect(page.locator('footer a[href="https://mcp.creawebes.com/"]')).toBeVisible();
  await page.locator('#cw-feedback-trigger').click();
  await expect(page.locator('#cw-feedback-modal')).toBeVisible();
  await page.locator('#cw-fb-type').selectOption('error-datos');
  await page.locator('#cw-fb-message').fill('Avís de prova E2E per al radar de salut.');
  await page.locator('#cw-feedback-submit').click();
  await expect(page.locator('#cw-fb-status')).toContainText('Rebut a la bústia privada');

  await page.keyboard.press('Escape');
  await expect(page.locator('#cw-feedback-modal')).toBeHidden();
  expect(consoleErrors).toEqual([]);
});
