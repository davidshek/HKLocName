/* ==========================================================================
   geo-utils.js — Haversine distance, HK 18 districts & LandsD Official Taxonomy
   ========================================================================== */

export const HK_DISTRICTS = [
  { district: '中西區', region: '香港島' },
  { district: '灣仔區', region: '香港島' },
  { district: '東區', region: '香港島' },
  { district: '南區', region: '香港島' },
  { district: '油尖旺區', region: '九龍' },
  { district: '深水埗區', region: '九龍' },
  { district: '九龍城區', region: '九龍' },
  { district: '黃大仙區', region: '九龍' },
  { district: '觀塘區', region: '九龍' },
  { district: '葵青區', region: '新界' },
  { district: '荃灣區', region: '新界' },
  { district: '屯門區', region: '新界' },
  { district: '元朗區', region: '新界' },
  { district: '北區', region: '新界' },
  { district: '大埔區', region: '新界' },
  { district: '沙田區', region: '新界' },
  { district: '西貢區', region: '新界' },
  { district: '離島區', region: '離島' }
];

export const ERA_ORDER = [
  '唐宋元以前',
  '明清以前',
  '明代',
  '清代',
  '開埠初期（1841–1900）',
  '二十世紀前中期',
  '戰後至今',
  '地政總署總錄（待考據）'
];

// Verified official HK Lands Department PLACE_CLASS taxonomy (CSDI landsd_rcd_1648571595120_89752)
export const LANDSD_CLASSES = {
  Settlement: { zh: '居住地', en: 'Settlement', color: '#235B59' },
  Topographic: { zh: '地形', en: 'Topographic', color: '#8F5B2A' },
  Hydrographic: { zh: '水文', en: 'Hydrographic', color: '#256795' }
};

// Verified official HK Lands Department PLACE_TYPE taxonomy (all 19 types)
export const LANDSD_TYPES = {
  Village: { zh: '鄉村', en: 'Village', placeClass: 'Settlement' },
  Area: { zh: '區域', en: 'Area', placeClass: 'Settlement' },
  Town: { zh: '市鎮', en: 'Town', placeClass: 'Settlement' },
  Hill: { zh: '山峰／山丘', en: 'Hill', placeClass: 'Topographic' },
  Cape: { zh: '海角／咀', en: 'Cape', placeClass: 'Topographic' },
  Island: { zh: '島嶼', en: 'Island', placeClass: 'Topographic' },
  Reef: { zh: '暗礁', en: 'Reef', placeClass: 'Topographic' },
  Pass: { zh: '山坳', en: 'Pass', placeClass: 'Topographic' },
  Rock: { zh: '岩石', en: 'Rock', placeClass: 'Topographic' },
  Valley: { zh: '山谷', en: 'Valley', placeClass: 'Topographic' },
  Cave: { zh: '洞穴', en: 'Cave', placeClass: 'Topographic' },
  Peninsula: { zh: '半島', en: 'Peninsula', placeClass: 'Topographic' },
  Islands: { zh: '群島', en: 'Islands', placeClass: 'Topographic' },
  Bay: { zh: '海灣', en: 'Bay', placeClass: 'Hydrographic' },
  River: { zh: '河流', en: 'River', placeClass: 'Hydrographic' },
  Strait: { zh: '海峽', en: 'Strait', placeClass: 'Hydrographic' },
  Stream: { zh: '溪澗', en: 'Stream', placeClass: 'Hydrographic' },
  Harbour: { zh: '海港', en: 'Harbour', placeClass: 'Hydrographic' },
  Channel: { zh: '水道', en: 'Channel', placeClass: 'Hydrographic' }
};

export function labelForGeoClass(code) {
  if (!code) return '';
  const entry = LANDSD_CLASSES[code];
  return entry ? entry.zh : code;
}

export function labelForGeoType(code) {
  if (!code) return '';
  const entry = LANDSD_TYPES[code];
  return entry ? entry.zh : code;
}

// Verified 12 Hong Kong Toponymy Etymology Classes (饒玖才《香港地名探索》／《香港的地名與地方歷史》)
export const RAO_ETYMOLOGY_CLASSES = [
  { id: '肖形地名', desc: '因山川、島嶼或海灣形貌酷似器物、動物而得名' },
  { id: '示位地名', desc: '按地理方位、上下游或相對位置命名' },
  { id: '說明地名', desc: '直接描述當地自然環境、水深土質或地形特徵' },
  { id: '物產地名', desc: '因昔日盛產特定動植物、礦石或經濟物產命名' },
  { id: '用途地名', desc: '反映該地昔日功能、設施、碼頭或行業用途' },
  { id: '族性地名', desc: '反映聚居族群、原居民姓氏或鄉村宗族背景' },
  { id: '祈願地名', desc: '寄託興旺、平安或避諱雅化之意願' },
  { id: '歷史地名', desc: '源於歷史事件、朝代建置、軍事駐防或官員名號' },
  { id: '掌故地名', desc: '源自民間傳說、歷史人物足跡或地方掌故' },
  { id: '宗教地名', desc: '因廟宇、高僧、教堂或傳統宗教信仰衍生' },
  { id: '風水地名', desc: '基於傳統風水堪輿格局或山脈龍氣觀念命名' },
  { id: '其他地名', desc: '音譯轉訛、地名移位或其他複合來源' }
];

