/* ==========================================================================
   geo-utils.js — Haversine distance, formatting & Hong Kong 18-district meta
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
  '戰後至今'
];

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
