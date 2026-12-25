import { applyStaticTranslations, t } from './i18n.js';
import { HealthMapView } from './mapView.js';
import {
  formatMeters,
  renderAbsCard,
  renderDeaCard,
  renderFacilitiesCard,
  renderPrimaryCareCard,
  renderSourcesCard,
  renderWaitingListsCard
} from './renderers.js';

const DEFAULT_POINT = { lat: 41.3888, lng: 2.1618 };

function readPref(key, fallback) {
  try {
    return window.localStorage.getItem(key) || fallback;
  } catch {
    return fallback;
  }
}

function savePref(key, value) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Ignore storage quota or privacy-mode errors.
  }
}

const state = {
  lang: readPref('rsc-lang', 'ca') === 'es' ? 'es' : 'ca',
  theme: readPref('rsc-theme', 'light') === 'dark' ? 'dark' : 'light',
  point: { ...DEFAULT_POINT },
  radiusMeters: 2000,
  lastReport: null,
  healthMode: null,
  layers: { cap: true, cuap: true, hospital: true, dea: true },
  activeController: null
};

const refs = {
  health: document.getElementById('health-status'),
  btnCa: document.getElementById('btn-lang-ca'),
  btnEs: document.getElementById('btn-lang-es'),
  btnTheme: document.getElementById('btn-theme'),
  searchForm: document.getElementById('search-form'),
  searchInput: document.getElementById('search-input'),
  searchResults: document.getElementById('search-results'),
  radiusSelect: document.getElementById('radius-select'),
  btnGeolocate: document.getElementById('btn-geolocate'),
  banner: document.getElementById('report-banner'),
  cardAbs: document.getElementById('card-abs'),
  cardPrimaryCare: document.getElementById('card-primary-care'),
  cardFacilities: document.getElementById('card-facilities'),
  cardDea: document.getElementById('card-dea'),
  cardWaiting: document.getElementById('card-waiting-lists'),
  cardSources: document.getElementById('card-sources')
};

const mapView = new HealthMapView('map', (lat, lng) => {
  void loadRadiografia(lat, lng);
});

function setBanner(text, isError = false) {
  if (!refs.banner) return;
  refs.banner.textContent = text;
  refs.banner.classList.toggle('is-error', isError);
}

function updateHealthLabel() {
  if (!refs.health) return;
  refs.health.textContent = state.healthMode
    ? t(state.lang, 'healthOk', { mode: state.healthMode })
    : t(state.lang, 'healthChecking');
}

function applyTheme() {
  document.documentElement.setAttribute('data-theme', state.theme);
  if (refs.btnTheme) {
    refs.btnTheme.setAttribute('aria-pressed', String(state.theme === 'dark'));
    refs.btnTheme.textContent = t(state.lang, state.theme === 'dark' ? 'themeLight' : 'themeDark');
  }
}

function renderReport(report) {
  setBanner(
    t(state.lang, 'reportSummary', {
      lat: report.query.lat.toFixed(4),
      lng: report.query.lng.toFixed(4),
      radius: formatMeters(report.query.radiusMeters)
    })
  );
  if (refs.cardAbs) renderAbsCard(refs.cardAbs, report, state.lang);
  if (refs.cardPrimaryCare) renderPrimaryCareCard(refs.cardPrimaryCare, report, state.lang);
  if (refs.cardFacilities) renderFacilitiesCard(refs.cardFacilities, report, state.lang);
  if (refs.cardDea) renderDeaCard(refs.cardDea, report, state.lang);
  if (refs.cardWaiting) renderWaitingListsCard(refs.cardWaiting, report, state.lang);
  if (refs.cardSources) renderSourcesCard(refs.cardSources, report, state.lang);
  mapView.renderReport(report, state.lang, state.layers);
}

function applyLanguage(nextLang) {
  state.lang = nextLang === 'es' ? 'es' : 'ca';
  savePref('rsc-lang', state.lang);
  applyStaticTranslations(state.lang);
  if (refs.btnCa) refs.btnCa.setAttribute('aria-pressed', String(state.lang === 'ca'));
  if (refs.btnEs) refs.btnEs.setAttribute('aria-pressed', String(state.lang === 'es'));
  applyTheme();
  updateHealthLabel();
  if (state.lastReport) renderReport(state.lastReport);
}

async function checkHealth() {
  try {
    const res = await fetch('/api/health');
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    state.healthMode = data.mode;
    updateHealthLabel();
  } catch {
    if (refs.health) refs.health.textContent = t(state.lang, 'healthError');
  }
}