// Verified Historical Contexts (《香港志：自然・建置與地區概況 人口》，香港地方志中心，2023)
export const HK_CHRONICLES_CONTEXTS = [
  '歷朝建置與海防',
  '古代鄉里與傳統產業社區',
  '開埠市區與維多利亞城演變',
  '近代新市鎮與十八區演變'
];

// Cantonese Toponymic Generic Suffixes (粵語地名通名，參考饒玖才地名通名梳理)
export const CANTONESE_GENERICS = {
  bay_water: {
    label: '海灣與水域（灣・環・澳・港・門・峽）',
    chars: ['灣', '環', '還', '澳', '港', '海', '塘', '門', '峽'],
    placeTypes: ['Bay', 'Harbour', 'Strait', 'Channel']
  },
  hill_pass: {
    label: '山嶺與坳谷（山・峰・嶺・坳・頂・崗・谷）',
    chars: ['山', '峰', '嶺', '坳', '頂', '崗', '岡', '峒', '谷', '墩'],
    placeTypes: ['Hill', 'Pass', 'Valley']
  },
  island_cape: {
    label: '島嶼與海角（島・洲・嶼・排・礁・咀・角）',
    chars: ['島', '洲', '嶼', '排', '礁', '咀', '嘴', '角', '頭', '半島'],
    placeTypes: ['Island', 'Islands', 'Reef', 'Cape', 'Peninsula']
  },
  stream_pool: {
    label: '河溪與潭涌（河・溪・涌・坑・澗・潭・瀝）',
    chars: ['河', '溪', '涌', '坑', '澗', '潭', '瀝', '泉', '瀑'],
    placeTypes: ['River', 'Stream']
  },
  settlement: {
    label: '聚落與建置（村・圍・墟・寮・坊・約・埗・城）',
    chars: ['村', '圍', '墟', '市', '寮', '坊', '約', '埗', '埠', '城', '營', '寨'],
    placeTypes: ['Village', 'Town']
  }
};

export function matchCantoneseGeneric(place, groupKey) {
  if (!place || !groupKey || groupKey === 'all') return true;
  const grp = CANTONESE_GENERICS[groupKey];
  if (!grp) return true;
  if (place.place_type && grp.placeTypes.includes(place.place_type)) return true;
  const hay = `${place.name_zh || ''} ${(place.alt_names || []).join(' ')}`;
  return grp.chars.some((ch) => hay.includes(ch));
}

/**
 * Core "有內容先顯示" visibility rule:
 * Empty official LandsD gazetteer entries remain hidden by default until they
 * have curated history, custom user authorship, or user-added field content.
 */
export function hasPlaceContent(place, record, photoPlaceIds) {
  if (!place) return false;
  if (place.tier === 'curated' || place.isCustom) return true;
  if (photoPlaceIds && photoPlaceIds.has(place.id)) return true;
  if (!record) return false;
  return Boolean(
    record.explored ||
    record.gpsVerified ||
    record.bookmarked ||
    (record.notes && record.notes.length > 0) ||
    (record.annotations && record.annotations.length > 0)
  );
}

export function regionForDistrict(district) {
  const found = HK_DISTRICTS.find((d) => d.district === district);
  return found ? found.region : '香港';
}

export function haversineMeters(lat1, lng1, lat2, lng2) {
  const R = 6371000;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
    Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

export function formatDistance(meters) {
  if (meters == null || Number.isNaN(meters)) return '';
  if (meters < 1000) {
    return `${Math.round(meters)} m`;
  }
  return `${(meters / 1000).toFixed(meters < 10000 ? 1 : 0)} km`;
}

export function escapeHtml(str) {
  if (str == null) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function formatDateTime(iso) {
  if (!iso) return '';
  try {
    const d = new Date(iso);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    const hh = String(d.getHours()).padStart(2, '0');
    const mm = String(d.getMinutes()).padStart(2, '0');
    return `${y}-${m}-${day} ${hh}:${mm}`;
  } catch {
    return iso;
  }
}

export function sanitizeUrl(url) {
  if (!url) return '';
  const trimmed = String(url).trim();
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return '';
}
