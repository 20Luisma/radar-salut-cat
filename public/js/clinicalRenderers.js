import { t } from './i18n.js';
import { clearNode, el, formatMeters, formatNumber, makeStatBox, noTranslate } from './renderers.js';

const LOWER_IS_BETTER = new Set(['APAD00201', 'APAD00301', 'APAD00401']);
const ACTIVITY_CODES = ['APDG00101', 'APDG00601', 'APDG00701'];
const CLINICAL_CODES = [
  'APEE00101',
  'APEE00103',
  'APEE00202',
  'APEE00401',
  'APAD00201',
  'APAD00301',
  'APAD00401'
];
const DIGITAL_CODES = ['APTI00101', 'APTI00201'];

function makeDeltaPill(delta, unit, lang, tone = 'standard') {
  const sign = delta > 0 ? '+' : '';
  let cls = '';
  if (tone === 'inverse') {
    cls = delta < 0 ? 'is-high' : delta > 0 ? 'is-low' : '';
  } else if (tone === 'standard') {
    cls = delta > 0 ? 'is-high' : delta < 0 ? 'is-low' : '';
  }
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

function renderPharmacyGrid(container, byCode, pcBench, year, lang) {
  const entries = [
    { code: 'APEI00101', unit: t(lang, 'spendingUnit') },
    { code: 'APEI00201', unit: t(lang, 'pharmacyRecipesUnit') },
    { code: 'APEI00301', unit: t(lang, 'pharmacyCostUnit') }
  ].filter((item) => byCode.has(item.code));
  if (entries.length === 0) return;

  container.appendChild(el('h4', 'kpi-group-title', t(lang, 'pcGroupPharmacy', { year })));
  const grid = el('div', 'stat-grid');
  for (const item of entries) {
    const ind = byCode.get(item.code);
    const box = makeStatBox(
      t(lang, `ind_${item.code}`),
      `${formatNumber(ind.value, lang)} ${item.unit}`
    );
    const bench = pcBench?.byIndicator?.[item.code] || null;
    if (bench) {
      const line = el('div', 'bench-line');
      line.appendChild(
        el(
          'span',
          '',
          t(lang, 'catAvgSimple', { avg: `${formatNumber(bench.catalunyaValue, lang)} ${item.unit}` })
        )
      );
      if (bench.deltaPercent !== null) {
        line.appendChild(makeDeltaPill(bench.deltaPercent, '%', lang, 'neutral'));
      }
      box.appendChild(line);
    }
    grid.appendChild(box);
  }
  container.appendChild(grid);
}

function renderKpiGroup(container, title, codes, byCode, pcBench, lang) {
  const items = codes.map((code) => byCode.get(code)).filter(Boolean);
  if (items.length === 0) return;

  container.appendChild(el('h4', 'kpi-group-title', title));
  const list = el('ul', 'kpi-list');
  for (const ind of items) {
    const item = el('li');
    const head = el('div', 'kpi-item-head');
    head.appendChild(el('span', '', t(lang, `ind_${ind.code}`, { year: ind.year }) || ind.name));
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
      const tone = LOWER_IS_BETTER.has(ind.code) ? 'inverse' : 'standard';
      benchLine.appendChild(makeDeltaPill(indBench.deltaValue, 'pts', lang, tone));
      item.appendChild(benchLine);
    }
    list.appendChild(item);
  }
  container.appendChild(list);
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

/** Renders Central de Resultats primary-care KPIs grouped with official Catalunya benchmarks. */
export function renderPrimaryCareCard(container, report, lang) {
  clearNode(container);
  if (!report.primaryCare || report.primaryCare.indicators.length === 0) {
    container.appendChild(el('h3', '', t(lang, 'primaryCareHeading')));
    container.appendChild(el('p', 'item-meta', t(lang, 'primaryCareEmpty')));
    return;
  }

  container.appendChild(
    el('h3', '', t(lang, 'primaryCareHeadingYear', { year: report.primaryCare.year }))
  );
  container.appendChild(
    el('p', 'card-subtitle', t(lang, 'primaryCareScopeNote', { year: report.primaryCare.year }))
  );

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

  const byCode = new Map(report.primaryCare.indicators.map((ind) => [ind.code, ind]));
  const year = report.primaryCare.year;
  renderPharmacyGrid(container, byCode, pcBench, year, lang);
  renderKpiGroup(container, t(lang, 'pcGroupActivity', { year }), ACTIVITY_CODES, byCode, pcBench, lang);
  renderKpiGroup(container, t(lang, 'pcGroupClinical', { year }), CLINICAL_CODES, byCode, pcBench, lang);
  renderKpiGroup(container, t(lang, 'pcGroupDigital', { year }), DIGITAL_CODES, byCode, pcBench, lang);
}
