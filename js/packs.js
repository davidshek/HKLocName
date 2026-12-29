/* ==========================================================================
   packs.js — Lazy-Loaded Official Open Data Packs & 14 Historical HK Maps
   ========================================================================== */

import { regionForDistrict } from './geo-utils.js';

// All 14 verified official LandsD Historical Maps hosted on CSDI MapServer/export
export const HISTORICAL_MAPS = [
  { id: 'landsd_rcd_1631586233937_28500', year: 1889, title: '1889 香港維多利亞城地圖', center: [22.2815, 114.1585, 15] },
  { id: 'landsd_rcd_1637904048516_16940', year: 1892, title: '1892 九龍半島', center: [22.3090, 114.1720, 14] },
  { id: 'landsd_rcd_1637714431413_44900', year: 1897, title: '1897 香港維多利亞城', center: [22.2810, 114.1600, 15] },
  { id: 'landsd_rcd_1631607455226_33724', year: 1904, title: '1904 沙田', center: [22.3820, 114.1900, 14] },
  { id: 'landsd_rcd_1701766101132_85503', year: 1918, title: '1918 大澳', center: [22.2545, 113.8630, 15] },
  { id: 'landsd_rcd_1637745612893_20001', year: 1927, title: '1927 香港', center: [22.2820, 114.1650, 13] },
  { id: 'landsd_rcd_1671592552706_20818', year: 1938, title: '1938 中環', center: [22.2825, 114.1580, 16] },
  { id: 'landsd_rcd_1637714816051_3690', year: 1947, title: '1947 九龍半島', center: [22.3180, 114.1750, 14] },
  { id: 'landsd_rcd_1671592699338_98535', year: 1947, title: '1947 灣仔', center: [22.2775, 114.1745, 16] },
  { id: 'landsd_rcd_1701766176476_22300', year: 1954, title: '1954 鯉魚門－清水灣道', center: [22.3120, 114.2380, 14] },
  { id: 'landsd_rcd_1631606873256_5720', year: 1957, title: '1957 香港', center: [22.2850, 114.1700, 13] },
  { id: 'landsd_rcd_1637725931770_89458', year: 1958, title: '1958 荃灣', center: [22.3710, 114.1150, 15] },
  { id: 'landsd_rcd_1637714941785_21307', year: 1963, title: '1963 九龍半島', center: [22.3190, 114.1760, 14] },
  { id: 'landsd_rcd_1637904247958_86034', year: 1970, title: '1970 九龍半島', center: [22.3200, 114.1780, 14] }
];

// All 8 live-verified Planning Department 10m Land Utilization Raster Grids (2018–2025) via CSDI WMSServer
export const LAND_USE_MAPS = [
  { id: 'pland_rcd_1754559265139_25057', year: 2025, layer: 'BLU', title: '2025 全港土地用途網格（最新）' },
  { id: 'pland_rcd_1725865972233_20687', year: 2024, layer: 'BLU', title: '2024 全港土地用途網格' },
  { id: 'pland_rcd_1696577406166_85973', year: 2023, layer: 'BLU', title: '2023 全港土地用途網格' },
  { id: 'pland_rcd_1665742315124_26227', year: 2022, layer: 'LUM_end2022', title: '2022 全港土地用途網格' },
  { id: 'pland_rcd_1634024370851_27769', year: 2021, layer: 'LUM_end2021', title: '2021 全港土地用途網格' },
  { id: 'pland_rcd_1634282545137_98227', year: 2020, layer: 'LUM_end2020', title: '2020 全港土地用途網格' },
  { id: 'pland_rcd_1634282086807_94936', year: 2019, layer: 'LUM_end2019', title: '2019 全港土地用途網格' },
  { id: 'pland_rcd_1634281791890_21963', year: 2018, layer: 'LUHK_end2018', title: '2018 全港土地用途網格' }
];

export const PACK_FILES = [
  'heritage_monuments',
  'heritage_graded',
  'heritage_trees',
  'boundaries_rural',
  'hiking_trails',
  'hiking_spots',
  'hiking_facilities',
  'osm_nature',
  'osm_historic',
  'geodetic_trig',
  'urban_civic'
];

