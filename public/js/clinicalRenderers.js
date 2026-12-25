import { t } from './i18n.js';
import { clearNode, el, formatMeters, formatNumber, makeStatBox, noTranslate } from './renderers.js';

function makeDeltaPill(delta, unit, lang, lowerIsBetter = false) {
  const sign = delta > 0 ? '+' : '';
  const isPositive = lowerIsBetter ? delta < 0 : delta > 0;
  const isNegative = lowerIsBetter ? delta > 0 : delta < 0;
  const cls = isPositive ? 'is-high' : isNegative ? 'is-low' : '';
  return el('span', `delta-pill ${cls}`, `${sign}${formatNumber(delta, lang)} ${unit}`);
}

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

/** Renders Central de Resultats primary-care KPIs with official Catalunya benchmarks. */
export function renderPrimaryCareCard(container, report, lang) {
  clearNode(container);
  container.appendChild(el('h3', '', t(lang, 'primaryCareHeading')));
  if (!report.primaryCare || report.primaryCare.indicators.length === 0) {
    container.appendChild(el('p', 'item-meta', t(lang, 'primaryCareEmpty')));
    return;
  }

  const pcBench = report.benchmarks?.primaryCare || null;
  if (report.primaryCare.spendingPerCapitaEur !== null) {
    const grid = el('div', 'stat-grid');
    const box = makeStatBox(
      t(lang, 'spendingPerCapitaLabel', { year: report.primaryCare.year }),
      `${formatNumber(report.primaryCare.spendingPerCapitaEur, lang)} ${t(lang, 'spendingUnit')}`
    );
    if (pcBench && pcBench.catalunyaSpendingPerCapitaEur !== null) {
      const benchLine = el('div', 'bench-line');
      benchLine.appendChild(
        el(
          'span',
          '',
          t(lang, 'catAvgSpending', { avg: formatNumber(pcBench.catalunyaSpendingPerCapitaEur, lang) })
        )
      );
      if (pcBench.spendingDeltaPercent !== null) {
        benchLine.appendChild(makeDeltaPill(pcBench.spendingDeltaPercent, '%', lang));
      }
      box.appendChild(benchLine);
    }
    box.appendChild(el('div', 'item-meta', t(lang, 'spendingClarification')));
    grid.appendChild(box);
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

    const indBench = pcBench?.byIndicator?.[ind.code] || null;
    if (indBench && ind.unit === '%') {
      const benchLine = el('div', 'bench-line');
      benchLine.appendChild(
        el('span', '', t(lang, 'catAvgKpi', { avg: formatNumber(indBench.catalunyaValue, lang) }))
      );
      benchLine.appendChild(
        makeDeltaPill(indBench.deltaValue, 'pts', lang, ind.code === 'APAD00201')
      );
      item.appendChild(benchLine);
    }
    list.appendChild(item);
  }
  container.appendChild(list);
}
