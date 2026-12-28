/* ==========================================================================
   overpass.js — Live OpenStreetMap Overpass API Explorer, Cache & Exporters
   Data (c) OpenStreetMap contributors (ODbL): https://www.openstreetmap.org/copyright
   ========================================================================== */

import { getSetting, setSetting } from './db.js';

const OVERPASS_ENDPOINT = 'https://overpass-api.de/api/interpreter';
const CACHE_KEY = 'overpassCache';
const MAX_CACHE_ENTRIES = 6;
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const ODBL_CREDIT = 'Data (c) OpenStreetMap contributors, ODbL (https://www.openstreetmap.org/copyright)';

export const OVERPASS_PRESETS = [
  { id: 'bay', label: '海灣', tagSpec: 'natural=bay' },
  { id: 'beach', label: '沙灘', tagSpec: 'natural=beach' },
  { id: 'peak', label: '山峰', tagSpec: 'natural=peak' },
  { id: 'waterfall', label: '瀑布', tagSpec: 'waterway=waterfall' },
  { id: 'cape', label: '海角', tagSpec: 'natural=cape' },
  { id: 'cave', label: '洞穴', tagSpec: 'natural=cave_entrance' },
  { id: 'boundary_stone', label: '歷史界石', tagSpec: 'historic=boundary_stone' },
  { id: 'ruins_fort', label: '遺跡砲台', tagSpec: 'historic~"ruins|fort"' },
  { id: 'lighthouse', label: '燈塔', tagSpec: 'man_made=lighthouse' },
  { id: 'temple', label: '傳統廟宇', tagSpec: 'amenity=place_of_worship][religion~"taoist|buddhist|chinese_folk"' }
];

