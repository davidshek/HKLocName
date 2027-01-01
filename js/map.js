/* ==========================================================================
   map.js — Leaflet controller, LandsD tiles, 14 Historical HK Maps & Overlays
   ========================================================================== */

import {
  LANDSD_CLASSES,
  escapeHtml,
  formatDistance,
  hasPlaceContent,
  haversineMeters,
  labelForGeoType
} from './geo-utils.js';
import { HISTORICAL_MAPS, LAND_USE_MAPS, OVERLAY_CATALOG } from './packs.js';

const HK_CENTER = [22.3193, 114.1694];
const HK_BOUNDS = [
  [22.14, 113.82],
  [22.58, 114.46]
];

const LANDSD_BASEMAP_URL = 'https://mapapi.hkmapservice.gov.hk/gs/api/v1.0.0/xyz/basemap/WGS84/{z}/{x}/{y}.png';
const LANDSD_IMAGERY_URL = 'https://mapapi.hkmapservice.gov.hk/gs/api/v1.0.0/xyz/imagery/WGS84/{z}/{x}/{y}.png';
const LANDSD_LABEL_TC_URL = 'https://mapapi.hkmapservice.gov.hk/gs/api/v1.0.0/xyz/label/hk/tc/WGS84/{z}/{x}/{y}.png';
const OSM_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';

const FACILITY_META = {
  post: { overlayKey: 'fac_post', label: '遠足徑標距柱', color: '#D97706' },
  water: { overlayKey: 'fac_water', label: '郊野公園加水站', color: '#0284C7' },
  toilet: { overlayKey: 'fac_toilet', label: '郊野公園洗手間', color: '#475569' },
  shelter: { overlayKey: 'fac_shelter', label: '涼亭／避雨亭', color: '#65A30D' },
  kiosk: { overlayKey: 'fac_kiosk', label: '小食亭', color: '#EA580C' },
  bbq: { overlayKey: 'fac_bbq', label: '燒烤場地', color: '#DC2626' },
  visitor: { overlayKey: 'fac_visitor', label: '郊野公園遊客中心', color: '#0F766E' }
};

function createHistoricalExportLayer(datasetId, opacity = 0.72) {
  const L = window.L;
  const HistLayer = L.GridLayer.extend({
    createTile(coords) {
      const tile = document.createElement('img');
      tile.alt = '';
      tile.crossOrigin = 'anonymous';
      const tileSize = this.getTileSize();
      const nwPoint = coords.scaleBy(tileSize);
      const sePoint = nwPoint.add(tileSize);
      const nw = this._map.unproject(nwPoint, coords.z);
      const se = this._map.unproject(sePoint, coords.z);
      const bbox = `${nw.lng.toFixed(6)},${se.lat.toFixed(6)},${se.lng.toFixed(6)},${nw.lat.toFixed(6)}`;
      tile.src =
        `https://portal.csdi.gov.hk/server/rest/services/common/${datasetId}/MapServer/export` +
        `?bbox=${bbox}&bboxSR=4326&imageSR=3857&size=${tileSize.x},${tileSize.y}&format=png32&transparent=true&f=image`;
      return tile;
    }
  });
  return new HistLayer({
    opacity,
    maxNativeZoom: 19,
    maxZoom: 22,
    minZoom: 11,
    zIndex: 250
  });
}