export const OVERLAY_CATALOG = {
  // Heritage & Historical Boundaries
  monuments: { pack: 'heritage_monuments', label: '法定古蹟', color: '#9E2A2B', group: 'heritage', isExploration: true },
  heritage_trails: { pack: 'heritage_monuments', label: '古蹟辦文物徑', color: '#C8553D', group: 'heritage', isExploration: true },
  archaeological: { pack: 'heritage_monuments', label: '考古研究地點', color: '#7A4E2D', group: 'heritage', isExploration: true },
  sunyatsen: { pack: 'heritage_monuments', label: '孫中山史蹟徑', color: '#B5651D', group: 'heritage', isExploration: true },
  graded: { pack: 'heritage_graded', label: '已評級歷史建築', color: '#8C4A32', group: 'heritage', isExploration: true },
  ovt_trees: { pack: 'heritage_trees', label: '古樹名木及石牆樹', color: '#2F6F4E', group: 'heritage', isExploration: true },
  villages: { pack: 'boundaries_rural', label: '現有鄉村／墟鎮分界', color: '#6E5A3E', group: 'heritage', isExploration: false },
  hist_districts: { pack: 'boundaries_rural', label: '歷史地方行政區界', color: '#5A4A6F', group: 'heritage', isExploration: false },

  // Hiking Trails, Parks & Spots
  hiking_trails: { pack: 'hiking_trails', label: '郊野公園遠足徑', color: '#1E7A46', group: 'hiking', isExploration: true },
  geopark: { pack: 'hiking_trails', label: '香港地質公園路線', color: '#B86B11', group: 'hiking', isExploration: true },
  closed_trails: { pack: 'hiking_trails', label: '封閉山徑警示', color: '#D90429', group: 'hiking', isExploration: false },
  country_parks: { pack: 'hiking_trails', label: '郊野公園範圍', color: '#2D8A56', group: 'hiking', isExploration: false },
  cp_attractions: { pack: 'hiking_spots', label: '郊野公園景點', color: '#1D7874', group: 'hiking', isExploration: true },
  viewing_points: { pack: 'hiking_spots', label: '觀景台', color: '#2C7DA0', group: 'hiking', isExploration: true },
  campsites: { pack: 'hiking_spots', label: '露營場地', color: '#4F772D', group: 'hiking', isExploration: true },
  tree_walks: { pack: 'hiking_spots', label: '樹木研習徑解說牌', color: '#588157', group: 'hiking', isExploration: true },

  // Hiking Utility Facilities (lightweight map popups only)
  fac_post: { pack: 'hiking_facilities', label: '遠足徑標距柱', color: '#D97706', group: 'facility', isExploration: false },
  fac_water: { pack: 'hiking_facilities', label: '加水站（飲水機）', color: '#0284C7', group: 'facility', isExploration: false },
  fac_toilet: { pack: 'hiking_facilities', label: '郊野洗手間', color: '#475569', group: 'facility', isExploration: false },
  fac_shelter: { pack: 'hiking_facilities', label: '涼亭／避雨亭', color: '#65A30D', group: 'facility', isExploration: false },
  fac_kiosk: { pack: 'hiking_facilities', label: '小食亭', color: '#EA580C', group: 'facility', isExploration: false },
  fac_bbq: { pack: 'hiking_facilities', label: '燒烤場地', color: '#DC2626', group: 'facility', isExploration: false },
  fac_visitor: { pack: 'hiking_facilities', label: '郊野公園遊客中心', color: '#0F766E', group: 'facility', isExploration: false },

  // OpenStreetMap Hong Kong Natural & Folk Historic Packs (ODbL)
  osm_bay: { pack: 'osm_nature', label: 'OSM 海灣（民間＋官方）', color: '#0E7490', group: 'osm', isExploration: true },
  osm_peak: { pack: 'osm_nature', label: 'OSM 山峰（含行山俗稱）', color: '#5B6E2D', group: 'osm', isExploration: true },
  osm_cape: { pack: 'osm_nature', label: 'OSM 海角／咀', color: '#0F766E', group: 'osm', isExploration: true },
  osm_island: { pack: 'osm_nature', label: 'OSM 島嶼與礁洲', color: '#1D4ED8', group: 'osm', isExploration: true },
  osm_saddle: { pack: 'osm_nature', label: 'OSM 山坳', color: '#6D7F34', group: 'osm', isExploration: true },
  osm_rock: { pack: 'osm_nature', label: 'OSM 奇石與崖壁', color: '#78716C', group: 'osm', isExploration: true },
  osm_cave: { pack: 'osm_nature', label: 'OSM 洞穴', color: '#57534E', group: 'osm', isExploration: true },
  osm_waterfall: { pack: 'osm_nature', label: 'OSM 瀑布', color: '#0284C7', group: 'osm', isExploration: true },
  osm_beach: { pack: 'osm_nature', label: 'OSM 沙灘', color: '#D97706', group: 'osm', isExploration: true },
  osm_historic: { pack: 'osm_historic', label: 'OSM 民間歷史遺跡', color: '#9F1239', group: 'osm', isExploration: true },

  // LandsD Geodetic Trigonometric Stations & Urban Civic Spaces (v6)
  trig_stations: { pack: 'geodetic_trig', label: '三角網測站（標高柱）', color: '#E11D48', group: 'hiking', isExploration: true },
  public_open_space: { pack: 'urban_civic', label: '公眾休憩空間', color: '#15803D', group: 'urban', isExploration: true },
  smart_lampposts: { pack: 'urban_civic', label: '多功能智慧燈柱', color: '#0284C7', group: 'urban', isExploration: false }
};

