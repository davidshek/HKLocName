/* ==========================================================================
   map.js — Leaflet controller, Official HK LandsD CSDI tiles, GPS & Pins
   ========================================================================== */

import { escapeHtml } from './geo-utils.js';

const HK_CENTER = [22.3193, 114.1694];
const HK_BOUNDS = [
  [22.14, 113.82],
  [22.58, 114.46]
];

// Verified official HK Lands Department Map API (CSDI, new domain mapapi.hkmapservice.gov.hk)
const LANDSD_BASEMAP_URL = 'https://mapapi.hkmapservice.gov.hk/gs/api/v1.0.0/xyz/basemap/WGS84/{z}/{x}/{y}.png';
const LANDSD_IMAGERY_URL = 'https://mapapi.hkmapservice.gov.hk/gs/api/v1.0.0/xyz/imagery/WGS84/{z}/{x}/{y}.png';
const LANDSD_LABEL_TC_URL = 'https://mapapi.hkmapservice.gov.hk/gs/api/v1.0.0/xyz/label/hk/tc/WGS84/{z}/{x}/{y}.png';
const OSM_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';

export class HKMapController {
  constructor(containerEl, { onSelectPlace, onPickCoord }) {
    this.containerEl = containerEl;
    this.onSelectPlace = onSelectPlace;
    this.onPickCoord = onPickCoord;
    this.markers = new Map();
    this.activeLayerKey = 'archival';
    this.baseGroup = null;
    this.userMarker = null;
    this.userAccuracyCircle = null;
    this.pickMode = false;

    this.map = window.L.map(containerEl, {
      center: HK_CENTER,
      zoom: 12,
      minZoom: 10,
      maxZoom: 19,
      zoomControl: false,
      maxBounds: [
        [22.05, 113.70],
        [22.68, 114.56]
      ],
      maxBoundsViscosity: 0.7
    });

    this.setLayer('archival');

    this.map.on('click', (evt) => {
      if (this.pickMode && this.onPickCoord) {
        const { lat, lng } = evt.latlng;
        this.setPickMode(false);
        this.onPickCoord(Number(lat.toFixed(5)), Number(lng.toFixed(5)));
      }
    });
  }

  setLayer(layerKey) {
    this.activeLayerKey = layerKey;
    if (this.baseGroup) {
      this.map.removeLayer(this.baseGroup);
    }

    this.containerEl.classList.remove(
      'map-style-archival',
      'map-style-landsd',
      'map-style-imagery',
      'map-style-osm'
    );
    this.containerEl.classList.add(`map-style-${layerKey}`);

    const L = window.L;
    if (layerKey === 'osm') {
      this.baseGroup = L.tileLayer(OSM_URL, {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors'
      }).addTo(this.map);
      return;
    }

    const baseUrl = layerKey === 'imagery' ? LANDSD_IMAGERY_URL : LANDSD_BASEMAP_URL;
    const credit =
      layerKey === 'imagery'
        ? 'Aerial Photograph from <a href="https://portal.csdi.gov.hk/" target="_blank" rel="noopener">Lands Department (CSDI)</a>'
        : 'Map from <a href="https://portal.csdi.gov.hk/" target="_blank" rel="noopener">Lands Department (CSDI)</a>';

    const baseTile = L.tileLayer(baseUrl, {
      minZoom: 10,
      maxZoom: 19,
      attribution: credit
    });
    const labelTile = L.tileLayer(LANDSD_LABEL_TC_URL, {
      minZoom: 10,
      maxZoom: 19,
      pane: 'overlayPane'
    });

    this.baseGroup = L.layerGroup([baseTile, labelTile]).addTo(this.map);
  }

  renderPins(places, recordsMap) {
    const L = window.L;
    for (const marker of this.markers.values()) {
      this.map.removeLayer(marker);
    }
    this.markers.clear();

    for (const place of places) {
      const rec = recordsMap.get(place.id);
      const stateClass = place.isCustom
        ? 'custom'
        : rec?.explored
          ? 'explored'
          : 'unexplored';

      const shortName = place.name_zh.replace(/（.*）/, '');
      const icon = L.divIcon({
        className: 'hk-pin-wrapper',
        html: `
          <div class="hk-pin ${stateClass}">
            <div class="hk-pin-dot"></div>
            <span class="hk-pin-label">${escapeHtml(shortName)}</span>
          </div>
        `,
        iconSize: [0, 0],
        iconAnchor: [0, 0]
      });

      const marker = L.marker([place.lat, place.lng], {
        icon,
        title: place.name_zh,
        keyboard: true
      }).addTo(this.map);

      marker.on('click', () => {
        if (this.pickMode) return;
        this.onSelectPlace(place.id);
      });

      this.markers.set(place.id, marker);
    }
  }

  updateUserLocation(lat, lng, accuracy = 40, panTo = false) {
    const L = window.L;
    if (!this.userMarker) {
      this.userAccuracyCircle = L.circle([lat, lng], {
        radius: Math.min(accuracy, 400),
        color: '#2563EB',
        fillColor: '#2563EB',
        fillOpacity: 0.14,
        weight: 1.5
      }).addTo(this.map);

      this.userMarker = L.circleMarker([lat, lng], {
        radius: 7,
        color: '#FFFFFF',
        weight: 2.5,
        fillColor: '#2563EB',
        fillOpacity: 1
      }).addTo(this.map);
    } else {
      this.userMarker.setLatLng([lat, lng]);
      this.userAccuracyCircle.setLatLng([lat, lng]);
      this.userAccuracyCircle.setRadius(Math.min(accuracy, 400));
    }

    if (panTo) {
      this.map.flyTo([lat, lng], Math.max(this.map.getZoom(), 14), { duration: 0.7 });
    }
  }

  flyToPlace(place, zoom = 15) {
    this.map.flyTo([place.lat, place.lng], zoom, { duration: 0.65 });
  }

  fitHongKong() {
    this.map.fitBounds(HK_BOUNDS, { padding: [24, 24] });
  }

  setPickMode(enabled) {
    this.pickMode = enabled;
    this.containerEl.style.cursor = enabled ? 'crosshair' : '';
  }

  invalidate() {
    // Micro-tick invalidate ensures Leaflet recalculates tap targets cleanly after iOS fullscreen/view transitions
    this.map.invalidateSize({ animate: false });
    window.setTimeout(() => {
      this.map.invalidateSize({ animate: false });
    }, 180);
  }
}