function createLandUseWmsLayer(datasetId, layerName, opacity = 0.62) {
  const L = window.L;
  const WmsLayer = L.GridLayer.extend({
    createTile(coords) {
      const tile = document.createElement('img');
      tile.alt = '';
      tile.setAttribute('role', 'presentation');
      const tileSize = this.getTileSize();
      const nwPoint = coords.scaleBy(tileSize);
      const sePoint = nwPoint.add(tileSize);
      const nw = this._map.unproject(nwPoint, coords.z);
      const se = this._map.unproject(sePoint, coords.z);
      const bbox = `${nw.lng.toFixed(6)},${se.lat.toFixed(6)},${se.lng.toFixed(6)},${nw.lat.toFixed(6)}`;
      tile.src =
        `https://portal.csdi.gov.hk/server/services/common/${datasetId}/MapServer/WMSServer` +
        `?service=WMS&version=1.1.1&request=GetMap&layers=${encodeURIComponent(layerName)}` +
        `&styles=&srs=EPSG:4326&bbox=${bbox}&width=${tileSize.x}&height=${tileSize.y}&format=image/png&transparent=true`;
      return tile;
    }
  });
  return new WmsLayer({
    opacity,
    maxNativeZoom: 18,
    maxZoom: 22,
    minZoom: 10,
    zIndex: 245,
    attribution: 'Land Utilization &copy; Planning Department (CSDI)'
  });
}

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
    this.userCoords = null;
    this.pickMode = false;

    // Historical HK map & PlanD Land Utilization dynamic overlays (0 KB static footprint)
    this.historicalLayer = null;
    this.historicalMapId = '';
    this.historicalOpacity = 0.72;
    this.landUseLayer = null;
    this.landUseId = '';
    this.landUseOpacity = 0.62;

    // On-demand Canvas & Vector layers
    this.canvasRenderer = window.L.canvas({ padding: 0.4 });
    this.gazetteerLayer = window.L.layerGroup();
    this.overlayVectorLayer = window.L.layerGroup();
    this.overlayPointsLayer = window.L.layerGroup();
    this.overpassLayer = window.L.layerGroup();

    this.emptyGazetteerPlaces = [];
    this.showEmptyGazetteer = false;
    this.enabledGeoClasses = new Set(['Settlement', 'Topographic', 'Hydrographic']);
    this.activeOverlays = new Set();
    this.packManager = null;
    this.recordsMap = new Map();
    this.photoPlaceIds = new Set();
    this.focusPlaceMarker = null;

    this.map = window.L.map(containerEl, {
      center: HK_CENTER,
      zoom: 12,
      minZoom: 10,
      maxZoom: 22,
      zoomControl: false,
      maxBounds: [
        [22.05, 113.70],
        [22.68, 114.56]
      ],
      maxBoundsViscosity: 0.7
    });

    this.setLayer('archival');
    this.overlayVectorLayer.addTo(this.map);
    this.gazetteerLayer.addTo(this.map);
    this.overlayPointsLayer.addTo(this.map);
    this.overpassLayer.addTo(this.map);

    this.map.on('click', (evt) => {
      if (this.pickMode && this.onPickCoord) {
        const { lat, lng } = evt.latlng;
        this.setPickMode(false);
        this.onPickCoord(Number(lat.toFixed(5)), Number(lng.toFixed(5)));
      }
    });

    this.map.on('moveend zoomend', () => {
      if (this.showEmptyGazetteer) {
        this.renderViewportGazetteer();
      }
      if (this.activeOverlays.size > 0) {
        this.renderViewportOverlayPoints();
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
        maxNativeZoom: 19,
        maxZoom: 22,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors'
      }).addTo(this.map);
      return;
    }

    const baseUrl = layerKey === 'imagery' ? LANDSD_IMAGERY_URL : LANDSD_BASEMAP_URL;
    const credit =
      layerKey === 'imagery'
        ? 'Aerial Photograph from <a href="https://portal.csdi.gov.hk/" target="_blank" rel="noopener">Lands Department (CSDI)</a>'
        : 'Map from <a href="https://portal.csdi.gov.hk/" target="_blank" rel="noopener">Lands Department (CSDI)</a>';

    const baseTile = L.tileLayer(baseUrl, { minZoom: 10, maxNativeZoom: 20, maxZoom: 22, attribution: credit });
    const labelTile = L.tileLayer(LANDSD_LABEL_TC_URL, { minZoom: 10, maxNativeZoom: 20, maxZoom: 22, pane: 'overlayPane' });
    this.baseGroup = L.layerGroup([baseTile, labelTile]).addTo(this.map);
  }

  setHistoricalMap(mapId, opacity = this.historicalOpacity, flyTo = false) {
    this.historicalMapId = mapId || '';
    this.historicalOpacity = opacity;
    if (this.historicalLayer) {
      this.map.removeLayer(this.historicalLayer);
      this.historicalLayer = null;
    }
    if (!this.historicalMapId) return;

    this.historicalLayer = createHistoricalExportLayer(this.historicalMapId, this.historicalOpacity);
    this.historicalLayer.addTo(this.map);

    if (flyTo) {
      const meta = HISTORICAL_MAPS.find((m) => m.id === this.historicalMapId);
      if (meta?.center) {
        this.map.flyTo([meta.center[0], meta.center[1]], meta.center[2], { duration: 0.7 });
      }
    }
  }

  setHistoricalOpacity(opacity) {
    this.historicalOpacity = opacity;
    if (this.historicalLayer) {
      this.historicalLayer.setOpacity(opacity);
    }
  }

  setLandUseMap(datasetId, opacity = this.landUseOpacity) {
    this.landUseId = datasetId || '';
    this.landUseOpacity = opacity;
    if (this.landUseLayer) {
      this.map.removeLayer(this.landUseLayer);
      this.landUseLayer = null;
    }
    if (!this.landUseId) return;
    const meta = LAND_USE_MAPS.find((m) => m.id === this.landUseId);
    if (!meta) return;
    this.landUseLayer = createLandUseWmsLayer(meta.id, meta.layer, this.landUseOpacity);
    this.landUseLayer.addTo(this.map);
  }

  setLandUseOpacity(opacity) {
    this.landUseOpacity = opacity;
    if (this.landUseLayer) {
      this.landUseLayer.setOpacity(opacity);
    }
  }

  renderPins(allPlaces, recordsMap, photoPlaceIds) {
    this.recordsMap = recordsMap;
    this.photoPlaceIds = photoPlaceIds;

    const L = window.L;
    for (const marker of this.markers.values()) {
      this.map.removeLayer(marker);
    }
    this.markers.clear();

    const contentPlaces = [];
    const emptyGazetteer = [];

    for (const place of allPlaces) {
      const rec = recordsMap.get(place.id);
      if (hasPlaceContent(place, rec, photoPlaceIds)) {
        contentPlaces.push(place);
      } else if (place.tier === 'gazetteer') {
        emptyGazetteer.push(place);
      }
    }

    this.emptyGazetteerPlaces = emptyGazetteer;

    for (const place of contentPlaces) {
      const rec = recordsMap.get(place.id);
      const stateClass = place.isCustom
        ? 'custom'
        : rec?.explored
          ? 'explored'
          : place.tier === 'gazetteer'
            ? 'gazetteer-active'
            : place.tier !== 'curated'
              ? 'overlay-saved'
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

    this.renderViewportGazetteer();
  }

  setGazetteerOptions({ showEmpty, enabledClasses }) {
    if (typeof showEmpty === 'boolean') this.showEmptyGazetteer = showEmpty;
    if (enabledClasses) this.enabledGeoClasses = new Set(enabledClasses);
    this.renderViewportGazetteer();
  }

  renderViewportGazetteer() {
    this.gazetteerLayer.clearLayers();
    if (!this.showEmptyGazetteer || this.emptyGazetteerPlaces.length === 0) return;

    const L = window.L;
    const bounds = this.map.getBounds().pad(0.15);
    const zoom = this.map.getZoom();
    const radius = zoom >= 19 ? 7.5 : zoom >= 15 ? 6 : zoom >= 13 ? 5 : 3.5;

    for (const place of this.emptyGazetteerPlaces) {
      if (!this.enabledGeoClasses.has(place.place_class)) continue;
      if (!bounds.contains([place.lat, place.lng])) continue;

      const meta = LANDSD_CLASSES[place.place_class] || { color: '#535A55' };
      const dot = L.circleMarker([place.lat, place.lng], {
        renderer: this.canvasRenderer,
        radius,
        color: '#FDFBF6',
        weight: 1.2,
        fillColor: meta.color,
        fillOpacity: 0.78
      });

      dot.bindTooltip(`${place.name_zh}（${labelForGeoType(place.place_type)}）`, {
        direction: 'top',
        offset: [0, -4]
      });

      dot.on('click', () => {
        if (this.pickMode) return;
        this.onSelectPlace(place.id);
      });

      dot.addTo(this.gazetteerLayer);
    }
  }

  renderOverlays(activeOverlayKeys, packManager) {
    this.activeOverlays = new Set(activeOverlayKeys);
    this.packManager = packManager;
    this.renderOverlayVectors();
    this.renderViewportOverlayPoints();
  }

  renderOverlayVectors() {
    this.overlayVectorLayer.clearLayers();
    if (!this.packManager || this.activeOverlays.size === 0) return;
    const L = window.L;

    // 1. Heritage Trails Polylines
    if (this.activeOverlays.has('heritage_trails')) {
      const pack = this.packManager.getRawPack('heritage_monuments');
      for (const item of pack?.trail_lines || []) {
        for (const seg of item.lines || []) {
          L.polyline(seg, {
            renderer: this.canvasRenderer,
            color: '#C8553D',
            weight: 3,
            dashArray: '6 4',
            opacity: 0.85
          })
            .bindPopup(`<strong>${escapeHtml(item.trail_zh)}</strong><br/><small>發展局古物古蹟辦事處文物徑</small>`)
            .addTo(this.overlayVectorLayer);
        }
      }
    }

    // 2. Rural Village & Historical District Boundaries
    if (this.activeOverlays.has('villages') || this.activeOverlays.has('hist_districts')) {
      const pack = this.packManager.getRawPack('boundaries_rural');
      if (this.activeOverlays.has('villages')) {
        for (const v of pack?.villages || []) {
          for (const ring of v.rings || []) {
            L.polygon(ring, {
              renderer: this.canvasRenderer,
              color: '#6E5A3E',
              weight: 1.4,
              fillColor: '#A68A64',
              fillOpacity: 0.14
            })
              .bindPopup(
                `<strong>${escapeHtml(v.name_zh)}</strong><br/><small>${escapeHtml(v.district)} · ${escapeHtml(v.rcom_zh || '現有鄉村／墟鎮分界')}</small>`
              )
              .addTo(this.overlayVectorLayer);
          }
        }
      }
      if (this.activeOverlays.has('hist_districts')) {
        for (const d of pack?.historical_districts || []) {
          for (const ring of d.rings || []) {
            L.polygon(ring, {
              renderer: this.canvasRenderer,
              color: '#5A4A6F',
              weight: 1.8,
              dashArray: '5 4',
              fillOpacity: 0.04
            })
              .bindPopup(`<strong>${escapeHtml(d.name_zh)}</strong><br/><small>${escapeHtml(d.era_label)}</small>`)
              .addTo(this.overlayVectorLayer);
          }
        }
      }
    }

    // 3. Hiking Trails, Geopark Routes, Country Parks & Closed Trails
    if (
      this.activeOverlays.has('hiking_trails') ||
      this.activeOverlays.has('geopark') ||
      this.activeOverlays.has('country_parks') ||
      this.activeOverlays.has('closed_trails')
    ) {
      const pack = this.packManager.getRawPack('hiking_trails');

      if (this.activeOverlays.has('country_parks')) {
        for (const cp of pack?.country_parks || []) {
          if (cp.rings?.length) {
            for (const ring of cp.rings) {
              L.polygon(ring, {
                renderer: this.canvasRenderer,
                color: '#2D8A56',
                weight: 1.5,
                fillColor: '#2D8A56',
                fillOpacity: 0.09
              })
                .bindPopup(`<strong>${escapeHtml(cp.name_zh)}</strong><br/><small>${escapeHtml(cp.name_en || '郊野公園')}</small>`)
                .addTo(this.overlayVectorLayer);
            }
          } else if (cp.lat && cp.lng) {
            L.circleMarker([cp.lat, cp.lng], {
              renderer: this.canvasRenderer,
              radius: 7,
              color: '#FDFBF6',
              weight: 1.5,
              fillColor: '#2D8A56',
              fillOpacity: 0.85
            })
              .bindPopup(`<strong>${escapeHtml(cp.name_zh)}</strong><br/><small>${escapeHtml(cp.name_en || '漁農自然護理署郊野公園')}</small>`)
              .addTo(this.overlayVectorLayer);
          }
        }
      }

      if (this.activeOverlays.has('hiking_trails')) {
        for (const t of pack?.trails || []) {
          for (const seg of t.lines || []) {
            const poly = L.polyline(seg, {
              renderer: this.canvasRenderer,
              color: '#1E7A46',
              weight: 3,
              opacity: 0.85
            }).addTo(this.overlayVectorLayer);
            poly.bindTooltip(`${t.name_zh}${t.section ? ` 第${t.section}段` : ''}`, { sticky: true });
            poly.on('click', () => {
              if (this.pickMode) return;
              this.onSelectPlace(t.id);
            });
          }
        }
      }

      if (this.activeOverlays.has('geopark')) {
        for (const g of pack?.geopark || []) {
          for (const seg of g.lines || []) {
            const poly = L.polyline(seg, {
              renderer: this.canvasRenderer,
              color: '#B86B11',
              weight: 3.5,
              dashArray: '8 4',
              opacity: 0.9
            }).addTo(this.overlayVectorLayer);
            poly.bindTooltip(g.name_zh, { sticky: true });
            poly.on('click', () => {
              if (this.pickMode) return;
              this.onSelectPlace(g.id);
            });
          }
        }
      }

      if (this.activeOverlays.has('closed_trails')) {
        const closedList = this.packManager.liveClosedTrails || pack?.closed_trails || [];
        const isLive = Boolean(this.packManager.liveClosedTrails);
        for (const c of closedList) {
          const popupHtml = `<strong>⚠ ${escapeHtml(c.name_zh)}</strong><br/><small>${escapeHtml(c.reason_zh || '封閉山徑警示')}</small><br/><small>${isLive ? '漁護署即時資料' : '離線快取快照'}</small>`;
          if (c.lines?.length) {
            for (const seg of c.lines) {
              L.polyline(seg, {
                renderer: this.canvasRenderer,
                color: '#D90429',
                weight: 4.5,
                dashArray: '6 6',
                opacity: 0.95
              })
                .bindPopup(popupHtml)
                .addTo(this.overlayVectorLayer);
            }
          } else if (c.lat && c.lng) {
            L.circleMarker([c.lat, c.lng], {
              renderer: this.canvasRenderer,
              radius: 7,
              color: '#FFFFFF',
              weight: 2,
              fillColor: '#D90429',
              fillOpacity: 0.95
            })
              .bindPopup(popupHtml)
              .addTo(this.overlayVectorLayer);
          }
        }
      }
    }
  }

  renderViewportOverlayPoints() {
    this.overlayPointsLayer.clearLayers();
    if (!this.packManager || this.activeOverlays.size === 0) return;

    const L = window.L;
    const bounds = this.map.getBounds().pad(0.15);
    const zoom = this.map.getZoom();
    const radius = zoom >= 19 ? 7.5 : zoom >= 15 ? 6.5 : zoom >= 13 ? 5 : 4;

    // 1. Exploration point layers from loaded packs (excluding trails which already render as polylines)
    for (const item of this.packManager.getAllLoadedExplorationItems()) {
      if (!item.overlayKey || item.overlayKey === 'hiking_trails' || item.overlayKey === 'geopark') continue;
      if (!this.activeOverlays.has(item.overlayKey)) continue;
      if (this.markers.has(item.id)) continue; // Already shown as a prominent user-content pin!
      if (!bounds.contains([item.lat, item.lng])) continue;

      const meta = OVERLAY_CATALOG[item.overlayKey] || { color: '#235B59', label: '' };
      const dot = L.circleMarker([item.lat, item.lng], {
        renderer: this.canvasRenderer,
        radius,
        color: '#FDFBF6',
        weight: 1.3,
        fillColor: meta.color,
        fillOpacity: 0.88
      });

      const tipText =
        item.overlayKey === 'trig_stations' && item.hkpd_m != null
          ? `${item.name_zh}（${item.hkpd_m}m · 三角網測站）`
          : `${item.name_zh}（${meta.label}）`;
      dot.bindTooltip(tipText, { direction: 'top', offset: [0, -4] });
      dot.on('click', () => {
        if (this.pickMode) return;
        this.onSelectPlace(item.id);
      });
      dot.addTo(this.overlayPointsLayer);
    }

    // 2. Hiking utility facility points (lightweight map popups with GPS distance)
    const facPack = this.packManager.getRawPack('hiking_facilities');
    if (facPack?.entries?.length) {
      for (const row of facPack.entries) {
        const [kind, nameZh, parkZh, extra, lat, lng] = row;
        const meta = FACILITY_META[kind];
        if (!meta || !this.activeOverlays.has(meta.overlayKey)) continue;
        if (!bounds.contains([lat, lng])) continue;

        const dot = L.circleMarker([lat, lng], {
          renderer: this.canvasRenderer,
          radius: kind === 'post' ? Math.max(3, radius - 1.5) : radius,
          color: '#FFFFFF',
          weight: 1.2,
          fillColor: meta.color,
          fillOpacity: 0.86
        });

        dot.on('click', () => {
          if (this.pickMode) return;
          const distStr = this.userCoords
            ? `<br/><small>距目前位置：<strong>${escapeHtml(formatDistance(haversineMeters(this.userCoords.lat, this.userCoords.lng, lat, lng)))}</strong></small>`
            : '';
          const html = `
            <strong>${escapeHtml(nameZh || meta.label)}</strong>
            <br/><small>${escapeHtml(meta.label)}${parkZh ? ` · ${escapeHtml(parkZh)}` : ''}</small>
            ${extra ? `<br/><small>${escapeHtml(extra)}</small>` : ''}
            ${distStr}
          `;
          dot.bindPopup(html).openPopup();
        });

        dot.addTo(this.overlayPointsLayer);
      }
    }

    // 3. Multi-functional Smart Lampposts (lightweight urban positioning facility popup)
    if (this.activeOverlays.has('smart_lampposts')) {
      const urbanPack = this.packManager.getRawPack('urban_civic');
      for (const row of urbanPack?.lampposts || []) {
        const [lpNum, groundLvl, easting, northing, devices, lat, lng] = row;
        if (!bounds.contains([lat, lng])) continue;

        const dot = L.circleMarker([lat, lng], {
          renderer: this.canvasRenderer,
          radius: Math.max(3.5, radius - 1),
          color: '#FFFFFF',
          weight: 1.2,
          fillColor: '#0284C7',
          fillOpacity: 0.88
        });

        dot.on('click', () => {
          if (this.pickMode) return;
          const distStr = this.userCoords
            ? `<br/><small>距目前位置：<strong>${escapeHtml(formatDistance(haversineMeters(this.userCoords.lat, this.userCoords.lng, lat, lng)))}</strong></small>`
            : '';
          const html = `
            <strong>多功能智慧燈柱 #${escapeHtml(lpNum)}</strong>
            <br/><small>地政總署智慧燈柱定位裝置${groundLvl != null ? ` · 地面標高 ${groundLvl} m` : ''}</small>
            ${devices ? `<br/><small>附設設備：${escapeHtml(devices)}</small>` : ''}
            <br/><small>HK80：E ${easting ?? '—'}, N ${northing ?? '—'}</small>
            ${distStr}
          `;
          dot.bindPopup(html).openPopup();
        });

        dot.addTo(this.overlayPointsLayer);
      }
    }
  }

  setOverpassResults(items, { onAdopt } = {}) {
    this.overpassLayer.clearLayers();
    if (!items || !items.length) return;
    const L = window.L;
    const coords = [];

    for (const item of items) {
      coords.push([item.lat, item.lng]);
      const dot = L.circleMarker([item.lat, item.lng], {
        renderer: this.canvasRenderer,
        radius: 6,
        color: '#FFFFFF',
        weight: 1.6,
        fillColor: '#7C3AED',
        fillOpacity: 0.9
      });

      dot.bindTooltip(item.name_zh, { direction: 'top', offset: [0, -4] });
      dot.on('click', () => {
        if (this.pickMode) return;
        const wrap = document.createElement('div');
        wrap.innerHTML = `
          <strong>${escapeHtml(item.name_zh)}</strong>
          ${item.name_en ? `<br/><small>${escapeHtml(item.name_en)}</small>` : ''}
          ${item.aliases?.length ? `<br/><small>別稱：${escapeHtml(item.aliases.join('、'))}</small>` : ''}
          ${item.tagsSummary ? `<br/><small>${escapeHtml(item.tagsSummary)}</small>` : ''}
          <br/><small><a href="${escapeHtml(item.osmUrl)}" target="_blank" rel="noopener noreferrer">OSM 原址 ↗</a> · © OpenStreetMap (ODbL)</small>
        `;
        if (onAdopt) {
          const btnWrap = document.createElement('div');
          btnWrap.style.marginTop = '6px';
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'btn-primary btn-sm';
          btn.textContent = '＋ 收錄進《港名誌》';
          btn.addEventListener('click', () => {
            dot.closePopup();
            onAdopt(item);
          });
          btnWrap.appendChild(btn);
          wrap.appendChild(btnWrap);
        }
        dot.bindPopup(wrap).openPopup();
      });
      dot.addTo(this.overpassLayer);
    }

    if (coords.length === 1) {
      this.map.flyTo(coords[0], 15, { duration: 0.6 });
    } else if (coords.length > 1) {
      this.map.fitBounds(L.latLngBounds(coords), { padding: [36, 36], maxZoom: 15 });
    }
  }

  clearOverpassResults() {
    this.overpassLayer.clearLayers();
  }

  flyToCoord(lat, lng, label = '', zoom = 17) {
    if (this.focusPlaceMarker) {
      this.map.removeLayer(this.focusPlaceMarker);
      this.focusPlaceMarker = null;
    }
    const L = window.L;
    const icon = L.divIcon({
      className: 'hk-pin-wrapper',
      html: `
        <div class="hk-pin overpass-focus">
          <div class="hk-pin-dot"></div>
          <span class="hk-pin-label">${escapeHtml(label || 'OSM 定位')}</span>
        </div>
      `,
      iconSize: [0, 0],
      iconAnchor: [0, 0]
    });
    this.focusPlaceMarker = L.marker([lat, lng], { icon, title: label }).addTo(this.map);
    this.map.flyTo([lat, lng], zoom, { duration: 0.65 });
  }

  updateUserLocation(lat, lng, accuracy = 40, panTo = false) {
    this.userCoords = { lat, lng, accuracy };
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

  flyToPlace(place, zoom = 17) {
    if (this.focusPlaceMarker) {
      this.map.removeLayer(this.focusPlaceMarker);
      this.focusPlaceMarker = null;
    }
    if (!this.markers.has(place.id)) {
      const L = window.L;
      const shortName = place.name_zh.replace(/（.*）/, '');
      const icon = L.divIcon({
        className: 'hk-pin-wrapper',
        html: `
          <div class="hk-pin gazetteer-focus">
            <div class="hk-pin-dot"></div>
            <span class="hk-pin-label">${escapeHtml(shortName)}</span>
          </div>
        `,
        iconSize: [0, 0],
        iconAnchor: [0, 0]
      });
      this.focusPlaceMarker = L.marker([place.lat, place.lng], {
        icon,
        title: place.name_zh
      }).addTo(this.map);
      this.focusPlaceMarker.on('click', () => this.onSelectPlace(place.id));
    }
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
    this.map.invalidateSize({ animate: false });
    window.setTimeout(() => {
      this.map.invalidateSize({ animate: false });
    }, 180);
  }
}
