/* ==========================================================================
   db.js — Local-first IndexedDB storage + JSON & Markdown Export/Import
   ========================================================================== */

const DB_NAME = 'HKLocNameDB';
const DB_VERSION = 1;

let dbPromise = null;

export function openDB() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (event) => {
      const db = event.target.result;
      if (!db.objectStoreNames.contains('records')) {
        db.createObjectStore('records', { keyPath: 'placeId' });
      }
      if (!db.objectStoreNames.contains('photos')) {
        const photoStore = db.createObjectStore('photos', { keyPath: 'id' });
        photoStore.createIndex('placeId', 'placeId', { unique: false });
      }
      if (!db.objectStoreNames.contains('customPlaces')) {
        db.createObjectStore('customPlaces', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('settings')) {
        db.createObjectStore('settings', { keyPath: 'key' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('無法開啟 IndexedDB'));
  });
  return dbPromise;
}

function txDone(tx) {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error('Transaction aborted'));
  });
}

function reqPromise(req) {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function getAllRecords() {
  const db = await openDB();
  const tx = db.transaction('records', 'readonly');
  const list = await reqPromise(tx.objectStore('records').getAll());
  const map = new Map();
  for (const item of list) map.set(item.placeId, item);
  return map;
}

export async function saveRecord(record) {
  const db = await openDB();
  const tx = db.transaction('records', 'readwrite');
  tx.objectStore('records').put(record);
  await txDone(tx);
  return record;
}

export async function getAllPhotos() {
  const db = await openDB();
  const tx = db.transaction('photos', 'readonly');
  return reqPromise(tx.objectStore('photos').getAll());
}

export async function getPhotosByPlace(placeId) {
  const db = await openDB();
  const tx = db.transaction('photos', 'readonly');
  const idx = tx.objectStore('photos').index('placeId');
  return reqPromise(idx.getAll(placeId));
}

export async function savePhoto(photo) {
  const db = await openDB();
  const tx = db.transaction('photos', 'readwrite');
  tx.objectStore('photos').put(photo);
  await txDone(tx);
  return photo;
}

export async function deletePhoto(photoId) {
  const db = await openDB();
  const tx = db.transaction('photos', 'readwrite');
  tx.objectStore('photos').delete(photoId);
  await txDone(tx);
}

export async function getAllCustomPlaces() {
  const db = await openDB();
  const tx = db.transaction('customPlaces', 'readonly');
  return reqPromise(tx.objectStore('customPlaces').getAll());
}

export async function saveCustomPlace(place) {
  const db = await openDB();
  const tx = db.transaction('customPlaces', 'readwrite');
  tx.objectStore('customPlaces').put(place);
  await txDone(tx);
  return place;
}

export async function deleteCustomPlace(placeId) {
  const db = await openDB();
  const tx = db.transaction(['customPlaces', 'records', 'photos'], 'readwrite');
  tx.objectStore('customPlaces').delete(placeId);
  tx.objectStore('records').delete(placeId);
  const photoStore = tx.objectStore('photos');
  const idx = photoStore.index('placeId');
  const photos = await reqPromise(idx.getAll(placeId));
  for (const p of photos) photoStore.delete(p.id);
  await txDone(tx);
}

export async function getSetting(key, fallback = null) {
  const db = await openDB();
  const tx = db.transaction('settings', 'readonly');
  const row = await reqPromise(tx.objectStore('settings').get(key));
  return row ? row.value : fallback;
}

export async function setSetting(key, value) {
  const db = await openDB();
  const tx = db.transaction('settings', 'readwrite');
  tx.objectStore('settings').put({ key, value });
  await txDone(tx);
}

export function createEmptyRecord(placeId) {
  return {
    placeId,
    explored: false,
    gpsVerified: false,
    bookmarked: false,
    visitedAt: null,
    visitedCoords: null,
    notes: [],
    annotations: [],
    updatedAt: new Date().toISOString()
  };
}

export async function exportFullBackup() {
  const [recordsMap, photos, customPlaces] = await Promise.all([
    getAllRecords(),
    getAllPhotos(),
    getAllCustomPlaces()
  ]);
  const theme = await getSetting('theme', 'system');
  const layer = await getSetting('mapLayer', 'archival');
  const gpsRadius = await getSetting('gpsRadius', 350);

  return {
    app: 'HKLocName',
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    settings: { theme, mapLayer: layer, gpsRadius },
    records: Array.from(recordsMap.values()),
    photos,
    customPlaces
  };
}

export async function importFullBackup(payload) {
  if (!payload || payload.app !== 'HKLocName' || !Array.isArray(payload.records)) {
    throw new Error('備份檔案格式不正確（非港名誌 HKLocName 備份包）');
  }
  const db = await openDB();
  const tx = db.transaction(['records', 'photos', 'customPlaces', 'settings'], 'readwrite');
  const recStore = tx.objectStore('records');
  const photoStore = tx.objectStore('photos');
  const customStore = tx.objectStore('customPlaces');
  const settingStore = tx.objectStore('settings');

  for (const r of payload.records || []) {
    if (r && r.placeId) recStore.put(r);
  }
  for (const p of payload.photos || []) {
    if (p && p.id && p.placeId) photoStore.put(p);
  }
  for (const c of payload.customPlaces || []) {
    if (c && c.id) customStore.put(c);
  }
  if (payload.settings) {
    for (const [k, v] of Object.entries(payload.settings)) {
      settingStore.put({ key: k, value: v });
    }
  }
  await txDone(tx);
  return {
    records: (payload.records || []).length,
    photos: (payload.photos || []).length,
    customPlaces: (payload.customPlaces || []).length
  };
}

export function buildMarkdownExport(allPlaces, recordsMap, photosList) {
  const lines = [];
  const now = new Date().toISOString().slice(0, 10);
  lines.push(`# 《港名誌》HKLocName 田野考據手記匯出`);
  lines.push(`匯出日期：${now}\n`);

  const photosByPlace = new Map();
  for (const p of photosList) {
    if (!photosByPlace.has(p.placeId)) photosByPlace.set(p.placeId, []);
    photosByPlace.get(p.placeId).push(p);
  }

  const documented = allPlaces.filter((place) => {
    const rec = recordsMap.get(place.id);
    return (
      place.isCustom ||
      (rec && (rec.explored || rec.bookmarked || (rec.notes && rec.notes.length) || (rec.annotations && rec.annotations.length))) ||
      photosByPlace.has(place.id)
    );
  });

  if (documented.length === 0) {
    lines.push('目前尚未有任何探索打卡、田野筆記、補充註解或自訂地名。');
    return lines.join('\n');
  }

  for (const place of documented) {
    const rec = recordsMap.get(place.id);
    const photos = photosByPlace.get(place.id) || [];
    const badges = [];
    if (place.isCustom) badges.push('自訂條目');
    if (rec?.gpsVerified) badges.push('實地 GPS 踏足');
    else if (rec?.explored) badges.push('已收錄');
    if (rec?.bookmarked) badges.push('書籤收藏');

    lines.push(`## ${place.name_zh}（${place.name_en || ''}）`);
    lines.push(`- **地區**：${place.region} · ${place.district}｜**時期**：${place.era}`);
    if (place.jyutping) lines.push(`- **粵拼**：\`${place.jyutping}\``);
    if (place.alt_names?.length) lines.push(`- **舊稱／別稱**：${place.alt_names.join('、')}`);
    if (badges.length) lines.push(`- **狀態**：${badges.join(' · ')}`);
    if (rec?.visitedAt) lines.push(`- **記錄時間**：${rec.visitedAt.slice(0, 16).replace('T', ' ')}`);
    lines.push('');
    lines.push(`> ${place.summary}`);
    lines.push('');

    if (place.isCustom && place.origin_story) {
      lines.push(`### 地名由來與考證`);
      lines.push(place.origin_story);
      lines.push('');
    }

    if (rec?.notes?.length) {
      lines.push(`### 個人田野筆記`);
      for (const n of rec.notes) {
        lines.push(`- **[${(n.createdAt || '').slice(0, 10)}]** ${n.text}`);
      }
      lines.push('');
    }

    if (rec?.annotations?.length) {
      lines.push(`### 個人補充文獻註解`);
      for (const a of rec.annotations) {
        const urlPart = a.url ? ` (${a.url})` : '';
        lines.push(`- **${a.title}**（${a.publisher || '個人補充'}）${urlPart}：${a.note || ''}`);
      }
      lines.push('');
    }

    if (photos.length) {
      lines.push(`### 現場相片紀錄（共 ${photos.length} 張，原圖存於 JSON 備份包）`);
      for (const p of photos) {
        lines.push(`- [${(p.createdAt || '').slice(0, 10)}] ${p.caption || '現場紀錄相片'}`);
      }
      lines.push('');
    }

    if (place.sources?.length) {
      lines.push(`### 參考出處`);
      for (const s of place.sources) {
        const urlPart = s.url ? ` — ${s.url}` : '';
        lines.push(`- ${s.title}（${s.publisher}）${urlPart}`);
      }
      lines.push('');
    }
    lines.push('---\n');
  }

  return lines.join('\n');
}