export const SCENARIO_PRESETS = {
  places: {
    label: '地名考據（清淨）',
    showEmptyGazetteer: false,
    layers: []
  },
  heritage: {
    label: '古蹟文物',
    showEmptyGazetteer: false,
    layers: ['monuments', 'heritage_trails', 'archaeological', 'sunyatsen']
  },
  hiking: {
    label: '山野郊遊',
    showEmptyGazetteer: false,
    layers: ['hiking_trails', 'geopark', 'closed_trails', 'trig_stations', 'cp_attractions', 'viewing_points', 'campsites', 'fac_water', 'fac_shelter', 'fac_toilet']
  }
};

export const TIER_TO_PACK = {
  monument: 'heritage_monuments',
  heritage_trail: 'heritage_monuments',
  archaeological: 'heritage_monuments',
  sunyatsen: 'heritage_monuments',
  graded: 'heritage_graded',
  ovt_tree: 'heritage_trees',
  hiking_trail: 'hiking_trails',
  geopark: 'hiking_trails',
  cp_attraction: 'hiking_spots',
  viewing_point: 'hiking_spots',
  campsite: 'hiking_spots',
  tree_walk: 'hiking_spots',
  osm_bay: 'osm_nature',
  osm_peak: 'osm_nature',
  osm_cape: 'osm_nature',
  osm_island: 'osm_nature',
  osm_saddle: 'osm_nature',
  osm_rock: 'osm_nature',
  osm_cave: 'osm_nature',
  osm_waterfall: 'osm_nature',
  osm_beach: 'osm_nature',
  osm_historic: 'osm_historic',
  trig_station: 'geodetic_trig',
  public_open_space: 'urban_civic'
};

export class PackManager {
  constructor() {
    this.loadedPacks = new Map();
    this.loadingPromises = new Map();
    this.explorationItemsByPack = new Map();
    this.liveClosedTrails = null;
  }

  isLoaded(packKey) {
    return this.loadedPacks.has(packKey);
  }

  getRawPack(packKey) {
    return this.loadedPacks.get(packKey) || null;
  }

  getAllLoadedExplorationItems() {
    const out = [];
    for (const items of this.explorationItemsByPack.values()) {
      out.push(...items);
    }
    return out;
  }

  async loadPack(packKey) {
    if (this.loadedPacks.has(packKey)) {
      return this.loadedPacks.get(packKey);
    }
    if (this.loadingPromises.has(packKey)) {
      return this.loadingPromises.get(packKey);
    }

    const promise = fetch(`./data/packs/${packKey}.json`)
      .then((resp) => {
        if (!resp.ok) throw new Error(`無法載入分檔 ${packKey}.json (HTTP ${resp.status})`);
        return resp.json();
      })
      .then((data) => {
        this.loadedPacks.set(packKey, data);
        this.explorationItemsByPack.set(packKey, this.hydratePackExploration(packKey, data));
        this.loadingPromises.delete(packKey);
        return data;
      })
      .catch((err) => {
        this.loadingPromises.delete(packKey);
        throw err;
      });

    this.loadingPromises.set(packKey, promise);
    return promise;
  }

  async ensurePacksForLayers(layerKeys) {
    const needed = new Set();
    for (const key of layerKeys) {
      const meta = OVERLAY_CATALOG[key];
      if (meta && !this.loadedPacks.has(meta.pack)) {
        needed.add(meta.pack);
      }
    }
    if (needed.size === 0) return false;
    await Promise.all(Array.from(needed).map((pk) => this.loadPack(pk)));
    return true;
  }

