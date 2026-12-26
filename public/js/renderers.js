import { t } from './i18n.js';

export function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined && text !== null) node.textContent = String(text);
  return node;
}

export function noTranslate(node) {
  node.setAttribute('translate', 'no');
  node.classList.add('notranslate');
  return node;
}

export function clearNode(node) {
  while (node.firstChild) {
    node.removeChild(node.firstChild);
  }
}

export function formatMeters(meters) {
  return meters >= 1000 ? `${(meters / 1000).toFixed(2)} km` : `${Math.round(meters)} m`;
}

export function formatNumber(num, lang) {
  const locale = lang === 'ca' ? 'ca-ES' : 'es-ES';
  return new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(num);
}

export function makeStatBox(label, value) {
  const box = el('div', 'stat-box');
  box.appendChild(el('span', 'stat-label', label));
  box.appendChild(el('span', 'stat-value', value));
  return box;
}

export function renderAbsCard(container, report, lang) {
  clearNode(container);
  container.appendChild(el('h3', '', t(lang, 'absHeading')));
  if (!report.abs) {
    container.appendChild(el('p', 'item-meta', t(lang, 'absNotFound')));
    return;
  }
  container.appendChild(noTranslate(el('p', '', report.abs.name)));
  const grid = el('div', 'stat-grid stat-grid-abs');
  grid.appendChild(makeStatBox(t(lang, 'absCodeLabel'), report.abs.code));
  const regionBox = makeStatBox(t(lang, 'absRegionLabel'), report.abs.healthRegionName);
  const regionVal = regionBox.querySelector('.stat-value');
  if (regionVal) noTranslate(regionVal);
  grid.appendChild(regionBox);
  const sectorBox = makeStatBox(t(lang, 'absSectorLabel'), report.abs.healthSectorName);
  const sectorVal = sectorBox.querySelector('.stat-value');
  if (sectorVal) noTranslate(sectorVal);
  grid.appendChild(sectorBox);

  const popBench = report.benchmarks?.population || null;
  if (report.population) {
    const popBox = makeStatBox(
      t(lang, 'populationLabel', { year: report.population.year }),
      formatNumber(report.population.totalPopulation, lang)
    );
    if (popBench && popBench.populationPercentile !== null) {
      popBox.appendChild(
        el(
          'div',
          'bench-line',
          t(lang, 'catAvgPop', {
            avg: formatNumber(popBench.catalunyaAvgAbsPopulation, lang),
            pct: popBench.populationPercentile
          })
        )
      );
    }
    grid.appendChild(popBox);

    const agingBox = makeStatBox(
      t(lang, 'population65Label'),
      `${formatNumber(report.population.pct65Plus, lang)} %`
    );
    if (popBench && popBench.agingPercentile !== null) {
      const line = el('div', 'bench-line');
      line.appendChild(
        el(
          'span',
          '',
          t(lang, 'catAvgAging', {
            avg: formatNumber(popBench.catalunyaPct65Plus, lang),
            pct: popBench.agingPercentile
          })
        )
      );
      agingBox.appendChild(line);
    }
    grid.appendChild(agingBox);
  }

  const quartile = report.epidemiology?.socioeconomicQuartile;
  if (Number.isInteger(quartile) && quartile >= 1 && quartile <= 4) {
    const iseBox = makeStatBox(
      t(lang, 'socioeconomicLabel'),
      t(lang, 'socioeconomicValue', { q: quartile })
    );
    iseBox.appendChild(el('div', 'bench-line', t(lang, 'socioeconomicScale')));
    grid.appendChild(iseBox);
  }
  container.appendChild(grid);
}

