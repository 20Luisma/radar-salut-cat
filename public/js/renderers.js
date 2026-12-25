import { t } from './i18n.js';

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined && text !== null) node.textContent = String(text);
  return node;
}

function clearNode(node) {
  while (node.firstChild) {
    node.removeChild(node.firstChild);
  }
}

export function formatMeters(meters) {
  return meters >= 1000 ? `${(meters / 1000).toFixed(2)} km` : `${Math.round(meters)} m`;
}

function formatNumber(num, lang) {
  const locale = lang === 'ca' ? 'ca-ES' : 'es-ES';
  return new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(num);
}

function makeStatBox(label, value) {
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
  container.appendChild(el('p', '', report.abs.name));
  const grid = el('div', 'stat-grid');
  grid.appendChild(makeStatBox(t(lang, 'absCodeLabel'), report.abs.code));
  grid.appendChild(makeStatBox(t(lang, 'absRegionLabel'), report.abs.healthRegionName));
  grid.appendChild(makeStatBox(t(lang, 'absSectorLabel'), report.abs.healthSectorName));
  if (report.population) {
    grid.appendChild(
      makeStatBox(
        t(lang, 'populationLabel', { year: report.population.year }),
        formatNumber(report.population.totalPopulation, lang)
      )
    );
    grid.appendChild(
      makeStatBox(t(lang, 'population65Label'), `${formatNumber(report.population.pct65Plus, lang)} %`)
    );
  }
  container.appendChild(grid);
}

export function renderPrimaryCareCard(container, report, lang) {
  clearNode(container);
  container.appendChild(el('h3', '', t(lang, 'primaryCareHeading')));
  if (!report.primaryCare || report.primaryCare.indicators.length === 0) {
    container.appendChild(el('p', 'item-meta', t(lang, 'primaryCareEmpty')));
    return;
  }

  if (report.primaryCare.spendingPerCapitaEur !== null) {
    const grid = el('div', 'stat-grid');
    grid.appendChild(
      makeStatBox(
        t(lang, 'spendingPerCapitaLabel', { year: report.primaryCare.year }),
        `${formatNumber(report.primaryCare.spendingPerCapitaEur, lang)} €`
      )
    );
    container.appendChild(grid);
  }

  const list = el('ul', 'kpi-list');
  for (const ind of report.primaryCare.indicators) {
    if (ind.code === 'APDG00401') continue;
    const item = el('li');
    const head = el('div', 'kpi-item-head');
    head.appendChild(el('span', '', t(lang, `ind_${ind.code}`) || ind.name));
    const unitLabel = ind.unit === '%' ? '%' : ind.unit;
    head.appendChild(el('strong', '', `${formatNumber(ind.value, lang)} ${unitLabel}`));
    item.appendChild(head);
    if (ind.unit === '%') {
      const meter = el('progress', 'kpi-meter');
      meter.max = 100;
      meter.value = Math.max(0, Math.min(100, ind.value));
      item.appendChild(meter);
    }
    list.appendChild(item);
  }
  container.appendChild(list);
}

export function renderFacilitiesCard(container, report, lang) {
  clearNode(container);
  container.appendChild(el('h3', '', t(lang, 'facilitiesHeading', { count: report.facilities.total })));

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
    row.appendChild(el('span', '', fac.name));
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
    row.appendChild(el('span', '', dea.centerName));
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
  const list = el('ul', 'source-list');
  for (const source of Object.values(report.sources)) {
    const li = el('li', 'source-item');
    const link = el('a', '', source.attribution.title);
    link.href = source.attribution.sourceUrl;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    li.appendChild(link);

    const statusClass = !source.ok
      ? 'is-err'
      : source.stale
        ? 'is-stale'
        : 'is-ok';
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