  async refreshLiveClosedTrails() {
    const pack = this.loadedPacks.get('hiking_trails');
    const url = pack?.live_closed_trails_url;
    if (!url || !navigator.onLine) return null;
    try {
      const ctrl = new AbortController();
      const timer = window.setTimeout(() => ctrl.abort(), 7000);
      const resp = await fetch(url, { signal: ctrl.signal });
      window.clearTimeout(timer);
      if (!resp.ok) return null;
      const gj = await resp.json();
      const feats = gj.features || [];
      this.liveClosedTrails = feats.map((f, idx) => {
        const p = f.properties || {};
        const lines = [];
        const g = f.geometry;
        if (g?.type === 'LineString') {
          lines.push(g.coordinates.map((c) => [c[1], c[0]]));
        } else if (g?.type === 'MultiLineString') {
          for (const seg of g.coordinates || []) {
            lines.push(seg.map((c) => [c[1], c[0]]));
          }
        }
        return {
          id: `live-closed-${idx}`,
          name_zh: p.TRAIL_NAME_TC || p.NAME_TC || p.LOCATION_TC || p.TRAIL_NAME_EN || '封閉山徑（即時）',
          reason_zh: p.REASON_TC || p.REMARKS_TC || p.STATUS_TC || p.REASON_EN || '漁護署最新封閉通知',
          lines
        };
      });
      return this.liveClosedTrails;
    } catch {
      return null;
    }
  }

  async preloadAllOfflinePacks(onProgress) {
    let done = 0;
    for (const packKey of PACK_FILES) {
      await this.loadPack(packKey);
      done += 1;
      if (onProgress) onProgress(done, PACK_FILES.length, packKey);
    }
    return done;
  }

