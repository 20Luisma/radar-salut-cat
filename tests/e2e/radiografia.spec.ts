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
    await expect(page.locator('meta[name="google"]')).toHaveAttribute('content', 'notranslate');
    await expect(page.locator('.lang-switch')).toHaveAttribute('translate', 'no');
    await expect(page.locator('#region-select')).toHaveAttribute('translate', 'no');
    await expect(page.locator('#location-select')).toHaveAttribute('translate', 'no');
    await expect(page.locator('#neighborhood-select')).toHaveAttribute('translate', 'no');
    await expect(page.locator('#btn-lang-ca')).toHaveText('CAT');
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
    await expect(page.locator('#card-quick-access')).toContainText('en línia recta (GPS)');
    await expect(page.locator('#btn-share')).toBeVisible();
    await expect(page.locator('#card-abs')).toContainText('Barcelona - Eixample Dreta');
    await expect(page.locator('#card-abs > p')).toHaveAttribute('translate', 'no');
    await expect(page.locator('#card-abs')).toContainText('054');
    await expect(page.locator('#card-abs')).toContainText('2026');
    await expect(page.locator('#card-abs')).toContainText('CAT');
    await expect(page.locator('#card-abs')).toContainText('Quartil 1 / 4');
    await expect(page.locator('#panel-utility')).toContainText('Dades obertes, anàlisi i IA (API / MCP)');
    await expect(page.locator('#card-primary-care')).toHaveCount(0);
    await expect(page.locator('#card-sivic-epi')).toContainText('Set. 51 / 2026');
    await expect(page.locator('#card-sivic-epi')).toContainText('Grip');
    await expect(page.locator('#card-sivic-epi')).toContainText('per 100.000 hab.');
    await expect(page.locator('#card-sivic-vac')).toContainText('Grip 60+ · Campanya 2026');
    await expect(page.locator('#card-sivic-vac')).toContainText('COVID-19 60+ · Campanya 2026');
    await expect(page.locator('#card-sivic-vac')).toContainText('CAT');
    await expect(page.locator('#card-facilities')).toContainText('CAP Roger de Flor');
    await expect(page.locator('#card-facilities')).toContainText('Equipaments de la Generalitat');
    await expect(page.locator('#card-waiting-lists a')).toHaveAttribute('href', /llistes-espera/);
    await expect(page.locator('#card-sources')).toContainText('corresponen exclusivament a l’organisme emissor');
    await expect(page.locator('.site-footer')).toContainText('no es responsabilitza');

    // Switch language to neutral Spanish and verify translations without voseo or stale 2022 data.
    await page.locator('#btn-lang-es').click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'es');
    await expect(page.locator('#report-heading')).toHaveText('Radiografía territorial');
    await expect(page.locator('#map-heading')).toHaveText('Mapa sanitario interactivo');
    await expect(page.locator('#panel-utility')).toContainText('¿Para qué sirve Radar Salut CAT?');
    await expect(page.locator('#panel-utility')).toContainText('Datos abiertos, análisis e IA (API / MCP)');
    await expect(page.locator('#panel-guide')).toContainText('Índice socioeconómico (ISC 1–4):');
    await expect(page.locator('#panel-guide')).toContainText('Tasa por 100.000 hab.:');
    await expect(page.locator('#panel-guide')).toContainText('061 Salut Respon');
    await expect(page.locator('#panel-guide')).toContainText('112 Emergencias');
    await expect(page.locator('#panel-guide')).toContainText('No es un ranking entre CAP:');
    await expect(page.locator('#panel-guide a')).toHaveAttribute('href', /lamevasalut\.gencat\.cat/);
    await expect(page.locator('#card-abs')).toContainText('Población oficial RCA (2026)');
    await expect(page.locator('#card-abs')).toContainText('Cuartil 1 / 4');
    await expect(page.locator('#card-quick-access')).toContainText('en línea recta (GPS)');
    await expect(page.locator('#card-sivic-epi')).toContainText('Sem. 51 / 2026');
    await expect(page.locator('#card-sivic-epi')).toContainText('Gripe');
    await expect(page.locator('#card-sivic-epi')).toContainText('por 100.000 hab.');
    await expect(page.locator('#card-sivic-epi')).toContainText('no por edificio físico');
    await expect(page.locator('#card-sivic-vac')).toContainText('Gripe 60+ · Campaña 2026');
    await expect(page.locator('#card-sivic-vac')).toContainText('COVID-19 60+ · Campaña 2026');
    await expect(page.locator('#card-facilities')).toContainText('Equipaments de la Generalitat');
    await expect(page.locator('#card-sources')).toContainText('corresponden exclusivamente al organismo emisor');
    await expect(page.locator('.site-footer')).toContainText('no se responsabiliza');
    const bodyTextEs = await page.locator('body').innerText();
    expect(bodyTextEs).not.toContain('2022');
    expect(bodyTextEs).not.toMatch(/\b(buscá|hacé|podés|tenés|querés|tocá)\b/i);

    // Closed dropdown selector replaces free-text search input.
    await expect(page.locator('#search-input')).toHaveCount(0);
    await expect(page.locator('#region-select')).toBeVisible();
    await expect(page.locator('#location-select')).toBeVisible();
    await expect(page.locator('#neighborhood-field')).toBeHidden();
    await expect(page.locator('#location-select option', { hasText: 'Girona - Centre' })).toHaveCount(1);
    const locationOptionsText = await page.locator('#location-select').innerText();
    expect(locationOptionsText).not.toContain('(ABS ');

    // Filter by health region Girona and select ABS Girona - Centre from dropdown.
    await page.locator('#region-select').selectOption('Girona');
    await page.locator('#location-select').selectOption('abs:121');
    await expect(page.locator('#neighborhood-field')).toBeHidden();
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

  test('groups multi-ABS municipalities into a single option and reveals neighborhood selector', async ({
    page
  }) => {
    const requestedPoints: string[] = [];
    await page.route('**/api/locations', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          count: 3,
          regions: ['Barcelona Ciutat', 'Lleida'],
          items: [
            {
              id: 'abs:016',
              label: 'Barcelona — Barceloneta',
              municipality: 'Barcelona',
              neighborhood: 'Barceloneta',
              kind: 'abs',
              region: 'Barcelona Ciutat',
              absCode: '016',
              location: { lat: 41.379, lng: 2.189 }
            },
            {
              id: 'abs:051',
              label: 'Barcelona — Sanllehy',
              municipality: 'Barcelona',
              neighborhood: 'Sanllehy',
              kind: 'abs',
              region: 'Barcelona Ciutat',
              absCode: '051',
              location: { lat: 41.4176, lng: 2.1645 }
            },
            {
              id: 'abs:001',
              label: 'Agramunt',
              municipality: 'Agramunt',
              kind: 'abs',
              region: 'Lleida',
              absCode: '001',
              location: { lat: 41.7875, lng: 1.0977 }
            }
          ]
        })
      });
    });

    page.on('request', (req) => {
      if (req.url().includes('/api/radiografia?')) {
        requestedPoints.push(req.url());
      }
    });

    await page.goto('/');
    await expect(page.locator('#location-select option', { hasText: 'Barcelona' })).toHaveCount(1);
    await page.locator('#location-select').selectOption('group:Barcelona');
    await expect(page.locator('#neighborhood-field')).toBeVisible();
    await expect(page.locator('#neighborhood-select option', { hasText: 'Barceloneta' })).toHaveCount(1);
    await expect(page.locator('#neighborhood-select option', { hasText: 'Sanllehy' })).toHaveCount(1);

    await page.locator('#neighborhood-select').selectOption('abs:051');
    await expect.poll(() => requestedPoints.some((url) => url.includes('lat=41.4176'))).toBe(true);
  });
});
