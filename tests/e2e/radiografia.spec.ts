import { expect, test } from '@playwright/test';

test.describe('Radar Salut CAT Interactive Radiografia E2E', () => {
  test('loads local Leaflet map, renders initial radiografia without CSP/page errors, switches CA/ES and searches', async ({
    page
  }) => {
    const pageErrors: string[] = [];
    const cspErrors: string[] = [];

    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error' && msg.text().toLowerCase().includes('content security policy')) {
        cspErrors.push(msg.text());
      }
    });

    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('lang', 'ca');
    await expect(page.locator('.lang-switch')).toHaveAttribute('translate', 'no');
    await expect(page.locator('#btn-lang-ca')).toHaveText('CA');
    await expect(page.locator('#btn-lang-es')).toHaveText('ES');

    // Local Leaflet bundle loaded cleanly under CSP 'self'.
    const hasLeaflet = await page.evaluate(() => {
      const candidate = (globalThis as { L?: unknown }).L;
      return typeof candidate === 'object' && candidate !== null;
    });
    expect(hasLeaflet).toBe(true);

    // Initial radiografia (Barcelona - Eixample Dreta, ABS 054).
    await expect(page.locator('#card-quick-access')).toContainText('CAP Roger de Flor');
    await expect(page.locator('#card-quick-access')).toContainText('CUAP Dos de Maig');
    await expect(page.locator('#card-quick-access')).toContainText('Hospital de la Santa Creu i Sant Pau');
    await expect(page.locator('#btn-share')).toBeVisible();
    await expect(page.locator('#card-abs')).toContainText('Barcelona - Eixample Dreta');
    await expect(page.locator('#card-abs')).toContainText('054');
    await expect(page.locator('#card-abs')).toContainText('2026');
    await expect(page.locator('#card-abs')).toContainText('CAT');
    await expect(page.locator('#card-primary-care')).toContainText('2022');
    await expect(page.locator('#card-primary-care')).toContainText('CAT');
    await expect(page.locator('#card-facilities')).toContainText('CAP Roger de Flor');
    await expect(page.locator('#card-waiting-lists a')).toHaveAttribute('href', /llistes-espera/);

    // Switch language to neutral Spanish and verify translations without voseo.
    await page.locator('#btn-lang-es').click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'es');
    await expect(page.locator('#report-heading')).toHaveText('Radiografía territorial');
    await expect(page.locator('#map-heading')).toHaveText('Mapa sanitario interactivo');
    const bodyTextEs = await page.locator('body').innerText();
    expect(bodyTextEs).not.toMatch(/\b(buscá|hacé|podés|tenés|querés)\b/i);

    // Closed dropdown selector replaces free-text search input.
    await expect(page.locator('#search-input')).toHaveCount(0);
    await expect(page.locator('#region-select')).toBeVisible();
    await expect(page.locator('#location-select')).toBeVisible();
    await expect(page.locator('#location-select option', { hasText: 'Girona - Centre' })).toHaveCount(1);
    const locationOptionsText = await page.locator('#location-select').innerText();
    expect(locationOptionsText).not.toContain('(ABS ');

    // Filter by health region Girona and select ABS Girona - Centre from dropdown.
    await page.locator('#region-select').selectOption('Girona');
    await page.locator('#location-select').selectOption('abs:121');
    await expect(page.locator('#card-abs')).toContainText('Girona - Centre');
    await expect(page.locator('#card-abs')).toContainText('121');
    await expect(page.locator('#card-facilities')).toContainText('CAP Güell');

    // Preset Agramunt + change radius to 5 km.
    await page.locator('.preset-chip', { hasText: 'Agramunt' }).click();
    await expect(page.locator('#card-abs')).toContainText('Agramunt');
    await expect(page.locator('#card-abs')).toContainText('001');
    await page.locator('#radius-select').selectOption('5000');
    await expect(page.locator('#card-facilities')).toContainText('CAP Agramunt');

    // Privacy check: DEA holder field name must never appear in rendered HTML.
    const renderedHtml = await page.locator('#report-panel').innerHTML();
    expect(renderedHtml.toLowerCase()).not.toContain('titular');

    // Zero runtime or CSP errors.
    expect(pageErrors).toEqual([]);
    expect(cspErrors).toEqual([]);
  });

  test('supports shareable deep-link query params without runtime or CSP errors', async ({ page }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.goto('/?lat=41.9818&lng=2.8237&radius=5000&lang=es');
    await expect(page.locator('html')).toHaveAttribute('lang', 'es');
    await expect(page.locator('#radius-select')).toHaveValue('5000');
    await expect(page.locator('#card-abs')).toContainText('Girona - Centre');
    await expect(page.locator('#card-abs')).toContainText('121');
    await expect(page.locator('#card-quick-access')).toContainText('CAP Güell');
    expect(pageErrors).toEqual([]);
  });
});
