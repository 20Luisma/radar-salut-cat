import { t } from './i18n.js';

const GROUP_PREFIX = 'group:';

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

function groupByMunicipality(items) {
  const map = new Map();
  for (const item of items) {
    const key = item.municipality || item.label;
    const list = map.get(key) ?? [];
    list.push(item);
    map.set(key, list);
  }
  const groups = Array.from(map.entries()).map(([municipality, entries]) => ({
    municipality,
    items: entries.slice().sort((a, b) => {
      const aName = a.neighborhood || a.label;
      const bName = b.neighborhood || b.label;
      return aName.localeCompare(bName, 'ca');
    })
  }));
  groups.sort((a, b) => a.municipality.localeCompare(b.municipality, 'ca'));
  return groups;
}

function buildNeighborhoodOptions(entries) {
  const counts = new Map();
  for (const item of entries) {
    const name = item.neighborhood || item.label;
    counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  return entries.map((item) => {
    const base = item.neighborhood || item.label;
    const duplicate = (counts.get(base) ?? 0) > 1 && item.absCode;
    return {
      value: item.id,
      label: duplicate ? `${base} (${item.absCode})` : base
    };
  });
}

/** Manages cascading Region -> Municipality -> conditional Neighborhood/CAP dropdowns. */
export class LocationControls {
  constructor({ regionSelect, locationSelect, neighborhoodField, neighborhoodSelect, getLang, onSelectLocation }) {
    this.regionSelect = regionSelect;
    this.locationSelect = locationSelect;
    this.neighborhoodField = neighborhoodField;
    this.neighborhoodSelect = neighborhoodSelect;
    this.getLang = getLang;
    this.onSelectLocation = onSelectLocation;
    this.locations = [];
    this.regions = [];
    this.groups = new Map();
    this.loaded = false;
    this.selectedRegion = '';
    this.selectedGroupKey = '';
    this.selectedLocationId = '';
    this.bindEvents();
  }

  setData(locations, regions) {
    this.locations = Array.isArray(locations) ? locations : [];
    this.regions = Array.isArray(regions) ? regions : [];
    this.loaded = true;
    this.refresh();
  }

  refresh() {
    this.populateRegionSelect();
    this.populateLocationSelect();
  }

  bindEvents() {
    this.regionSelect?.addEventListener('change', () => {
      this.selectedRegion = this.regionSelect.value;
      this.populateLocationSelect();
    });

    this.locationSelect?.addEventListener('change', () => {
      const val = this.locationSelect.value;
      if (!val) {
        this.selectedGroupKey = '';
        this.selectedLocationId = '';
        this.hideNeighborhood();
        return;
      }
      if (val.startsWith(GROUP_PREFIX)) {
        const municipality = val.slice(GROUP_PREFIX.length);
        const entries = this.groups.get(municipality) ?? [];
        this.selectedGroupKey = municipality;
        this.showNeighborhood(entries, '');
        const first = entries[0];
        if (first) {
          this.selectedLocationId = first.id;
          if (this.neighborhoodSelect) this.neighborhoodSelect.value = first.id;
          this.onSelectLocation(first);
        }
        return;
      }
      const item = this.locations.find((entry) => entry.id === val);
      this.selectedGroupKey = '';
      this.hideNeighborhood();
      if (!item) return;
      this.selectedLocationId = item.id;
      this.onSelectLocation(item);
    });

    this.neighborhoodSelect?.addEventListener('change', () => {
      const id = this.neighborhoodSelect.value;
      if (!id) return;
      const item = this.locations.find((entry) => entry.id === id);
      if (!item) return;
      this.selectedLocationId = item.id;
      this.onSelectLocation(item);
    });
  }

  populateRegionSelect() {
    if (!this.regionSelect) return;
    const lang = this.getLang();
    clearSelect(this.regionSelect);
    addOption(this.regionSelect, '', t(lang, 'allRegions'));
    for (const region of this.regions) {
      addOption(this.regionSelect, region, region);
    }
    this.regionSelect.value = this.regions.includes(this.selectedRegion) ? this.selectedRegion : '';
  }

  populateLocationSelect() {
    if (!this.locationSelect) return;
    const lang = this.getLang();
    clearSelect(this.locationSelect);
    this.groups.clear();
    if (!this.loaded) {
      addOption(this.locationSelect, '', t(lang, 'loadingLocations'));
      this.hideNeighborhood();
      return;
    }

    addOption(this.locationSelect, '', t(lang, 'selectLocationPlaceholder'));
    const filtered = this.selectedRegion
      ? this.locations.filter((item) => item.region === this.selectedRegion)
      : this.locations;
    const grouped = groupByMunicipality(filtered);

    let desiredValue = '';
    for (const group of grouped) {
      this.groups.set(group.municipality, group.items);
      if (group.items.length === 1) {
        const only = group.items[0];
        addOption(this.locationSelect, only.id, only.label);
        if (only.id === this.selectedLocationId) desiredValue = only.id;
      } else {
        const value = `${GROUP_PREFIX}${group.municipality}`;
        addOption(this.locationSelect, value, group.municipality);
        if (
          group.municipality === this.selectedGroupKey ||
          group.items.some((entry) => entry.id === this.selectedLocationId)
        ) {
          desiredValue = value;
        }
      }
    }

    this.locationSelect.value = desiredValue;
    if (desiredValue.startsWith(GROUP_PREFIX)) {
      const key = desiredValue.slice(GROUP_PREFIX.length);
      this.selectedGroupKey = key;
      this.showNeighborhood(this.groups.get(key) ?? [], this.selectedLocationId);
    } else {
      this.selectedGroupKey = '';
      this.hideNeighborhood();
    }
  }

  showNeighborhood(entries, activeId) {
    if (!this.neighborhoodField || !this.neighborhoodSelect) return;
    const lang = this.getLang();
    clearSelect(this.neighborhoodSelect);
    addOption(this.neighborhoodSelect, '', t(lang, 'selectNeighborhoodPlaceholder'));
    const options = buildNeighborhoodOptions(entries);
    let hasActive = false;
    for (const opt of options) {
      addOption(this.neighborhoodSelect, opt.value, opt.label);
      if (opt.value === activeId) hasActive = true;
    }
    this.neighborhoodSelect.value = hasActive ? activeId : '';
    this.neighborhoodField.hidden = false;
  }

  hideNeighborhood() {
    if (!this.neighborhoodField || !this.neighborhoodSelect) return;
    this.neighborhoodField.hidden = true;
    clearSelect(this.neighborhoodSelect);
    addOption(this.neighborhoodSelect, '', t(this.getLang(), 'selectNeighborhoodPlaceholder'));
  }

  syncFromReport(report) {
    if (!this.loaded || !report?.abs || !this.locationSelect) return;
    const candidateId = `abs:${report.abs.code}`;
    const item = this.locations.find((entry) => entry.id === candidateId);
    if (!item) return;

    const groupEntries = this.groups.get(item.municipality || item.label);
    if (!groupEntries) return;

    this.selectedLocationId = candidateId;
    if (groupEntries.length === 1) {
      this.selectedGroupKey = '';
      this.locationSelect.value = candidateId;
      this.hideNeighborhood();
      return;
    }

    this.selectedGroupKey = item.municipality || item.label;
    this.locationSelect.value = `${GROUP_PREFIX}${this.selectedGroupKey}`;
    this.showNeighborhood(groupEntries, candidateId);
  }
}