export function renderFacilitiesCard(container, report, lang) {
  clearNode(container);
  container.appendChild(el('h3', '', t(lang, 'facilitiesHeading', { count: report.facilities.total })));
  container.appendChild(el('p', 'card-subtitle', t(lang, 'facilitiesSourceNote')));

  const badges = el('div', 'badge-row');
  for (const [cat, count] of Object.entries(report.facilities.countsByCategory)) {
    if (count > 0) {
      badges.appendChild(el('span', 'count-badge', `${t(lang, `cat_${cat}`)}: ${count}`));
    }
  }
  if (badges.childElementCount > 0) container.appendChild(badges);

  if (report.facilities.items.length === 0) {
    container.appendChild(el('p', 'item-meta', t(lang, 'facilitiesEmpty')));
    return;
  }

  const list = el('ul', 'item-list');
  for (const fac of report.facilities.items.slice(0, 12)) {
    const item = el('li', 'item-card');
    const row = el('div', 'item-title-row');
    row.appendChild(noTranslate(el('span', '', fac.name)));
    row.appendChild(el('span', '', formatMeters(fac.distanceMeters)));
    item.appendChild(row);
    const meta = [t(lang, `cat_${fac.category}`), fac.address, fac.phone].filter(Boolean).join(' · ');
    item.appendChild(el('div', 'item-meta', meta));
    if (fac.schedule) {
      item.appendChild(el('div', 'item-meta', fac.schedule));
    }
    list.appendChild(item);
  }
  container.appendChild(list);
}

export function renderDeaCard(container, report, lang) {
  clearNode(container);
  container.appendChild(el('h3', '', t(lang, 'deaHeading', { count: report.dea.total })));
  if (report.dea.nearestMeters !== null) {
    const grid = el('div', 'stat-grid');
    grid.appendChild(makeStatBox(t(lang, 'deaNearestLabel'), formatMeters(report.dea.nearestMeters)));
    container.appendChild(grid);
  }
  if (report.dea.items.length === 0) {
    container.appendChild(el('p', 'item-meta', t(lang, 'deaEmpty')));
    return;
  }
  const list = el('ul', 'item-list');
  for (const dea of report.dea.items.slice(0, 10)) {
    const item = el('li', 'item-card');
    const row = el('div', 'item-title-row');
    row.appendChild(noTranslate(el('span', '', dea.centerName)));
    row.appendChild(el('span', '', formatMeters(dea.distanceMeters)));
    item.appendChild(row);
    const meta = [dea.physicalSpace || t(lang, 'deaSpaceFallback'), dea.address].filter(Boolean).join(' · ');
    item.appendChild(el('div', 'item-meta', meta));
    list.appendChild(item);
  }
  container.appendChild(list);
}

export function renderWaitingListsCard(container, report, lang) {
  clearNode(container);
  container.appendChild(el('h3', '', t(lang, 'waitingListsHeading')));
  const wl = report.waitingLists;
  container.appendChild(el('p', 'item-meta', lang === 'ca' ? wl.noteCa : wl.noteEs));
  const link = el('a', 'official-link', t(lang, 'waitingListsLink'));
  link.href = wl.url;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  container.appendChild(link);
}

export function renderSourcesCard(container, report, lang) {
  clearNode(container);
  container.appendChild(el('h3', '', t(lang, 'sourcesHeading')));
  container.appendChild(el('p', 'card-subtitle', t(lang, 'sourcesDisclaimer')));
  const list = el('ul', 'source-list');
  for (const source of Object.values(report.sources)) {
    const li = el('li', 'source-item');
    const link = el('a', '', source.attribution.title);
    link.href = source.attribution.sourceUrl;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    li.appendChild(link);

    const statusClass = !source.ok ? 'is-err' : source.stale ? 'is-stale' : 'is-ok';
    const statusText = !source.ok
      ? t(lang, 'sourceError')
      : source.stale
        ? t(lang, 'sourceStale')
        : source.fromCache
          ? t(lang, 'sourceOkCache')
          : t(lang, 'sourceOkLive');
    li.appendChild(el('span', `source-badge ${statusClass}`, statusText));
    list.appendChild(li);
  }
  container.appendChild(list);
}

export {
  renderQuickAccessCard,
  renderSivicEpidemiologyCard,
  renderSivicVaccinationCard
} from './clinicalRenderers.js';
