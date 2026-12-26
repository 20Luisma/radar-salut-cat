import { t } from './i18n.js';
import { clearNode, el, formatMeters, noTranslate } from './renderers.js';

function makeQaTile(className, label, name, metaLines, isProperNoun = false) {
  const tile = el('div', `qa-tile ${className}`);
  tile.appendChild(el('span', 'qa-label', label));
  const nameNode = el('span', 'qa-name', name);
  if (isProperNoun) noTranslate(nameNode);
  tile.appendChild(nameNode);
  for (const line of metaLines) {
    if (line) tile.appendChild(el('span', 'qa-meta', line));
  }
  return tile;
}

/** Renders the top "nearest essential care" 2x2 summary card. */
export function renderQuickAccessCard(container, report, lang) {
  clearNode(container);
  container.appendChild(el('h3', '', t(lang, 'quickAccessHeading')));
  container.appendChild(el('p', 'card-subtitle', t(lang, 'quickAccessNote')));
  const grid = el('div', 'quick-access-grid');
  const nearest = report.nearestResources || {};

  const cap = nearest.cap;
  grid.appendChild(
    makeQaTile(
      'qa-cap',
      t(lang, 'qaCap'),
      cap ? cap.name : t(lang, 'qaNone'),
      [cap ? formatMeters(cap.distanceMeters) : '', cap?.phone || ''],
      Boolean(cap)
    )
  );

  const cuap = nearest.cuap;
  grid.appendChild(
    makeQaTile(
      'qa-cuap',
      t(lang, 'qaCuap'),
      cuap ? cuap.name : t(lang, 'qaNone'),
      [cuap ? formatMeters(cuap.distanceMeters) : '', cuap?.phone || ''],
      Boolean(cuap)
    )
  );

  const hospital = nearest.hospital;
  grid.appendChild(
    makeQaTile(
      'qa-hospital',
      t(lang, 'qaHospital'),
      hospital ? hospital.name : t(lang, 'qaNone'),
      [hospital ? formatMeters(hospital.distanceMeters) : '', hospital?.phone || ''],
      Boolean(hospital)
    )
  );

  const topDea = report.dea?.items?.[0] || null;
  grid.appendChild(
    makeQaTile(
      'qa-dea',
      t(lang, 'qaDea'),
      topDea ? topDea.centerName : t(lang, 'qaNone'),
      [topDea ? formatMeters(topDea.distanceMeters) : '', topDea?.physicalSpace || ''],
      Boolean(topDea)
    )
  );

  container.appendChild(grid);
}

export { renderSivicEpidemiologyCard, renderSivicVaccinationCard } from './sivicRenderers.js';
