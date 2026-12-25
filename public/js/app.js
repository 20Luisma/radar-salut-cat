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

function clearSelect(select) {
  while (select.firstChild) {
    select.removeChild(select.firstChild);
  }
}

function addOption(select, value, label) {
  const opt = document.createElement('option');
  opt.value = value;
  opt.textContent = label;
  select.appendChild(opt);
}

const state = {
  lang: readPref('rsc-lang', 'ca') === 'es' ? 'es' : 'ca',
  theme: readPref('rsc-theme', 'light') === 'dark' ? 'dark' : 'light',
  point: { ...DEFAULT_POINT },
  radiusMeters: 2000,
  lastReport: null,
  healthMode: null,
  locations: [],
  regions: [],
  selectedRegion: '',
  selectedLocationId: '',
  locationsLoaded: false,
  layers: { cap: true, cuap: true, hospital: true, dea: true },
  activeController: null
};

const refs = {
  health: document.getElementById('health-status'),
  btnCa: document.getElementById('btn-lang-ca'),
  btnEs: document.getElementById('btn-lang-es'),
  btnTheme: document.getElementById('btn-theme'),
  regionSelect: document.getElementById('region-select'),
  locationSelect: document.getElementById('location-select'),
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

function populateRegionSelect() {
  if (!refs.regionSelect) return;
  clearSelect(refs.regionSelect);
  addOption(refs.regionSelect, '', t(state.lang, 'allRegions'));
  for (const region of state.regions) {
    addOption(refs.regionSelect, region, region);
  }
  refs.regionSelect.value = state.regions.includes(state.selectedRegion) ? state.selectedRegion : '';
}

function populateLocationSelect() {
  if (!refs.locationSelect) return;
  clearSelect(refs.locationSelect);
  if (!state.locationsLoaded) {
    addOption(refs.locationSelect, '', t(state.lang, 'loadingLocations'));
    return;
  }
  addOption(refs.locationSelect, '', t(state.lang, 'selectLocationPlaceholder'));
  const filtered = state.selectedRegion
    ? state.locations.filter((item) => item.region === state.selectedRegion)
    : state.locations;
  let hasSelected = false;
  for (const item of filtered) {
    const label = item.kind === 'abs' ? `${item.label} (ABS ${item.absCode})` : item.label;
    addOption(refs.locationSelect, item.id, label);
    if (item.id === state.selectedLocationId) hasSelected = true;
  }
  refs.locationSelect.value = hasSelected ? state.selectedLocationId : '';
}

function syncLocationFromReport(report) {
  if (!refs.locationSelect || !report.abs) return;
  const candidateId = `abs:${report.abs.code}`;
  const exists = Array.from(refs.locationSelect.options).some((opt) => opt.value === candidateId);
  if (exists) {
    state.selectedLocationId = candidateId;
    refs.locationSelect.value = candidateId;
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
  syncLocationFromReport(report);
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
  populateRegionSelect();
  populateLocationSelect();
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

async function loadLocations() {
  try {
    const res = await fetch('/api/locations');
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    state.locations = Array.isArray(data.items) ? data.items : [];
    state.regions = Array.isArray(data.regions) ? data.regions : [];
    state.locationsLoaded = true;
    populateRegionSelect();
    populateLocationSelect();
    if (state.lastReport) syncLocationFromReport(state.lastReport);
  } catch {
    setBanner(t(state.lang, 'locationsLoadError'), true);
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

function bindEvents() {
  refs.btnCa?.addEventListener('click', () => applyLanguage('ca'));
  refs.btnEs?.addEventListener('click', () => applyLanguage('es'));
  refs.btnTheme?.addEventListener('click', () => {
    state.theme = state.theme === 'dark' ? 'light' : 'dark';
    savePref('rsc-theme', state.theme);
    applyTheme();
  });
  refs.regionSelect?.addEventListener('change', () => {
    state.selectedRegion = refs.regionSelect.value;
    populateLocationSelect();
  });
  refs.locationSelect?.addEventListener('change', () => {
    const id = refs.locationSelect.value;
    if (!id) return;
    const item = state.locations.find((entry) => entry.id === id);
    if (!item) return;
    state.selectedLocationId = id;
    void loadRadiografia(item.location.lat, item.location.lng);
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
void loadLocations();
void loadRadiografia(DEFAULT_POINT.lat, DEFAULT_POINT.lng);
