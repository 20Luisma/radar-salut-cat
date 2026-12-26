import { t } from './i18n.js';
import { clearNode, el, formatNumber, makeStatBox } from './renderers.js';

const DIAGNOSTIC_KEY_MAP = {
  'Altres IRA': 'diag_altres_ira',
  Grip: 'diag_grip',
  Faringoamigdalitis: 'diag_faringoamigdalitis',
  'Faringoamigdalitis estreptocòccica': 'diag_faringoamigdalitis_estrep',
  'Pneumònia': 'diag_pneumonia',
  'COVID-19': 'diag_covid',
  Bronquiolitis: 'diag_bronquiolitis',
  Impetigen: 'diag_impetigen',
  Escarlatina: 'diag_escarlatina'
};

function makeDeltaPill(delta, suffix, lang, tone = 'inverse') {
  const sign = delta > 0 ? '+' : '';
  let cls = '';
  if (tone === 'inverse') {
    cls = delta > 0 ? 'is-low' : delta < 0 ? 'is-high' : '';
  } else if (tone === 'standard') {
    cls = delta > 0 ? 'is-high' : delta < 0 ? 'is-low' : '';
  }
  return el('span', `delta-pill ${cls}`, `${sign}${formatNumber(delta, lang)}${suffix}`);
}

function formatShortDate(isoDate, lang) {
  const parts = String(isoDate || '').split('-');
  if (parts.length !== 3) return String(isoDate || '');
  const locale = lang === 'ca' ? 'ca-ES' : 'es-ES';
  const date = new Date(Date.UTC(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2])));
  if (Number.isNaN(date.getTime())) return String(isoDate || '');
  return new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(
    date
  );
}

function translateDiagnostic(lang, diagnostic) {
  const key = DIAGNOSTIC_KEY_MAP[diagnostic];
  return key ? t(lang, key) : diagnostic;
}

/** Renders the live weekly SIVIC primary-care respiratory infections card (`44sy-txnv`). */
export function renderSivicEpidemiologyCard(container, report, lang) {
  clearNode(container);
  const epi = report.epidemiology;
  if (!epi || !epi.latestWeek) {
    container.appendChild(el('h3', '', t(lang, 'sivicEpiHeadingEmpty')));
    container.appendChild(el('p', 'item-meta', t(lang, 'sivicEpiEmpty')));
    return;
  }

  container.appendChild(
    el(
      'h3',
      '',
      t(lang, 'sivicEpiHeading', {
        week: epi.latestWeek.epidemiologicalWeek,
        year: epi.latestWeek.year
      })
    )
  );
  container.appendChild(
    el(
      'p',
      'card-subtitle',
      t(lang, 'sivicEpiSubtitle', {
        start: formatShortDate(epi.latestWeek.weekStart, lang),
        end: formatShortDate(epi.latestWeek.weekEnd, lang)
      })
    )
  );

  const summaryGrid = el('div', 'stat-grid');
  const casesBox = makeStatBox(
    t(lang, 'sivicTotalCasesLabel'),
    formatNumber(epi.totalCases, lang)
  );
  if (epi.previousWeek) {
    const casesLine = el('div', 'bench-line');
    casesLine.appendChild(
      makeDeltaPill(
        epi.totalCases - epi.previousTotalCases,
        ` ${t(lang, 'sivicVsPrevWeek')}`,
        lang,
        'inverse'
      )
    );
    casesBox.appendChild(casesLine);
  }
  summaryGrid.appendChild(casesBox);

  if (epi.totalRatePer100k !== null) {
    const rateBox = makeStatBox(
      t(lang, 'sivicTotalRateLabel'),
      formatNumber(epi.totalRatePer100k, lang)
    );
    const catRate = report.benchmarks?.epidemiology?.catalunyaTotalRatePer100k ?? null;
    if (catRate !== null) {
      const rateLine = el('div', 'bench-line');
      rateLine.appendChild(
        el('span', '', t(lang, 'sivicCatRate', { avg: formatNumber(catRate, lang) }))
      );
      rateBox.appendChild(rateLine);
    }
    summaryGrid.appendChild(rateBox);
  }
  container.appendChild(summaryGrid);

  const list = el('ul', 'kpi-list');
  const catByDiag = report.benchmarks?.epidemiology?.byDiagnostic || {};
  for (const entry of epi.diagnostics.slice(0, 8)) {
    const item = el('li');
    const head = el('div', 'kpi-item-head');
    head.appendChild(el('span', '', translateDiagnostic(lang, entry.diagnostic)));
    head.appendChild(
      el('strong', '', `${formatNumber(entry.cases, lang)} ${t(lang, 'sivicCasesUnit')}`)
    );
    item.appendChild(head);

    const meta = el('div', 'bench-line');
    if (epi.previousWeek) {
      meta.appendChild(
        makeDeltaPill(entry.deltaCases, ` ${t(lang, 'sivicVsPrevShort')}`, lang, 'inverse')
      );
    }
    if (entry.ratePer100k !== null) {
      const catEntry = Object.hasOwn(catByDiag, entry.diagnostic)
        ? catByDiag[entry.diagnostic]
        : null;
      const rateText =
        catEntry && catEntry.catalunyaRatePer100k !== null
          ? t(lang, 'sivicDiagRateBench', {
              rate: formatNumber(entry.ratePer100k, lang),
              cat: formatNumber(catEntry.catalunyaRatePer100k, lang)
            })
          : t(lang, 'sivicDiagRateOnly', { rate: formatNumber(entry.ratePer100k, lang) });
      meta.appendChild(el('span', '', rateText));
    }
    item.appendChild(meta);
    list.appendChild(item);
  }
  container.appendChild(list);
}