export function buildPresetQL(tagSpec) {
  const clean = String(tagSpec || '').trim();
  if (!clean) return '';

  // Support simple "key=val", "key~\"a|b\"", or raw bracket clauses like key=val][k2=v2
  let selector = '';
  if (clean.includes('][')) {
    selector = `[${clean}]`;
  } else if (clean.includes('~')) {
    const [k, v] = clean.split('~', 2);
    const kClean = k.trim().replace(/^["']|["']$/g, '');
    const vClean = v.trim().replace(/^["']|["']$/g, '');
    selector = `["${kClean}"~"${vClean}"]`;
  } else if (clean.includes('=')) {
    const [k, v] = clean.split('=', 2);
    const kClean = k.trim().replace(/^["']|["']$/g, '');
    const vClean = v.trim().replace(/^["']|["']$/g, '');
    selector = vClean === '*' ? `["${kClean}"]` : `["${kClean}"="${vClean}"]`;
  } else {
    const kClean = clean.replace(/^["']|["']$/g, '');
    selector = `["${kClean}"]`;
  }

  return `[out:json][timeout:25];\narea["ISO3166-2"="CN-HK"]->.hk;\n(\n  nwr${selector}(area.hk);\n);\nout center tags;`;
}

function splitOsmNames(tags) {
  const raw = (tags.name || '').trim();
  let zh = (
    tags['name:zh-Hant'] ||
    tags['name:zh-HK'] ||
    tags['name:zh'] ||
    tags['name:yue'] ||
    ''
  ).trim();
  let en = (tags['name:en'] || '').trim();

  if (raw && (!zh || !en)) {
    const m = raw.match(/^([^\x00-\x7F]+?)\s+([A-Za-z0-9'"().,&/ -]+)$/);
    if (m) {
      if (!zh) zh = m[1].trim();
      if (!en) en = m[2].trim();
    } else if (!zh && /[\u4e00-\u9fff]/.test(raw)) {
      zh = raw;
    } else if (!en && /[A-Za-z]/.test(raw) && !/[\u4e00-\u9fff]/.test(raw)) {
      en = raw;
    }
  }

  const aliases = [];
  for (const k of ['loc_name', 'loc_name:zh', 'old_name', 'old_name:zh', 'alt_name', 'alt_name:zh', 'name:yue']) {
    const val = (tags[k] || '').trim();
    if (!val) continue;
    for (const part of val.split(/[;；、]/)) {
      const c = part.trim();
      if (c && c !== zh && c !== en && !aliases.includes(c)) {
        aliases.push(c);
      }
    }
  }

  return {
    name_zh: zh || en || raw || '',
    name_en: en,
    aliases,
    isNamed: Boolean(zh || en || raw)
  };
}

function summarizeTags(tags) {
  const keys = ['natural', 'waterway', 'place', 'historic', 'man_made', 'amenity', 'tourism', 'religion', 'ele'];
  const parts = [];
  for (const k of keys) {
    if (tags[k]) parts.push(`${k}=${tags[k]}`);
  }
  return parts.join(' · ');
}

function normalizeElements(elements) {
  const out = [];
  const seen = new Set();

  for (const el of elements || []) {
    const lat = el.lat ?? el.center?.lat;
    const lng = el.lon ?? el.center?.lon;
    if (lat == null || lng == null) continue;
    const latNum = Number(Number(lat).toFixed(5));
    const lngNum = Number(Number(lng).toFixed(5));
    if (latNum < 22.10 || latNum > 22.60 || lngNum < 113.80 || lngNum > 114.50) continue;

    const uid = `${el.type}/${el.id}`;
    if (seen.has(uid)) continue;
    seen.add(uid);

    const tags = el.tags || {};
    const { name_zh, name_en, aliases, isNamed } = splitOsmNames(tags);
    const osmUrl = `https://www.openstreetmap.org/${el.type}/${el.id}`;
    const wiki = tags.wikipedia || tags.wikidata || '';

    out.push({
      id: `op-${el.type[0]}${el.id}`,
      osmType: el.type,
      osmId: el.id,
      osmUrl,
      name_zh: name_zh || `未命名 (${el.type}/${el.id})`,
      name_en,
      aliases,
      isNamed,
      ele: tags.ele || '',
      wiki,
      tagsSummary: summarizeTags(tags),
      rawTags: tags,
      lat: latNum,
      lng: lngNum
    });
  }

  out.sort((a, b) => {
    if (a.isNamed !== b.isNamed) return a.isNamed ? -1 : 1;
    return a.name_zh.localeCompare(b.name_zh, 'zh-HK');
  });
  return out;
}

export async function getOverpassCacheList() {
  const list = await getSetting(CACHE_KEY, []);
  return Array.isArray(list) ? list : [];
}

async function saveOverpassCacheEntry(entry) {
  const existing = await getOverpassCacheList();
  const filtered = existing.filter((item) => item.ql !== entry.ql);
  const next = [entry, ...filtered].slice(0, MAX_CACHE_ENTRIES);
  await setSetting(CACHE_KEY, next);
  return next;
}

export async function runOverpassQuery(ql, { label = '', forceRefresh = false } = {}) {
  const trimmedQl = String(ql || '').trim();
  if (!trimmedQl) {
    throw new Error('請先輸入 OSM 標籤或 Overpass QL 查詢語句');
  }

  const now = Date.now();
  if (!forceRefresh) {
    const cacheList = await getOverpassCacheList();
    const hit = cacheList.find((c) => c.ql === trimmedQl && now - c.savedAt < CACHE_TTL_MS);
    if (hit) {
      return {
        items: hit.items || [],
        fromCache: true,
        savedAt: hit.savedAt,
        label: hit.label || label || '自訂查詢'
      };
    }
  }

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    throw new Error('目前處於離線狀態；可改查本機快取紀錄，或切換「本地考據索引」瀏覽離線 OSM 資料包');
  }

  const ctrl = new AbortController();
  const timer = window.setTimeout(() => ctrl.abort(), 28000);

  let resp;
  try {
    resp = await fetch(OVERPASS_ENDPOINT, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8'
      },
      body: new URLSearchParams({ data: trimmedQl }).toString(),
      signal: ctrl.signal
    });
  } catch (err) {
    window.clearTimeout(timer);
    if (err.name === 'AbortError') {
      throw new Error('Overpass 查詢逾時（超過 28 秒），建議縮小查詢標籤再試');
    }
    throw new Error(`無法連線 Overpass 伺服器：${err.message}`);
  }
  window.clearTimeout(timer);

  if (resp.status === 429) {
    throw new Error('Overpass 公用伺服器目前較繁忙（HTTP 429），請稍候十多秒再試');
  }
  if (resp.status === 504 || resp.status === 400) {
    throw new Error(`Overpass 語句錯誤或伺服器逾時（HTTP ${resp.status}），請檢查 QL 語法`);
  }
  if (!resp.ok) {
    throw new Error(`Overpass 伺服器回應錯誤（HTTP ${resp.status}）`);
  }

  const json = await resp.json();
  const items = normalizeElements(json.elements || []);
  const entry = {
    label: label || '自訂查詢',
    ql: trimmedQl,
    savedAt: now,
    count: items.length,
    items
  };
  await saveOverpassCacheEntry(entry);

  return {
    items,
    fromCache: false,
    savedAt: now,
    label: entry.label
  };
}

function csvCell(val) {
  const s = String(val ?? '');
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function buildOverpassCsv(items, queryLabel = '') {
  const header = [
    'osm_type',
    'osm_id',
    'name_zh',
    'name_en',
    'alt_names',
    'tags',
    'ele',
    'lat',
    'lng',
    'wiki',
    'osm_url',
    'query_label',
    'attribution'
  ];
  const lines = [header.join(',')];
  for (const item of items) {
    lines.push(
      [
        item.osmType,
        item.osmId,
        item.name_zh,
        item.name_en,
        (item.aliases || []).join(' / '),
        item.tagsSummary,
        item.ele,
        item.lat,
        item.lng,
        item.wiki,
        item.osmUrl,
        queryLabel,
        ODBL_CREDIT
      ]
        .map(csvCell)
        .join(',')
    );
  }
  return `\uFEFF${lines.join('\n')}\n`;
}

export function buildOverpassGeoJson(items, queryLabel = '') {
  const fc = {
    type: 'FeatureCollection',
    name: queryLabel || 'HKLocName Overpass Export',
    attribution: ODBL_CREDIT,
    exported_at: new Date().toISOString(),
    features: items.map((item) => ({
      type: 'Feature',
      geometry: {
        type: 'Point',
        coordinates: [item.lng, item.lat]
      },
      properties: {
        osm_type: item.osmType,
        osm_id: item.osmId,
        name_zh: item.name_zh,
        name_en: item.name_en,
        alt_names: item.aliases || [],
        tags: item.tagsSummary,
        ele: item.ele || '',
        wiki: item.wiki || '',
        osm_url: item.osmUrl
      }
    }))
  };
  return JSON.stringify(fc, null, 2) + '\n';
}

export function osmItemToCustomPlaceDraft(item) {
  const eleNote = item.ele ? `海拔約 ${item.ele} 米。` : '';
  const wikiNote = item.wiki ? `\n參考維基／Wikidata：${item.wiki}` : '';
  return {
    id: '',
    name_zh: item.name_zh || '',
    name_en: item.name_en || '',
    alt_names: item.aliases || [],
    jyutping: '',
    district: '西貢區',
    era: '明清以前',
    lat: item.lat,
    lng: item.lng,
    categories: ['OSM 民間地貌'],
    summary: `OpenStreetMap 收錄地點（${item.tagsSummary || 'OSM'}）。${eleNote}`.trim(),
    origin_story: `透過 Overpass 即時探索自 OpenStreetMap 收錄。\nOSM 標籤：${item.tagsSummary || '—'}\n原址：${item.osmUrl}${wikiNote}\n\n（可在此補充你的實地考證、街坊口述或歷史文獻）`,
    sources: [
      {
        title: `OpenStreetMap (${item.osmType}/${item.osmId})`,
        publisher: 'OpenStreetMap contributors (ODbL)',
        url: item.osmUrl
      }
    ]
  };
}