async function loadRadiografia(lat, lng) {
  if (state.activeController) state.activeController.abort();
  const controller = new AbortController();
  state.activeController = controller;
  state.point = { lat, lng };
  setBanner(t(state.lang, 'loadingReport'));

  try {
    const url = `/api/radiografia?lat=${encodeURIComponent(lat)}&lng=${encodeURIComponent(lng)}&radius=${encodeURIComponent(state.radiusMeters)}`;
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) {
      const payload = await res.json().catch(() => ({}));
      const key = payload.error === 'out_of_catalunya' ? 'outOfCatalunya' : 'reportError';
      setBanner(t(state.lang, key), true);
      return;
    }
    const report = await res.json();
    state.lastReport = report;
    renderReport(report);
  } catch (err) {
    if (err && err.name === 'AbortError') return;
    setBanner(t(state.lang, 'reportError'), true);
  }
}

function hideSearchResults() {
  if (!refs.searchResults) return;
  while (refs.searchResults.firstChild) refs.searchResults.removeChild(refs.searchResults.firstChild);
  refs.searchResults.hidden = true;
}

async function runSearch(query) {
  const trimmed = query.trim();
  if (trimmed.length < 2) {
    hideSearchResults();
    return;
  }
  try {
    const res = await fetch(`/api/search?q=${encodeURIComponent(trimmed)}&limit=8`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (!refs.searchResults) return;
    hideSearchResults();
    if (!data.results || data.results.length === 0) {
      const li = document.createElement('li');
      li.className = 'search-result-meta';
      li.textContent = t(state.lang, 'searchEmpty');
      refs.searchResults.appendChild(li);
      refs.searchResults.hidden = false;
      return;
    }
    for (const item of data.results) {
      const li = document.createElement('li');
      li.setAttribute('role', 'option');
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'search-result-btn';
      const title = document.createElement('span');
      title.textContent = item.label;
      const meta = document.createElement('span');
      meta.className = 'search-result-meta';
      meta.textContent = item.subtitle;
      btn.appendChild(title);
      btn.appendChild(meta);
      btn.addEventListener('click', () => {
        if (refs.searchInput) refs.searchInput.value = item.label;
        hideSearchResults();
        void loadRadiografia(item.location.lat, item.location.lng);
      });
      li.appendChild(btn);
      refs.searchResults.appendChild(li);
    }
    refs.searchResults.hidden = false;
  } catch {
    setBanner(t(state.lang, 'searchError'), true);
  }
}

function bindEvents() {
  refs.btnCa?.addEventListener('click', () => applyLanguage('ca'));
  refs.btnEs?.addEventListener('click', () => applyLanguage('es'));
  refs.btnTheme?.addEventListener('click', () => {
    state.theme = state.theme === 'dark' ? 'light' : 'dark';
    savePref('rsc-theme', state.theme);
    applyTheme();
  });
  refs.searchForm?.addEventListener('submit', (event) => {
    event.preventDefault();
    void runSearch(refs.searchInput?.value || '');
  });
  refs.radiusSelect?.addEventListener('change', () => {
    state.radiusMeters = Number(refs.radiusSelect.value) || 2000;
    void loadRadiografia(state.point.lat, state.point.lng);
  });
  refs.btnGeolocate?.addEventListener('click', () => {
    if (!navigator.geolocation) {
      setBanner(t(state.lang, 'geolocateUnsupported'), true);
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => void loadRadiografia(pos.coords.latitude, pos.coords.longitude),
      () => setBanner(t(state.lang, 'geolocateDenied'), true),
      { timeout: 8000 }
    );
  });
  for (const chip of document.querySelectorAll('[data-preset-lat]')) {
    chip.addEventListener('click', () => {
      const lat = Number(chip.getAttribute('data-preset-lat'));
      const lng = Number(chip.getAttribute('data-preset-lng'));
      hideSearchResults();
      void loadRadiografia(lat, lng);
    });
  }
  for (const key of ['cap', 'cuap', 'hospital', 'dea']) {
    const checkbox = document.getElementById(`layer-${key}`);
    checkbox?.addEventListener('change', () => {
      state.layers[key] = Boolean(checkbox.checked);
      mapView.setLayerVisibility(state.layers);
    });
  }
}

bindEvents();
applyLanguage(state.lang);
void checkHealth();
void loadRadiografia(DEFAULT_POINT.lat, DEFAULT_POINT.lng);