/** Renders the live 60+ SIVIC seasonal flu and COVID-19 vaccination card (`hxw8-ertk`). */
export function renderSivicVaccinationCard(container, report, lang) {
  clearNode(container);
  container.appendChild(el('h3', '', t(lang, 'sivicVacHeading')));
  const vac = report.vaccination;
  if (!vac || !Array.isArray(vac.campaigns) || vac.campaigns.length === 0) {
    container.appendChild(el('p', 'item-meta', t(lang, 'sivicVacEmpty')));
    return;
  }

  container.appendChild(el('p', 'card-subtitle', t(lang, 'sivicVacSubtitle')));
  const catByCampaign = report.benchmarks?.vaccination?.byCampaign || {};
  const currentYear = Math.max(...vac.campaigns.map((c) => c.seasonYear));
  const list = el('ul', 'kpi-list');

  for (const camp of vac.campaigns) {
    const item = el('li');
    const head = el('div', 'kpi-item-head');
    const baseKey = camp.vaccine === 'grip' ? 'sivicVacGripLabel' : 'sivicVacCovidLabel';
    const label = t(lang, baseKey, { year: camp.seasonYear });
    const suffix = camp.seasonYear === currentYear ? ` (${t(lang, 'sivicVacInProgress')})` : '';
    head.appendChild(el('span', '', `${label}${suffix}`));
    head.appendChild(el('strong', '', `${formatNumber(camp.coveragePct, lang)} %`));
    item.appendChild(head);

    const meter = el('progress', 'kpi-meter');
    meter.max = 100;
    meter.value = Math.max(0, Math.min(100, camp.coveragePct));
    item.appendChild(meter);

    const meta = el('div', 'bench-line');
    const bench = Object.hasOwn(catByCampaign, camp.campaign)
      ? catByCampaign[camp.campaign]
      : null;
    if (bench) {
      meta.appendChild(
        el('span', '', t(lang, 'catAvgKpi', { avg: formatNumber(bench.catalunyaCoveragePct, lang) }))
      );
      meta.appendChild(makeDeltaPill(bench.deltaPoints, ' pts', lang, 'standard'));
    }
    meta.appendChild(
      el(
        'span',
        '',
        t(lang, 'sivicVacCounts', {
          vaccinated: formatNumber(camp.vaccinated, lang),
          target: formatNumber(camp.targetPopulation, lang)
        })
      )
    );
    item.appendChild(meta);
    list.appendChild(item);
  }
  container.appendChild(list);
}