  hydratePackExploration(packKey, data) {
    const items = [];
    const baseSources = data.sources || [];

    if (packKey === 'heritage_monuments') {
      const monSrc = baseSources[0] ? [baseSources[0]] : baseSources;
      for (const m of data.monuments || []) {
        const district = m.district || '香港';
        items.push({
          id: m.id,
          tier: 'monument',
          packKey,
          overlayKey: 'monuments',
          name_zh: m.name_zh,
          name_en: m.name_en,
          district,
          region: regionForDistrict(district),
          lat: m.lat,
          lng: m.lng,
          era: m.year ? `法定古蹟（${m.year}）` : '法定古蹟',
          categories: ['法定古蹟'],
          summary: `${m.year ? `宣布年份：${m.year}｜` : ''}${m.address_zh || district}`,
          origin_story: `官方地址：${m.address_zh || '—'}\n宣布為法定古蹟年份：${m.year || '詳見古蹟辦檔案'}\n\n資料來源：發展局古物古蹟辦事處官方法定古蹟數據集。`,
          image_url: m.image_url || '',
          detail_url: m.detail_url || '',
          sources: monSrc
        });
      }

      const htSrc = baseSources[1] ? [baseSources[1]] : baseSources;
      for (const pt of data.trail_points || []) {
        items.push({
          id: pt.id,
          tier: 'heritage_trail',
          packKey,
          overlayKey: 'heritage_trails',
          name_zh: pt.name_zh,
          name_en: pt.name_en,
          district: pt.trail_zh || '文物徑',
          region: '文物徑',
          lat: pt.lat,
          lng: pt.lng,
          era: pt.trail_zh || '古蹟辦文物徑',
          categories: ['古蹟辦文物徑'],
          summary: `${pt.trail_zh || '文物徑'}${pt.item_no ? ` · 第 ${pt.item_no} 站` : ''}｜${pt.address_zh || ''}`,
          origin_story: `所屬文物徑：${pt.trail_zh || ''}${pt.trail_en ? ` (${pt.trail_en})` : ''}\n站點編號：${pt.item_no || '—'}\n地址：${pt.address_zh || '—'}`,
          image_url: pt.image_url || '',
          sources: htSrc
        });
      }

      const archSrc = baseSources[2] ? [baseSources[2]] : baseSources;
      for (const a of data.archaeological || []) {
        const district = a.district || '香港';
        items.push({
          id: a.id,
          tier: 'archaeological',
          packKey,
          overlayKey: 'archaeological',
          name_zh: a.name_zh,
          name_en: a.name_en,
          district,
          region: regionForDistrict(district),
          lat: a.lat,
          lng: a.lng,
          era: a.period || '具考古研究價值地點',
          categories: ['考古研究地點'],
          summary: `${a.period ? `時期：${a.period}｜` : ''}${a.address_zh || district}`,
          origin_story: `地點：${a.address_zh || district}\n考古時期／記錄：${a.period || '詳見古蹟辦檔案'}\n\n資料來源：發展局古物古蹟辦事處《香港具考古研究價值的地點》。`,
          detail_url: a.detail_url || '',
          sources: archSrc
        });
      }

      const sysSrc = baseSources[3] ? [baseSources[3]] : baseSources;
      for (const s of data.sunyatsen || []) {
        items.push({
          id: s.id,
          tier: 'sunyatsen',
          packKey,
          overlayKey: 'sunyatsen',
          name_zh: s.name_zh,
          name_en: s.name_en,
          district: '中西區',
          region: '香港島',
          lat: s.lat,
          lng: s.lng,
          era: '孫中山史蹟徑',
          categories: ['孫中山史蹟徑'],
          summary: `孫中山史蹟徑${s.spot ? ` · 第 ${s.spot} 站` : ''}｜${s.address_zh || ''}`,
          origin_story: `所屬路線：孫中山史蹟徑（中西區）\n史蹟點編號：${s.spot || '—'}\n地址：${s.address_zh || '—'}`,
          sources: sysSrc
        });
      }
    } else if (packKey === 'heritage_graded') {
      for (const row of data.entries || []) {
        const [id, nameZh, nameEn, grade, year, addr, dist, fileRef, lat, lng] = row;
        const district = dist || '香港';
        const gradeLabel = grade ? `${grade} 歷史建築` : '已評級歷史建築';
        items.push({
          id,
          tier: 'graded',
          packKey,
          overlayKey: 'graded',
          name_zh: nameZh,
          name_en: nameEn,
          district,
          region: regionForDistrict(district),
          lat,
          lng,
          era: year ? `${gradeLabel}（${year}）` : gradeLabel,
          categories: [gradeLabel],
          summary: `${gradeLabel}${year ? ` · ${year}` : ''}｜${addr || district}`,
          origin_story: `已確定評級：${gradeLabel}\n評級年份：${year || '—'}\n地址：${addr || '—'}\n檔案編號：${fileRef || '—'}\n\n資料來源：發展局古物古蹟辦事處《已評級歷史建築》。`,
          sources: baseSources
        });
      }
    } else if (packKey === 'heritage_trees') {
      for (const row of data.entries || []) {
        const [id, refNo, spZh, spEn, locZh, dist, cond, insp, lat, lng] = row;
        const district = dist || '香港';
        items.push({
          id,
          tier: 'ovt_tree',
          packKey,
          overlayKey: 'ovt_trees',
          name_zh: `${spZh}（${refNo}）`,
          name_en: spEn,
          district,
          region: regionForDistrict(district),
          lat,
          lng,
          era: '古樹名木／石牆樹',
          categories: ['古樹名木'],
          summary: `${locZh || district}${cond ? `｜健康狀況：${cond}` : ''}`,
          origin_story: `樹種：${spZh}${spEn ? ` (${spEn})` : ''}\n登記編號：${refNo}\n位置：${locZh || district}\n樹木狀況：${cond || '—'}\n最近檢查日期：${insp || '—'}`,
          sources: baseSources
        });
      }
    } else if (packKey === 'hiking_trails') {
      const trSrc = baseSources[0] ? [baseSources[0]] : baseSources;
      for (const t of data.trails || []) {
        const secPart = t.section ? ` 第 ${t.section} 段` : '';
        items.push({
          id: t.id,
          tier: 'hiking_trail',
          packKey,
          overlayKey: 'hiking_trails',
          name_zh: `${t.name_zh}${secPart}`,
          name_en: t.name_en,
          district: t.type_zh || '郊野公園遠足徑',
          region: '山野郊遊',
          lat: t.lat,
          lng: t.lng,
          era: t.difficulty_zh ? `難度：${t.difficulty_zh}` : '遠足徑',
          categories: [t.type_zh || '遠足徑'],
          summary: `${t.length_km ? `${t.length_km} km｜` : ''}${t.start_zh || ''} → ${t.finish_zh || ''}`,
          origin_story: `路線名稱：${t.name_zh}${secPart}\n路線類別：${t.type_zh || '—'}\n全長：${t.length_km ? `${t.length_km} 公里` : '—'}\n難度：${t.difficulty_zh || '—'}\n起點：${t.start_zh || '—'}\n終點：${t.finish_zh || '—'}`,
          lines: t.lines,
          sources: trSrc
        });
      }
      const gpSrc = baseSources[1] ? [baseSources[1]] : baseSources;
      for (const g of data.geopark || []) {
        items.push({
          id: g.id,
          tier: 'geopark',
          packKey,
          overlayKey: 'geopark',
          name_zh: g.name_zh,
          name_en: g.name_en,
          district: '香港地質公園',
          region: '山野郊遊',
          lat: g.lat,
          lng: g.lng,
          era: '地質公園路線',
          categories: ['香港地質公園'],
          summary: g.desc_zh || '香港聯合國教科文組織世界地質公園陸路遊覽路線',
          origin_story: `${g.name_zh}${g.name_en ? ` (${g.name_en})` : ''}\n\n${g.desc_zh || '漁農自然護理署官方香港地質公園陸路遊覽路線。'}`,
          lines: g.lines,
          sources: gpSrc
        });
      }
    } else if (packKey === 'hiking_spots') {
      const attSrc = baseSources[0] ? [baseSources[0]] : baseSources;
      for (const a of data.attractions || []) {
        items.push({
          id: a.id,
          tier: 'cp_attraction',
          packKey,
          overlayKey: 'cp_attractions',
          name_zh: a.name_zh,
          name_en: a.name_en,
          district: a.park_zh || '郊野公園',
          region: '山野郊遊',
          lat: a.lat,
          lng: a.lng,
          era: a.park_zh || '郊野公園景點',
          categories: ['郊野公園景點'],
          summary: `${a.park_zh ? `${a.park_zh}｜` : ''}${a.desc_zh || '漁護署官方郊野公園景點'}`,
          origin_story: `所屬郊野公園：${a.park_zh || '—'}\n\n${a.desc_zh || '漁農自然護理署標註之郊野公園自然與人文景點。'}`,
          detail_url: a.url || '',
          sources: attSrc
        });
      }
      const vpSrc = baseSources[1] ? [baseSources[1]] : baseSources;
      for (const v of data.viewing_points || []) {
        items.push({
          id: v.id,
          tier: 'viewing_point',
          packKey,
          overlayKey: 'viewing_points',
          name_zh: v.name_zh,
          name_en: '',
          district: v.park_zh || '郊野公園',
          region: '山野郊遊',
          lat: v.lat,
          lng: v.lng,
          era: '郊野觀景台',
          categories: ['觀景台'],
          summary: `${v.park_zh || '郊野公園'}官方觀景台`,
          origin_story: `所屬郊野公園／特別地區：${v.park_zh || '—'}\n座標：${v.lat.toFixed(5)}, ${v.lng.toFixed(5)}`,
          sources: vpSrc
        });
      }
      const campSrc = baseSources[2] ? [baseSources[2]] : baseSources;
      for (const c of data.campsites || []) {
        items.push({
          id: c.id,
          tier: 'campsite',
          packKey,
          overlayKey: 'campsites',
          name_zh: c.name_zh,
          name_en: c.name_en,
          district: c.park_zh || '郊野公園',
          region: '山野郊遊',
          lat: c.lat,
          lng: c.lng,
          era: '官方露營場地',
          categories: ['露營場地'],
          summary: `${c.park_zh || '郊野公園'}${c.water_zh ? `｜水源：${c.water_zh}` : ''}`,
          origin_story: `所屬郊野公園：${c.park_zh || '—'}\n位置：${c.address_zh || '—'}\n水源供應：${c.water_zh || '—'}`,
          sources: campSrc
        });
      }
      const twSrc = baseSources[3] ? [baseSources[3]] : baseSources;
      for (const tw of data.tree_walks || []) {
        items.push({
          id: tw.id,
          tier: 'tree_walk',
          packKey,
          overlayKey: 'tree_walks',
          name_zh: tw.name_zh,
          name_en: '',
          district: tw.trail_zh || '樹木研習徑',
          region: '山野郊遊',
          lat: tw.lat,
          lng: tw.lng,
          era: '樹木研習徑',
          categories: ['樹木研習徑'],
          summary: `${tw.trail_zh || '樹木研習徑'}${tw.plate_no ? ` · 解說牌 ${tw.plate_no}` : ''}`,
          origin_story: `所屬研習徑：${tw.trail_zh || '—'}\n解說牌編號：${tw.plate_no || '—'}\n樹種／內容：${tw.name_zh}`,
          sources: twSrc
        });
      }
    } else if (packKey === 'osm_nature') {
      const CAT_META = {
        bay: { tier: 'osm_bay', label: 'OSM 海灣', geoClass: 'Hydrographic', geoType: 'Bay' },
        peak: { tier: 'osm_peak', label: 'OSM 山峰', geoClass: 'Topographic', geoType: 'Hill' },
        cape: { tier: 'osm_cape', label: 'OSM 海角', geoClass: 'Topographic', geoType: 'Cape' },
        island: { tier: 'osm_island', label: 'OSM 島嶼', geoClass: 'Topographic', geoType: 'Island' },
        saddle: { tier: 'osm_saddle', label: 'OSM 山坳', geoClass: 'Topographic', geoType: 'Pass' },
        rock: { tier: 'osm_rock', label: 'OSM 奇石崖壁', geoClass: 'Topographic', geoType: 'Rock' },
        cave: { tier: 'osm_cave', label: 'OSM 洞穴', geoClass: 'Topographic', geoType: 'Cave' },
        waterfall: { tier: 'osm_waterfall', label: 'OSM 瀑布', geoClass: 'Hydrographic', geoType: 'Stream' },
        beach: { tier: 'osm_beach', label: 'OSM 沙灘', geoClass: 'Hydrographic', geoType: 'Bay' }
      };
      const typeMap = { n: 'node', w: 'way', r: 'relation' };
      for (const row of data.entries || []) {
        const [id, cat, nameZh, nameEn, aliases, ele, wiki, osmRef, lat, lng] = row;
        const meta = CAT_META[cat] || { tier: 'osm_bay', label: 'OSM 自然地貌', geoClass: '', geoType: '' };
        const [shortT, oid] = String(osmRef || '').split('/');
        const osmUrl = shortT && oid ? `https://www.openstreetmap.org/${typeMap[shortT] || 'node'}/${oid}` : '';
        const eleText = ele ? `海拔：${ele} 米\n` : '';
        const wikiText = wiki ? `維基／Wikidata：${wiki}\n` : '';
        items.push({
          id,
          tier: meta.tier,
          packKey,
          overlayKey: meta.tier,
          name_zh: nameZh,
          name_en: nameEn,
          alt_names: aliases || [],
          district: '香港（OSM）',
          region: 'OSM 民間地貌',
          place_class: meta.geoClass,
          place_type: meta.geoType,
          lat,
          lng,
          era: meta.label,
          categories: [meta.label],
          summary: `${meta.label}${ele ? ` · 海拔 ${ele}m` : ''}${aliases?.length ? `｜別稱：${aliases.join('、')}` : ''}`,
          origin_story: `分類：${meta.label}（OpenStreetMap 香港社區標註）\n${eleText}${wikiText}座標：${lat.toFixed(5)}, ${lng.toFixed(5)}\n\n目前尚未內置史志正文（嚴守絕不虛構原則），歡迎於下方撰寫實地觀察、行山筆記或補充文獻。`,
          detail_url: osmUrl,
          sources: baseSources
        });
      }
    } else if (packKey === 'osm_historic') {
      const typeMap = { n: 'node', w: 'way', r: 'relation' };
      for (const row of data.entries || []) {
        const [id, subtypeZh, nameZh, nameEn, aliases, desc, wiki, osmRef, lat, lng] = row;
        const [shortT, oid] = String(osmRef || '').split('/');
        const osmUrl = shortT && oid ? `https://www.openstreetmap.org/${typeMap[shortT] || 'node'}/${oid}` : '';
        const wikiText = wiki ? `維基／Wikidata：${wiki}\n` : '';
        items.push({
          id,
          tier: 'osm_historic',
          packKey,
          overlayKey: 'osm_historic',
          name_zh: nameZh,
          name_en: nameEn,
          alt_names: aliases || [],
          district: '香港（OSM）',
          region: 'OSM 民間遺跡',
          lat,
          lng,
          era: subtypeZh || 'OSM 民間歷史遺跡',
          categories: ['OSM 民間歷史遺跡', subtypeZh || '歷史地點'],
          summary: `${subtypeZh || '民間遺跡'}${desc ? `｜${desc}` : ''}`,
          origin_story: `類別：${subtypeZh || '民間歷史地點'}（OpenStreetMap historic 標籤）\n${desc ? `社區記述：${desc}\n` : ''}${wikiText}座標：${lat.toFixed(5)}, ${lng.toFixed(5)}`,
          detail_url: osmUrl,
          sources: baseSources
        });
      }
    } else if (packKey === 'geodetic_trig') {
      const MONU_ZH = {
        'TYPE A BEACON': '甲類標高柱（經典黑白柱）',
        'TYPE B BEACON': '乙類標高柱',
        'TYPE C BEACON': '丙類標高柱',
        'TYPE G BEACON': '庚類標高柱',
        USM: '通用測量標誌（USM）',
        NAIL: '測量釘',
        'CUT MARK': '刻石標記',
        'ANGLE IRON': '角鐵標誌',
        'CART. CASE': '彈殼標誌'
      };
      for (const row of data.entries || []) {
        const [
          id, stnNo, zhName, stnNameEn, localityEn, monuType, hkpdM,
          claAcc, levAcc, gpsAcc, easting, northing, zhSrc, lat, lng
        ] = row;
        const monuZh = MONU_ZH[monuType] || monuType || '三角網測站';
        const displayZh = zhName ? `#${stnNo} ${zhName}` : `#${stnNo} ${stnNameEn}`;
        const elevStr = hkpdM != null ? `${hkpdM} m` : '—';
        const matchNote =
          zhSrc === 'landsd'
            ? '\n中文山名對照出處：地政總署《地理名稱》總錄精準比對'
            : zhSrc === 'osm'
              ? '\n中文山名對照出處：OpenStreetMap 香港山峰精準比對'
              : '\n中文對照：官方數據未提供中文站名，原樣保留英文站名';

        items.push({
          id,
          tier: 'trig_station',
          packKey,
          overlayKey: 'trig_stations',
          stn_no: stnNo,
          hkpd_m: hkpdM,
          name_zh: displayZh,
          name_en: stnNameEn,
          district: '香港山嶺',
          region: '大地測量控制站',
          place_class: 'Topographic',
          place_type: 'Hill',
          lat,
          lng,
          era: hkpdM != null ? `海拔 ${hkpdM}m · 標高柱` : '三角網測站',
          categories: ['三角網測站', monuZh],
          summary: `測站 #${stnNo}｜海拔 ${elevStr}（HKPD）｜${monuZh}｜${localityEn || stnNameEn}`,
          origin_story: `測站編號：#${stnNo}\n官方英文站名：${stnNameEn || '—'}\n地點（Locality）：${localityEn || '—'}\n標石／柱型：${monuZh}${monuType ? ` (${monuType})` : ''}\n香港主水平基準海拔（HKPD）：${elevStr}\n水平／高程／GPS 精度：${claAcc || '—'} / ${levAcc || '—'} / ${gpsAcc || '—'}\nHK1980 網格座標：E ${easting ?? '—'}, N ${northing ?? '—'}\nWGS84 座標：${lat.toFixed(5)}, ${lng.toFixed(5)}${matchNote}`,
          detail_url: 'https://www.geodetic.gov.hk',
          sources: baseSources
        });
      }
    } else if (packKey === 'urban_civic') {
      const posSrc = baseSources[0] ? [baseSources[0]] : baseSources;
      for (const p of data.pos || []) {
        const district = p.district || '香港';
        items.push({
          id: p.id,
          tier: 'public_open_space',
          packKey,
          overlayKey: 'public_open_space',
          name_zh: p.name_zh,
          name_en: p.name_en,
          district,
          region: regionForDistrict(district),
          lat: p.lat,
          lng: p.lng,
          era: p.hours_zh || '公眾休憩空間',
          categories: ['公眾休憩空間', p.seating_zh || '市區歇腳'],
          summary: `${p.address_zh || district}${p.area_sqm ? `｜約 ${p.area_sqm} m²` : ''}${p.seating_zh ? `｜${p.seating_zh}` : ''}`,
          origin_story: `地址：${p.address_zh || '—'}\n開放時間：${p.hours_zh || '—'}\n前往方法／所處位置：${p.access_zh || '—'}\n面積：${p.area_sqm ? `約 ${p.area_sqm} 平方米` : '—'}\n業權：${p.ownership_zh || '—'}\n有蓋座位：${p.seating_zh || '—'}\n無障礙通道設施：${p.barrier_free_zh || '—'}${p.remarks_zh ? `\n備註：${p.remarks_zh}` : ''}${p.updated ? `\n官方最後更新：${p.updated}` : ''}`,
          sources: posSrc
        });
      }
    }

    return items;
  }
}
