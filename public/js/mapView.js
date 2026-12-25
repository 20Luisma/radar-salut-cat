import { t } from './i18n.js';

const CATEGORY_COLORS = {
  cap: '#0d9488',
  cuap: '#d97706',
  hospital: '#b91c1c',
  sociosanitari: '#64748b',
  salut_mental: '#7c3aed',
  cas: '#475569',
  altre: '#64748b'
};

function buildPopupNode(title, lines) {
  const wrap = document.createElement('div');
  const strong = document.createElement('strong');
  strong.textContent = title;
  wrap.appendChild(strong);
  for (const line of lines) {
    if (!line) continue;
    const p = document.createElement('div');
    p.textContent = line;
    wrap.appendChild(p);
  }
  return wrap;
}

function formatDistance(meters) {
  return meters >= 1000 ? `${(meters / 1000).toFixed(2)} km` : `${meters} m`;
}

/** Interactive Leaflet map controller backed strictly by local assets and OSM tiles. */
export class HealthMapView {
  constructor(containerId, onSelectPoint) {
    const L = window.L;
    this.L = L || null;
    this.map = null;
    if (!this.L) return;

    this.map = this.L.map(containerId).setView([41.3888, 2.1618], 13);
    this.L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap contributors'
    }).addTo(this.map);

    this.absLayer = this.L.layerGroup().addTo(this.map);
    this.radiusLayer = this.L.layerGroup().addTo(this.map);
    this.queryMarkerLayer = this.L.layerGroup().addTo(this.map);
    this.groups = {
      cap: this.L.layerGroup().addTo(this.map),
      cuap: this.L.layerGroup().addTo(this.map),
      hospital: this.L.layerGroup().addTo(this.map),
      other: this.L.layerGroup().addTo(this.map),
      dea: this.L.layerGroup().addTo(this.map)
    };

    this.map.on('click', (event) => {
      if (event && event.latlng) {
        onSelectPoint(event.latlng.lat, event.latlng.lng);
      }
    });
  }

  /** Renders a radiografia report onto the map without any HTML string interpolation. */
  renderReport(report, lang, visibility) {
    if (!this.map || !this.L) return;
    this.absLayer.clearLayers();
    this.radiusLayer.clearLayers();
    this.queryMarkerLayer.clearLayers();
    for (const group of Object.values(this.groups)) {
      group.clearLayers();
    }

    if (report.abs && report.abs.geometry) {
      this.L.geoJSON(report.abs.geometry, {
        style: {
          color: '#0d5c63',
          weight: 2,
          fillColor: '#0d9488',
          fillOpacity: 0.1
        }
      }).addTo(this.absLayer);
    }

    const center = [report.query.lat, report.query.lng];
    const circle = this.L.circle(center, {
      radius: report.query.radiusMeters,
      color: '#0d5c63',
      weight: 1.5,
      dashArray: '6 4',
      fillOpacity: 0.04
    }).addTo(this.radiusLayer);

    this.L.circleMarker(center, {
      radius: 7,
      color: '#0f172a',
      weight: 2,
      fillColor: '#ffffff',
      fillOpacity: 1
    }).addTo(this.queryMarkerLayer);

    for (const facility of report.facilities.items) {
      const color = CATEGORY_COLORS[facility.category] || CATEGORY_COLORS.altre;
      const targetGroup =
        facility.category === 'cap'
          ? this.groups.cap
          : facility.category === 'cuap'
            ? this.groups.cuap
            : facility.category === 'hospital'
              ? this.groups.hospital
              : this.groups.other;

      this.L.circleMarker([facility.location.lat, facility.location.lng], {
        radius: facility.category === 'hospital' ? 9 : 7,
        color: '#ffffff',
        weight: 2,
        fillColor: color,
        fillOpacity: 0.92
      })
        .bindPopup(
          buildPopupNode(facility.name, [
            `${t(lang, `cat_${facility.category}`)} · ${formatDistance(facility.distanceMeters)}`,
            facility.address,
            facility.schedule
          ])
        )
        .addTo(targetGroup);
    }

    for (const device of report.dea.items) {
      this.L.circleMarker([device.location.lat, device.location.lng], {
        radius: 5,
        color: '#ffffff',
        weight: 1.5,
        fillColor: '#2563eb',
        fillOpacity: 0.88
      })
        .bindPopup(
          buildPopupNode(device.centerName, [
            `DEA · ${formatDistance(device.distanceMeters)}`,
            device.physicalSpace || t(lang, 'deaSpaceFallback'),
            device.address
          ])
        )
        .addTo(this.groups.dea);
    }

    this.setLayerVisibility(visibility);
    const bounds = circle.getBounds();
    if (bounds && bounds.isValid()) {
      this.map.fitBounds(bounds, { padding: [20, 20], maxZoom: 15 });
    }
  }

  /** Toggles layer visibility based on the accessible layer filter checkboxes. */
  setLayerVisibility(visibility) {
    if (!this.map) return;
    const mapping = [
      ['cap', this.groups.cap],
      ['cuap', this.groups.cuap],
      ['hospital', this.groups.hospital],
      ['dea', this.groups.dea]
    ];
    for (const [key, layer] of mapping) {
      const visible = Boolean(visibility[key]);
      if (visible && !this.map.hasLayer(layer)) layer.addTo(this.map);
      if (!visible && this.map.hasLayer(layer)) this.map.removeLayer(layer);
    }
  }
}
