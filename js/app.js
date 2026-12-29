/* ==========================================================================
   app.js — Main Bootstrap, Content-First Map, Lazy Open-Data Packs & Presets
   ========================================================================== */

import {
  HK_CHRONICLES_CONTEXTS,
  HK_DISTRICTS,
  RAO_ETYMOLOGY_CLASSES,
  escapeHtml,
  formatDistance,
  hasPlaceContent,
  haversineMeters,
  labelForGeoClass,
  labelForGeoType,
  regionForDistrict
} from './geo-utils.js';
import {
  buildMarkdownExport,
  createEmptyRecord,
  deleteCustomPlace,
  deletePhoto,
  exportFullBackup,
  getAllCustomPlaces,
  getAllPhotos,
  getAllRecords,
  getPhotosByPlace,
  getSetting,
  importFullBackup,
  saveCustomPlace,
  savePhoto,
  saveRecord,
  setSetting
} from './db.js';
import { HKMapController } from './map.js';
import { renderDossier } from './dossier.js';
import {
  populateGeoTypeOptions,
  populateIndexFilters,
  renderIndexView,
  resetIndexPagination
} from './index-view.js';
import { renderFieldLog } from './field-log.js';
import {
  HISTORICAL_MAPS,
  LAND_USE_MAPS,
  OVERLAY_CATALOG,
  PackManager,
  SCENARIO_PRESETS,
  TIER_TO_PACK
} from './packs.js';
import {
  OVERPASS_PRESETS,
  buildOverpassCsv,
  buildOverpassGeoJson,
  buildPresetQL,
  getOverpassCacheList,
  osmItemToCustomPlaceDraft,
  runOverpassQuery
} from './overpass.js';

const APP_VERSION = 'v6';
const APP_CACHE_DISPLAY = `hklocname-${APP_VERSION}`;

const state = {
  builtInPlaces: [],
  gazetteerPlaces: [],
  gazetteerMeta: null,
  customPlaces: [],
  allPlaces: [],
  allPlacesMap: new Map(),
  recordsMap: new Map(),
  photosList: [],
  photoPlaceIds: new Set(),
  userCoords: null,
  activeTab: 'map',
  indexSubtab: 'local',
  nearbyFilter: 'content',
  nearbyState: 'peek',
  fieldSubtab: 'timeline',
  overpassItems: [],
  overpassLabel: '',
  overpassLimit: 60,
  activeDossierId: null,
  themePref: 'system',
  mapLayer: 'archival',
  historicalMapId: '',
  historicalOpacity: 0.72,
  landUseId: '',
  landUseOpacity: 0.62,
  gpsRadius: 350,
  showEmptyGazetteer: false,
  enabledGeoClasses: ['Settlement', 'Topographic', 'Hydrographic'],
  activeOverlays: [],
  fullscreen: false
};

const packManager = new PackManager();
let mapCtrl = null;
let toastTimer = null;

function showToast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.remove('hidden');
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    el.classList.add('hidden');
  }, 2600);
}

function setStatusMsg(msg) {
  const el = document.getElementById('status-msg');
  if (el) el.textContent = msg;
}

function rebuildPhotoIndex() {
  state.photoPlaceIds = new Set(state.photosList.map((p) => p.placeId));
}

function rebuildPlacesIndex() {
  const packItems = packManager.getAllLoadedExplorationItems();
  state.allPlaces = [
    ...state.builtInPlaces,
    ...state.customPlaces.map((c) => ({ ...c, tier: 'custom', isCustom: true })),
    ...state.gazetteerPlaces,
    ...packItems
  ];
  state.allPlacesMap = new Map(state.allPlaces.map((p) => [p.id, p]));
}

function countContentPlaces() {
  let count = 0;
  for (const p of state.allPlaces) {
    if (hasPlaceContent(p, state.recordsMap.get(p.id), state.photoPlaceIds)) {
      count += 1;
    }
  }
  return count;
}

function updateDefaultStatusLine() {
  const contentCount = countContentPlaces();
  const overlayCount = state.activeOverlays.length;
  const histNote = state.historicalMapId ? ' · 舊圖疊加' : '';
  const luNote = state.landUseId ? ' · 土地用途' : '';
  const suffix = `${histNote}${luNote}`;
  if (overlayCount > 0) {
    setStatusMsg(`已顯示 ${contentCount} 處有內容 · 已開 ${overlayCount} 個探索圖層${suffix}`);
  } else if (state.gazetteerMeta?.total_official_geo_names) {
    setStatusMsg(`已顯示 ${contentCount} 處有內容地名 · 總錄 ${state.gazetteerMeta.total_official_geo_names} 處${suffix}`);
  } else {
    setStatusMsg(`全港十八區 · 共 ${contentCount} 處考據條目`);
  }
}

function applyTheme(pref) {
  state.themePref = pref;
  let effective = pref;
  if (pref === 'system') {
    effective = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  document.documentElement.setAttribute('data-theme', effective);
  const metaTheme = document.getElementById('meta-theme-color');
  if (metaTheme) {
    metaTheme.setAttribute('content', effective === 'dark' ? '#15191B' : '#F6F1E7');
  }
  const sel = document.getElementById('select-theme-pref');
  if (sel) sel.value = pref;
}

function closePopovers() {
  document.getElementById('layer-popover').classList.add('hidden');
  document.getElementById('legend-popover').classList.add('hidden');
  document.getElementById('btn-layer').setAttribute('aria-expanded', 'false');
  document.getElementById('btn-legend').setAttribute('aria-expanded', 'false');
}

function setFullscreen(enabled) {
  state.fullscreen = enabled;
  closePopovers();
  document.body.classList.toggle('map-fullscreen', enabled);
  const exitPill = document.getElementById('btn-exit-fullscreen');
  exitPill.classList.toggle('hidden', !enabled);
  document.getElementById('btn-fullscreen').setAttribute('aria-pressed', String(enabled));

  if (!enabled) {
    if (document.activeElement && typeof document.activeElement.blur === 'function') {
      document.activeElement.blur();
    }
    document.body.style.pointerEvents = '';
    document.getElementById('app').style.pointerEvents = '';
  }

  if (mapCtrl) mapCtrl.invalidate();
}

function switchTab(tabKey) {
  closePopovers();
  if (state.fullscreen && tabKey !== 'map') {
    setFullscreen(false);
  }
  state.activeTab = tabKey;

  document.querySelectorAll('.view-panel').forEach((p) => p.classList.remove('active'));
  document.getElementById(`view-${tabKey}`)?.classList.add('active');

  document.querySelectorAll('.tab-btn').forEach((btn) => {
    const active = btn.dataset.tab === tabKey;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-selected', String(active));
  });

  if (tabKey === 'map' && mapCtrl) {
    mapCtrl.invalidate();
  } else if (tabKey === 'index') {
    renderIndex();
  } else if (tabKey === 'field') {
    renderField();
  }
}

function setNearbySheetState(nextState) {
  state.nearbyState = nextState;
  const sheet = document.getElementById('nearby-sheet');
  sheet.classList.remove('state-peek', 'state-half', 'state-expanded');
  sheet.classList.add(`state-${nextState}`);
  const toggleBtn = document.getElementById('btn-nearby-toggle');
  if (toggleBtn) {
    toggleBtn.textContent = nextState === 'peek' ? '展開' : nextState === 'half' ? '全展' : '收合';
  }
}

function renderNearbyList() {
  const listEl = document.getElementById('nearby-list');
  const metaEl = document.getElementById('nearby-meta');
  const headingEl = document.getElementById('nearby-heading');

  let items = [];
  for (const place of state.allPlaces) {
    const rec = state.recordsMap.get(place.id);
    const hasContent = hasPlaceContent(place, rec, state.photoPlaceIds);

    if (state.nearbyFilter === 'content' && !hasContent) continue;
    if (state.nearbyFilter === 'explored' && !rec?.explored) continue;

    const dist = state.userCoords
      ? haversineMeters(state.userCoords.lat, state.userCoords.lng, place.lat, place.lng)
      : null;
    items.push({ place, rec, hasContent, dist });
  }

  if (state.userCoords) {
    items.sort((a, b) => (a.dist ?? 1e9) - (b.dist ?? 1e9));
  } else {
    items.sort((a, b) => {
      if (a.hasContent !== b.hasContent) return a.hasContent ? -1 : 1;
      return a.place.name_zh.localeCompare(b.place.name_zh, 'zh-HK');
    });
  }

  const totalMatching = items.length;
  const displayItems = state.nearbyFilter === 'gazetteer_all' ? items.slice(0, 60) : items.slice(0, 120);

  if (state.userCoords) {
    headingEl.textContent =
      state.nearbyFilter === 'gazetteer_all' ? '附近官方地名與景點（前 60 項）' : '附近有內容地名（按距離）';
    const nearest = displayItems[0];
    metaEl.textContent = nearest
      ? `最近：${nearest.place.name_zh}（${formatDistance(nearest.dist)}）· 共 ${totalMatching} 項`
      : '目前篩選無條目';
  } else {
    headingEl.textContent =
      state.nearbyFilter === 'gazetteer_all' ? '官方總錄與已載入圖層（前 60 項）' : '有內容之歷史地名';
    metaEl.textContent =
      state.nearbyFilter === 'gazetteer_all'
        ? `目前共 ${totalMatching} 項 · 點擊定位按距離排序`
        : `共 ${totalMatching} 項有內容條目 · 點擊定位按距離排序`;
  }

  if (!displayItems.length) {
    listEl.innerHTML = `<div class="empty-state">目前篩選下暫無地名條目。</div>`;
    return;
  }

  listEl.innerHTML = displayItems
    .map(({ place, rec, dist }) => {
      const geoPill = place.place_class
        ? `<span class="tag-pill tag-geo-${escapeHtml(place.place_class.toLowerCase())}">${escapeHtml(labelForGeoClass(place.place_class))} · ${escapeHtml(labelForGeoType(place.place_type))}</span>`
        : '';
      return `
        <article class="place-row-card" role="listitem" data-place-id="${escapeHtml(place.id)}">
          <div class="place-row-main">
            <div class="place-row-title-line">
              <h3 class="place-row-title">${escapeHtml(place.name_zh)}</h3>
              <span class="place-row-en">${escapeHtml(place.name_en || '')}</span>
            </div>
            <p class="place-row-summary">${escapeHtml(place.summary)}</p>
            <div class="place-row-tags">
              ${geoPill}
              ${place.tier !== 'gazetteer' && place.era ? `<span class="tag-pill tag-era">${escapeHtml(place.era)}</span>` : ''}
              ${place.isCustom ? `<span class="tag-pill tag-custom">自訂</span>` : ''}
              ${rec?.gpsVerified ? `<span class="tag-pill tag-explored">GPS 踏足</span>` : rec?.explored ? `<span class="tag-pill tag-explored">已收錄</span>` : ''}
            </div>
          </div>
          <div class="place-row-side">
            ${dist != null ? `<span class="dist-badge">${escapeHtml(formatDistance(dist))}</span>` : ''}
            <span class="district-pill">${escapeHtml(place.district)}</span>
          </div>
        </article>
      `;
    })
    .join('');

  listEl.querySelectorAll('[data-place-id]').forEach((card) => {
    card.addEventListener('click', () => openPlaceDossier(card.dataset.placeId));
  });
}

function renderIndex() {
  renderIndexView({
    allPlaces: state.allPlaces,
    recordsMap: state.recordsMap,
    photoPlaceIds: state.photoPlaceIds,
    userCoords: state.userCoords,
    onOpenPlace: openPlaceDossier,
    onLocatePlace: locatePlaceOnMap
  });
}

function renderField() {
  renderFieldLog({
    activeSubtab: state.fieldSubtab,
    allPlacesMap: state.allPlacesMap,
    customPlaces: state.customPlaces,
    recordsMap: state.recordsMap,
    photosList: state.photosList,
    callbacks: {
      onOpenPlace: openPlaceDossier,
      onLocatePlace: locatePlaceOnMap,
      onEditCustomPlace: openCustomPlaceModal,
      onViewPhoto: openPhotoLightbox
    }
  });
}

function refreshAllViews() {
  rebuildPhotoIndex();
  rebuildPlacesIndex();
  if (mapCtrl) {
    mapCtrl.renderPins(state.allPlaces, state.recordsMap, state.photoPlaceIds);
    mapCtrl.renderOverlays(state.activeOverlays, packManager);
  }
  populateIndexFilters(state.allPlaces);
  renderNearbyList();
  if (!state.userCoords) {
    updateDefaultStatusLine();
  }
  if (state.activeTab === 'index') renderIndex();
  if (state.activeTab === 'field') renderField();
}

async function applyOverlaySelection(nextOverlays, { persist = true, notify = false } = {}) {
  state.activeOverlays = Array.from(new Set(nextOverlays));
  syncOverlayControlsUI();

  if (state.activeOverlays.length > 0) {
    try {
      const loadedNew = await packManager.ensurePacksForLayers(state.activeOverlays);
      if (loadedNew) {
        rebuildPlacesIndex();
      }
      if (state.activeOverlays.includes('closed_trails')) {
        packManager.refreshLiveClosedTrails().then((live) => {
          if (live && mapCtrl) mapCtrl.renderOverlays(state.activeOverlays, packManager);
        });
      }
    } catch (err) {
      showToast(err.message || '載入官方圖層失敗');
    }
  }

  if (persist) {
    await setSetting('activeOverlays', state.activeOverlays);
  }
  refreshAllViews();
  if (notify) {
    showToast(
      state.activeOverlays.length
        ? `已啟用 ${state.activeOverlays.length} 個探索圖層`
        : '已切回清淨預設（僅顯示有內容地名）'
    );
  }
}

async function applyScenario(scenarioKey) {
  const preset = SCENARIO_PRESETS[scenarioKey];
  if (!preset) return;
  state.showEmptyGazetteer = Boolean(preset.showEmptyGazetteer);
  syncGazetteerControlsUI();
  mapCtrl.setGazetteerOptions({
    showEmpty: state.showEmptyGazetteer,
    enabledClasses: state.enabledGeoClasses
  });
  await applyOverlaySelection(preset.layers, { persist: true, notify: false });
  showToast(`已切換「${preset.label}」情境模式`);
}

function locatePlaceOnMap(placeId) {
  const place = state.allPlacesMap.get(placeId);
  if (!place) return;
  closeDossier();
  switchTab('map');
  setNearbySheetState('peek');
  mapCtrl.flyToPlace(place, 15);
}

async function openPlaceDossier(placeId) {
  const place = state.allPlacesMap.get(placeId);
  if (!place) return;
  state.activeDossierId = placeId;

  const rec = state.recordsMap.get(placeId) || createEmptyRecord(placeId);
  const photos = await getPhotosByPlace(placeId);

  const bmBtn = document.getElementById('btn-dossier-bookmark');
  bmBtn.classList.toggle('bookmarked', Boolean(rec.bookmarked));
  bmBtn.setAttribute('aria-pressed', String(Boolean(rec.bookmarked)));

  renderDossier({
    containerEl: document.getElementById('dossier-body'),
    place,
    record: rec,
    photos,
    allPlacesMap: state.allPlacesMap,
    userCoords: state.userCoords,
    gpsRadius: state.gpsRadius,
    callbacks: {
      onToggleCheckIn: handleToggleCheckIn,
      onOpenPlace: openPlaceDossier,
      onEditCustomPlace: (p) => {
        closeDossier();
        openCustomPlaceModal(p);
      },
      onAddAnnotation: handleAddAnnotation,
      onDeleteAnnotation: handleDeleteAnnotation,
      onAddNote: handleAddNote,
      onDeleteNote: handleDeleteNote,
      onAddPhoto: handleAddPhoto,
      onDeletePhoto: handleDeletePhoto,
      onViewPhoto: openPhotoLightbox,
      onError: (msg) => showToast(msg)
    }
  });

  document.getElementById('dossier-overlay').classList.remove('hidden');
}

function closeDossier() {
  state.activeDossierId = null;
  document.getElementById('dossier-overlay').classList.add('hidden');
  if (state.activeTab === 'map' && mapCtrl) {
    mapCtrl.invalidate();
  }
}

async function handleToggleCheckIn(place, withinGps) {
  const rec = state.recordsMap.get(place.id)
    ? { ...state.recordsMap.get(place.id) }
    : createEmptyRecord(place.id);

  if (rec.gpsVerified) {
    rec.explored = false;
    rec.gpsVerified = false;
    rec.visitedAt = null;
    showToast('已取消打卡標記');
  } else if (rec.explored && withinGps) {
    rec.gpsVerified = true;
    rec.visitedAt = new Date().toISOString();
    rec.visitedCoords = { ...state.userCoords };
    showToast('已升級為實地 GPS 踏足打卡');
  } else if (rec.explored) {
    rec.explored = false;
    rec.visitedAt = null;
    showToast('已取消收錄標記');
  } else {
    rec.explored = true;
    rec.gpsVerified = withinGps;
    rec.visitedAt = new Date().toISOString();
    rec.visitedCoords = state.userCoords ? { ...state.userCoords } : null;
    showToast(withinGps ? '完成實地 GPS 踏足打卡！' : '已標記為已探索收錄');
  }
  rec.updatedAt = new Date().toISOString();
  await saveRecord(rec);
  state.recordsMap.set(place.id, rec);
  refreshAllViews();
  await openPlaceDossier(place.id);
}

async function handleToggleBookmark() {
  if (!state.activeDossierId) return;
  const placeId = state.activeDossierId;
  const rec = state.recordsMap.get(placeId)
    ? { ...state.recordsMap.get(placeId) }
    : createEmptyRecord(placeId);
  rec.bookmarked = !rec.bookmarked;
  rec.updatedAt = new Date().toISOString();
  await saveRecord(rec);
  state.recordsMap.set(placeId, rec);
  showToast(rec.bookmarked ? '已加入書籤收藏' : '已移除書籤');
  refreshAllViews();
  await openPlaceDossier(placeId);
}

async function handleAddAnnotation(placeId, { title, publisher, url, note }) {
  const rec = state.recordsMap.get(placeId)
    ? { ...state.recordsMap.get(placeId) }
    : createEmptyRecord(placeId);
  rec.annotations = [
    ...(rec.annotations || []),
    { id: `ann-${Date.now()}`, title, publisher, url, note, createdAt: new Date().toISOString() }
  ];
  rec.updatedAt = new Date().toISOString();
  await saveRecord(rec);
  state.recordsMap.set(placeId, rec);
  showToast('已儲存補充文獻註解');
  refreshAllViews();
  await openPlaceDossier(placeId);
}

async function handleDeleteAnnotation(placeId, annId) {
  const rec = state.recordsMap.get(placeId);
  if (!rec) return;
  const updated = {
    ...rec,
    annotations: (rec.annotations || []).filter((a) => a.id !== annId),
    updatedAt: new Date().toISOString()
  };
  await saveRecord(updated);
  state.recordsMap.set(placeId, updated);
  showToast('已刪除補充文獻');
  refreshAllViews();
  await openPlaceDossier(placeId);
}

async function handleAddNote(placeId, text) {
  const rec = state.recordsMap.get(placeId)
    ? { ...state.recordsMap.get(placeId) }
    : createEmptyRecord(placeId);
  rec.notes = [
    { id: `note-${Date.now()}`, text, createdAt: new Date().toISOString() },
    ...(rec.notes || [])
  ];
  rec.updatedAt = new Date().toISOString();
  await saveRecord(rec);
  state.recordsMap.set(placeId, rec);
  showToast('已新增田野筆記');
  refreshAllViews();
  await openPlaceDossier(placeId);
}

async function handleDeleteNote(placeId, noteId) {
  const rec = state.recordsMap.get(placeId);
  if (!rec) return;
  const updated = {
    ...rec,
    notes: (rec.notes || []).filter((n) => n.id !== noteId),
    updatedAt: new Date().toISOString()
  };
  await saveRecord(updated);
  state.recordsMap.set(placeId, updated);
  showToast('已刪除筆記');
  refreshAllViews();
  await openPlaceDossier(placeId);
}

async function handleAddPhoto(placeId, { dataUrl, caption }) {
  const photo = { id: `photo-${Date.now()}`, placeId, dataUrl, caption, createdAt: new Date().toISOString() };
  await savePhoto(photo);
  state.photosList.push(photo);
  showToast('已儲存壓縮現場相片');
  refreshAllViews();
  await openPlaceDossier(placeId);
}

async function handleDeletePhoto(placeId, photoId) {
  await deletePhoto(photoId);
  state.photosList = state.photosList.filter((p) => p.id !== photoId);
  showToast('已刪除現場相片');
  refreshAllViews();
  if (state.activeDossierId === placeId) {
    await openPlaceDossier(placeId);
  }
}

function openPhotoLightbox(photo) {
  const img = document.getElementById('lightbox-img');
  const cap = document.getElementById('lightbox-caption');
  const place = state.allPlacesMap.get(photo.placeId);
  img.src = photo.dataUrl;
  cap.textContent = `${place ? place.name_zh + ' · ' : ''}${photo.caption || '現場田野相片'}`;
  document.getElementById('photo-lightbox').classList.remove('hidden');
}

function closePhotoLightbox() {
  document.getElementById('photo-lightbox').classList.add('hidden');
  document.getElementById('lightbox-img').removeAttribute('src');
}

function populateCustomDistrictSelect() {
  const sel = document.getElementById('cp-district');
  sel.innerHTML = HK_DISTRICTS.map(
    (d) => `<option value="${escapeHtml(d.district)}">${escapeHtml(d.region)} · ${escapeHtml(d.district)}</option>`
  ).join('');

  const etymSel = document.getElementById('cp-etymology');
  if (etymSel) {
    etymSel.innerHTML =
      `<option value="">未分類（選填）</option>` +
      RAO_ETYMOLOGY_CLASSES.map(
        (c) => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.id)}（${escapeHtml(c.desc.slice(0, 12))}…）</option>`
      ).join('');
  }

  const chrSel = document.getElementById('cp-chronicle');
  if (chrSel) {
    chrSel.innerHTML =
      `<option value="">未分類（選填）</option>` +
      HK_CHRONICLES_CONTEXTS.map((c) => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join('');
  }
}

function populateHistoricalMapSelect() {
  const sel = document.getElementById('select-hist-map');
  if (sel) {
    sel.innerHTML =
      `<option value="">關閉歷史舊地圖疊加</option>` +
      HISTORICAL_MAPS.map(
        (m) => `<option value="${escapeHtml(m.id)}">${escapeHtml(m.title)}</option>`
      ).join('');
  }
  const luSel = document.getElementById('select-landuse-map');
  if (luSel) {
    luSel.innerHTML =
      `<option value="">關閉土地用途網格疊加</option>` +
      LAND_USE_MAPS.map(
        (m) => `<option value="${escapeHtml(m.id)}">${escapeHtml(m.title)}</option>`
      ).join('');
  }
}

function openCustomPlaceModal(existingPlace = null, presetCoords = null) {
  const modal = document.getElementById('custom-place-modal');
  const form = document.getElementById('custom-place-form');
  form.reset();

  const delBtn = document.getElementById('btn-delete-custom');
  const titleEl = document.getElementById('custom-modal-title');

  if (existingPlace) {
    titleEl.textContent = existingPlace.id ? '編輯自訂香港地名' : '收錄地名至《港名誌》';
    document.getElementById('cp-id').value = existingPlace.id || '';
    document.getElementById('cp-name-zh').value = existingPlace.name_zh || '';
    document.getElementById('cp-name-en').value = existingPlace.name_en || '';
    document.getElementById('cp-alt-names').value = (existingPlace.alt_names || []).join('、');
    document.getElementById('cp-jyutping').value = existingPlace.jyutping || '';
    document.getElementById('cp-district').value = existingPlace.district || '中西區';
    document.getElementById('cp-era').value = existingPlace.era || '清代';
    document.getElementById('cp-etymology').value = existingPlace.etymology_classes?.[0] || '';
    document.getElementById('cp-chronicle').value = existingPlace.chronicle_context || '';
    document.getElementById('cp-lat').value = existingPlace.lat;
    document.getElementById('cp-lng').value = existingPlace.lng;
    document.getElementById('cp-categories').value = (existingPlace.categories || []).join(', ');
    document.getElementById('cp-summary').value = existingPlace.summary || '';
    document.getElementById('cp-story').value = existingPlace.origin_story || '';
    const firstSource = existingPlace.sources?.[0] || {};
    document.getElementById('cp-source-title').value = firstSource.title || '';
    document.getElementById('cp-source-publisher').value = firstSource.publisher || '';
    document.getElementById('cp-source-url').value = firstSource.url || '';
    delBtn.classList.toggle('hidden', !existingPlace.id);
  } else {
    titleEl.textContent = '新增自訂香港地名';
    document.getElementById('cp-id').value = '';
    if (presetCoords) {
      document.getElementById('cp-lat').value = presetCoords.lat;
      document.getElementById('cp-lng').value = presetCoords.lng;
    } else if (state.userCoords) {
      document.getElementById('cp-lat').value = Number(state.userCoords.lat.toFixed(5));
      document.getElementById('cp-lng').value = Number(state.userCoords.lng.toFixed(5));
    }
    delBtn.classList.add('hidden');
  }

  modal.classList.remove('hidden');
}

function closeCustomPlaceModal() {
  document.getElementById('custom-place-modal').classList.add('hidden');
}

function enterMapPickMode() {
  closePopovers();
  closeCustomPlaceModal();
  switchTab('map');
  setNearbySheetState('peek');
  document.getElementById('pick-banner').classList.remove('hidden');
  mapCtrl.setPickMode(true);
}

function cancelMapPickMode() {
  document.getElementById('pick-banner').classList.add('hidden');
  mapCtrl?.setPickMode(false);
}

function requestGPSLocation(panTo = true) {
  if (!('geolocation' in navigator)) {
    setStatusMsg('此瀏覽器不支援 GPS 定位');
    showToast('裝置不支援 GPS 定位');
    return;
  }

  setStatusMsg('正在取得 GPS 定位…');
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      const { latitude, longitude, accuracy } = pos.coords;
      state.userCoords = { lat: latitude, lng: longitude, accuracy };
      mapCtrl.updateUserLocation(latitude, longitude, accuracy, panTo);
      setStatusMsg(`已定位（精度約 ${Math.round(accuracy)}m）`);
      renderNearbyList();
      if (state.activeTab === 'index') renderIndex();
    },
    (err) => {
      const msg =
        err.code === 1
          ? '未授權定位權限（請於 Safari 設定開啟）'
          : '暫時未能取得 GPS 訊號';
      setStatusMsg(msg);
      if (panTo) showToast(msg);
    },
    { enableHighAccuracy: true, timeout: 10000, maximumAge: 15000 }
  );
}

function triggerDownload(filename, content, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function syncGazetteerControlsUI() {
  const toggleEl = document.getElementById('toggle-empty-gazetteer');
  const classWrap = document.getElementById('gazetteer-class-filters');
  if (toggleEl) toggleEl.checked = state.showEmptyGazetteer;
  if (classWrap) classWrap.classList.toggle('disabled-group', !state.showEmptyGazetteer);
  document.querySelectorAll('[data-geo-class-toggle]').forEach((cb) => {
    cb.checked = state.enabledGeoClasses.includes(cb.dataset.geoClassToggle);
    cb.disabled = !state.showEmptyGazetteer;
  });
}

function syncOverlayControlsUI() {
  const activeSet = new Set(state.activeOverlays);
  document.querySelectorAll('[data-overlay-layer]').forEach((cb) => {
    cb.checked = activeSet.has(cb.dataset.overlayLayer);
  });
}

function syncHistoricalMapUI() {
  const sel = document.getElementById('select-hist-map');
  const slider = document.getElementById('range-hist-opacity');
  const pct = document.getElementById('hist-opacity-val');
  const flyBtn = document.getElementById('btn-fly-hist-map');
  if (sel) sel.value = state.historicalMapId;
  if (slider) {
    slider.value = String(Math.round(state.historicalOpacity * 100));
    slider.disabled = !state.historicalMapId;
  }
  if (pct) pct.textContent = `${Math.round(state.historicalOpacity * 100)}%`;
  if (flyBtn) flyBtn.disabled = !state.historicalMapId;

  const luSel = document.getElementById('select-landuse-map');
  const luSlider = document.getElementById('range-landuse-opacity');
  const luPct = document.getElementById('landuse-opacity-val');
  const luLegendWrap = document.getElementById('landuse-legend-details');
  const luLegendImg = document.getElementById('img-landuse-legend');
  if (luSel) luSel.value = state.landUseId;
  if (luSlider) {
    luSlider.value = String(Math.round(state.landUseOpacity * 100));
    luSlider.disabled = !state.landUseId;
  }
  if (luPct) luPct.textContent = `${Math.round(state.landUseOpacity * 100)}%`;
  if (luLegendWrap) {
    luLegendWrap.classList.toggle('hidden', !state.landUseId);
  }
  if (luLegendImg) {
    const meta = LAND_USE_MAPS.find((m) => m.id === state.landUseId);
    if (meta) {
      luLegendImg.src = `https://portal.csdi.gov.hk/server/services/common/${meta.id}/MapServer/WMSServer?request=GetLegendGraphic&version=1.3.0&format=image/png&layer=${encodeURIComponent(meta.layer)}`;
    } else {
      luLegendImg.removeAttribute('src');
    }
  }
}

function detectUserRecordPacks(recordsMap, photoPlaceIds) {
  const needed = new Set();
  const allIds = new Set([...recordsMap.keys(), ...photoPlaceIds]);
  for (const id of allIds) {
    if (id.startsWith('amo-dm-') || id.startsWith('amo-ht-') || id.startsWith('amo-arch-') || id.startsWith('cstb-sys-')) {
      needed.add('heritage_monuments');
    } else if (id.startsWith('amo-hbg-')) {
      needed.add('heritage_graded');
    } else if (id.startsWith('devb-ovt-')) {
      needed.add('heritage_trees');
    } else if (id.startsWith('afcd-trail-') || id.startsWith('afcd-geopark-')) {
      needed.add('hiking_trails');
    } else if (id.startsWith('afcd-att-') || id.startsWith('afcd-vp-') || id.startsWith('afcd-camp-') || id.startsWith('afcd-tw-')) {
      needed.add('hiking_spots');
    } else if (id.startsWith('osm-nat-')) {
      needed.add('osm_nature');
    } else if (id.startsWith('osm-hist-')) {
      needed.add('osm_historic');
    } else if (id.startsWith('landsd-trig-')) {
      needed.add('geodetic_trig');
    } else if (id.startsWith('landsd-pos-')) {
      needed.add('urban_civic');
    }
  }
  return Array.from(needed);
}

function getFilteredOverpassItems() {
  const namedOnly = document.getElementById('op-named-only')?.checked ?? true;
  const kw = (document.getElementById('op-name-filter')?.value || '').trim().toLowerCase();
  return state.overpassItems.filter((item) => {
    if (namedOnly && !item.isNamed) return false;
    if (!kw) return true;
    const hay = `${item.name_zh} ${item.name_en} ${(item.aliases || []).join(' ')} ${item.tagsSummary}`.toLowerCase();
    return hay.includes(kw);
  });
}

function showOverpassOnMap(items, label) {
  if (!items.length) {
    showToast('目前篩選下冇可標示於地圖嘅項目');
    return;
  }
  mapCtrl.setOverpassResults(items, {
    onAdopt: (item) => openCustomPlaceModal(osmItemToCustomPlaceDraft(item))
  });
  document.getElementById('overpass-map-label').textContent = `Overpass：${label || '自訂查詢'}（${items.length} 處）`;
  document.getElementById('overpass-map-banner').classList.remove('hidden');
  switchTab('map');
  setNearbySheetState('peek');
  showToast(`已於地圖標示 ${items.length} 處 Overpass 結果`);
}

function clearOverpassFromMap() {
  mapCtrl?.clearOverpassResults();
  document.getElementById('overpass-map-banner').classList.add('hidden');
}

function renderOverpassResults() {
  const items = getFilteredOverpassItems();
  const metaEl = document.getElementById('op-result-meta');
  const listEl = document.getElementById('op-results-list');
  const showBtn = document.getElementById('btn-op-show-map');
  const csvBtn = document.getElementById('btn-op-export-csv');
  const gjBtn = document.getElementById('btn-op-export-geojson');

  const hasAny = items.length > 0;
  showBtn.disabled = !hasAny;
  csvBtn.disabled = !hasAny;
  gjBtn.disabled = !hasAny;

  if (!state.overpassItems.length) {
    metaEl.textContent = '請點選上方香港預設或輸入 OSM 標籤（如 natural=bay）開始探索。';
    listEl.innerHTML = `<div class="empty-state">可查詢任何香港 OpenStreetMap 標籤，結果支援整批顯示於地圖、匯出 CSV／GeoJSON，或一鍵收錄進《港名誌》。</div>`;
    return;
  }

  metaEl.textContent = `「${state.overpassLabel || '自訂查詢'}」符合 ${items.length} 處（原始共 ${state.overpassItems.length} 處）`;

  if (!items.length) {
    listEl.innerHTML = `<div class="empty-state">沒有符合關鍵字篩選嘅項目，請調整名稱過濾或取消「隱藏無名點」。</div>`;
    return;
  }

  const slice = items.slice(0, state.overpassLimit);
  const rem = items.length - slice.length;

  listEl.innerHTML =
    slice
      .map(
        (item) => `
      <article class="place-row-card" role="listitem">
        <div class="place-row-main">
          <div class="place-row-title-line">
            <h3 class="place-row-title">${escapeHtml(item.name_zh)}</h3>
            <span class="place-row-en">${escapeHtml(item.name_en || '')}</span>
          </div>
          <p class="place-row-summary">${escapeHtml(item.tagsSummary || `${item.osmType}/${item.osmId}`)}${item.aliases?.length ? ` · 別稱：${escapeHtml(item.aliases.join('、'))}` : ''}</p>
          <div class="place-row-tags">
            ${item.ele ? `<span class="tag-pill">海拔 ${escapeHtml(item.ele)}m</span>` : ''}
            <a class="tag-pill" href="${escapeHtml(item.osmUrl)}" target="_blank" rel="noopener noreferrer">OSM ↗</a>
          </div>
        </div>
        <div class="place-row-side">
          <button type="button" class="chip-btn" data-op-locate="${escapeHtml(item.id)}">定位</button>
          <button type="button" class="chip-btn chip-accent" data-op-adopt="${escapeHtml(item.id)}">＋ 收錄</button>
        </div>
      </article>
    `
      )
      .join('') +
    (rem > 0
      ? `<div class="load-more-wrap"><button id="btn-op-load-more" class="btn-secondary" type="button">顯示更多（尚餘 ${rem} 處）</button></div>`
      : '');

  const byId = new Map(items.map((x) => [x.id, x]));
  listEl.querySelectorAll('[data-op-locate]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const it = byId.get(btn.dataset.opLocate);
      if (!it) return;
      switchTab('map');
      setNearbySheetState('peek');
      mapCtrl.flyToCoord(it.lat, it.lng, it.name_zh, 15);
    });
  });

  listEl.querySelectorAll('[data-op-adopt]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const it = byId.get(btn.dataset.opAdopt);
      if (!it) return;
      openCustomPlaceModal(osmItemToCustomPlaceDraft(it));
    });
  });

  listEl.querySelector('#btn-op-load-more')?.addEventListener('click', () => {
    state.overpassLimit += 60;
    renderOverpassResults();
  });
}

async function renderOverpassCacheBar() {
  const wrap = document.getElementById('op-cache-list');
  if (!wrap) return;
  const list = await getOverpassCacheList();
  if (!list.length) {
    wrap.innerHTML = '';
    return;
  }
  wrap.innerHTML =
    `<span class="op-cache-title">最近快取（離線可用）：</span>` +
    list
      .map(
        (c, idx) =>
          `<button type="button" class="chip-btn" data-op-cache-idx="${idx}">${escapeHtml(c.label)} (${c.count})</button>`
      )
      .join('');
  wrap.querySelectorAll('[data-op-cache-idx]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const entry = list[Number(btn.dataset.opCacheIdx)];
      if (!entry) return;
      state.overpassItems = entry.items || [];
      state.overpassLabel = entry.label;
      state.overpassLimit = 60;
      document.getElementById('op-ql-editor').value = entry.ql;
      renderOverpassResults();
      showToast(`已載入本機快取「${entry.label}」`);
    });
  });
}

async function executeOverpassSearch({ ql, label, forceRefresh = false }) {
  const metaEl = document.getElementById('op-result-meta');
  const runBtn = document.getElementById('btn-run-overpass');
  runBtn.disabled = true;
  metaEl.textContent = `正在查詢 Overpass API（${label || '自訂'}）…`;
  try {
    const res = await runOverpassQuery(ql, { label, forceRefresh });
    state.overpassItems = res.items;
    state.overpassLabel = res.label;
    state.overpassLimit = 60;
    renderOverpassResults();
    await renderOverpassCacheBar();
    showToast(
      res.fromCache
        ? `已從本機快取載入 ${res.items.length} 處（免重複打伺服器）`
        : `Overpass 查詢完成：共 ${res.items.length} 處`
    );
  } catch (err) {
    metaEl.textContent = `查詢失敗：${err.message}`;
    showToast(err.message);
  } finally {
    runBtn.disabled = false;
  }
}

function bindEvents() {
  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });

  document.getElementById('btn-locate').addEventListener('click', () => {
    switchTab('map');
    requestGPSLocation(true);
  });

  document.getElementById('btn-layer').addEventListener('click', () => {
    const pop = document.getElementById('layer-popover');
    const willOpen = pop.classList.contains('hidden');
    closePopovers();
    if (willOpen) {
      pop.classList.remove('hidden');
      document.getElementById('btn-layer').setAttribute('aria-expanded', 'true');
    }
  });

  document.getElementById('btn-legend').addEventListener('click', () => {
    const pop = document.getElementById('legend-popover');
    const willOpen = pop.classList.contains('hidden');
    closePopovers();
    if (willOpen) {
      pop.classList.remove('hidden');
      document.getElementById('btn-legend').setAttribute('aria-expanded', 'true');
    }
  });

  document.querySelectorAll('[data-close-popover]').forEach((btn) => {
    btn.addEventListener('click', closePopovers);
  });

  document.querySelectorAll('input[name="map-layer"]').forEach((radio) => {
    radio.addEventListener('change', async () => {
      if (!radio.checked) return;
      state.mapLayer = radio.value;
      mapCtrl.setLayer(radio.value);
      await setSetting('mapLayer', radio.value);
    });
  });

  // Historical HK Maps (1889–1970) Overlay Controls
  document.getElementById('select-hist-map').addEventListener('change', async (e) => {
    state.historicalMapId = e.target.value;
    syncHistoricalMapUI();
    mapCtrl.setHistoricalMap(state.historicalMapId, state.historicalOpacity, Boolean(state.historicalMapId));
    await setSetting('historicalMapId', state.historicalMapId);
    updateDefaultStatusLine();
    if (state.historicalMapId) {
      const m = HISTORICAL_MAPS.find((x) => x.id === state.historicalMapId);
      showToast(`已疊加 ${m?.title || '歷史地圖'}`);
    } else {
      showToast('已關閉歷史舊地圖疊加');
    }
  });

  document.getElementById('range-hist-opacity').addEventListener('input', (e) => {
    const pct = Number(e.target.value);
    state.historicalOpacity = pct / 100;
    document.getElementById('hist-opacity-val').textContent = `${pct}%`;
    mapCtrl.setHistoricalOpacity(state.historicalOpacity);
  });

  document.getElementById('range-hist-opacity').addEventListener('change', async () => {
    await setSetting('historicalOpacity', state.historicalOpacity);
  });

  document.getElementById('btn-fly-hist-map').addEventListener('click', () => {
    if (!state.historicalMapId) return;
    mapCtrl.setHistoricalMap(state.historicalMapId, state.historicalOpacity, true);
    closePopovers();
  });

  // PlanD Land Utilization (2018–2025) WMS Overlay Controls
  document.getElementById('select-landuse-map').addEventListener('change', async (e) => {
    state.landUseId = e.target.value;
    syncHistoricalMapUI();
    mapCtrl.setLandUseMap(state.landUseId, state.landUseOpacity);
    await setSetting('landUseId', state.landUseId);
    updateDefaultStatusLine();
    if (state.landUseId) {
      const m = LAND_USE_MAPS.find((x) => x.id === state.landUseId);
      showToast(`已疊加 ${m?.title || '土地用途網格'}`);
    } else {
      showToast('已關閉土地用途網格疊加');
    }
  });

  document.getElementById('range-landuse-opacity').addEventListener('input', (e) => {
    const pct = Number(e.target.value);
    state.landUseOpacity = pct / 100;
    document.getElementById('landuse-opacity-val').textContent = `${pct}%`;
    mapCtrl.setLandUseOpacity(state.landUseOpacity);
  });

  document.getElementById('range-landuse-opacity').addEventListener('change', async () => {
    await setSetting('landUseOpacity', state.landUseOpacity);
  });

  // Scenario Preset Buttons
  document.querySelectorAll('[data-scenario]').forEach((btn) => {
    btn.addEventListener('click', () => applyScenario(btn.dataset.scenario));
  });

  // Individual Overlay Layer Checkboxes
  document.querySelectorAll('[data-overlay-layer]').forEach((cb) => {
    cb.addEventListener('change', () => {
      const key = cb.dataset.overlayLayer;
      const next = cb.checked
        ? [...state.activeOverlays, key]
        : state.activeOverlays.filter((k) => k !== key);
      applyOverlaySelection(next, { persist: true, notify: false });
    });
  });

  // On-demand LandsD empty gazetteer toggle
  document.getElementById('toggle-empty-gazetteer').addEventListener('change', (e) => {
    state.showEmptyGazetteer = e.target.checked;
    syncGazetteerControlsUI();
    mapCtrl.setGazetteerOptions({
      showEmpty: state.showEmptyGazetteer,
      enabledClasses: state.enabledGeoClasses
    });
    showToast(
      state.showEmptyGazetteer
        ? '已開啟地政總署官方總錄圖層（點擊圓點可查看或補記）'
        : '已隱藏無內容之官方總錄，僅顯示有內容地名'
    );
  });

  document.querySelectorAll('[data-geo-class-toggle]').forEach((cb) => {
    cb.addEventListener('change', () => {
      state.enabledGeoClasses = Array.from(document.querySelectorAll('[data-geo-class-toggle]'))
        .filter((el) => el.checked)
        .map((el) => el.dataset.geoClassToggle);
      mapCtrl.setGazetteerOptions({
        showEmpty: state.showEmptyGazetteer,
        enabledClasses: state.enabledGeoClasses
      });
    });
  });

  document.getElementById('btn-fit-hk').addEventListener('click', () => {
    closePopovers();
    switchTab('map');
    mapCtrl.fitHongKong();
  });

  document.getElementById('btn-map-pick-mode').addEventListener('click', enterMapPickMode);
  document.getElementById('btn-quick-add-place').addEventListener('click', enterMapPickMode);
  document.getElementById('btn-cancel-pick').addEventListener('click', cancelMapPickMode);

  document.getElementById('btn-theme').addEventListener('click', async () => {
    const current = document.documentElement.getAttribute('data-theme');
    const next = current === 'dark' ? 'light' : 'dark';
    applyTheme(next);
    await setSetting('theme', next);
  });

  document.getElementById('btn-fullscreen').addEventListener('click', () => {
    switchTab('map');
    setFullscreen(!state.fullscreen);
  });

  document.getElementById('btn-exit-fullscreen').addEventListener('click', () => setFullscreen(false));

  // Nearby Bottom Sheet handle & touch swipe
  const handleBar = document.getElementById('sheet-handle-bar');
  const cycleSheet = () => {
    const next =
      state.nearbyState === 'peek' ? 'half' : state.nearbyState === 'half' ? 'expanded' : 'peek';
    setNearbySheetState(next);
  };
  handleBar.addEventListener('click', (e) => {
    if (e.target.closest('#btn-nearby-toggle')) return;
    cycleSheet();
  });
  document.getElementById('btn-nearby-toggle').addEventListener('click', cycleSheet);

  let touchStartY = null;
  handleBar.addEventListener('touchstart', (e) => { touchStartY = e.touches[0].clientY; }, { passive: true });
  handleBar.addEventListener(
    'touchend',
    (e) => {
      if (touchStartY == null) return;
      const dy = e.changedTouches[0].clientY - touchStartY;
      touchStartY = null;
      if (Math.abs(dy) < 28) return;
      if (dy < 0) setNearbySheetState(state.nearbyState === 'peek' ? 'half' : 'expanded');
      else setNearbySheetState(state.nearbyState === 'expanded' ? 'half' : 'peek');
    },
    { passive: true }
  );

  document.querySelectorAll('[data-nearby-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.nearbyFilter = btn.dataset.nearbyFilter;
      document.querySelectorAll('[data-nearby-filter]').forEach((b) =>
        b.classList.toggle('active', b === btn)
      );
      renderNearbyList();
    });
  });

  // Dossier overlay buttons
  document.getElementById('btn-close-dossier').addEventListener('click', closeDossier);
  document.getElementById('dossier-overlay').addEventListener('click', (e) => {
    if (e.target.id === 'dossier-overlay') closeDossier();
  });
  document.getElementById('btn-dossier-locate').addEventListener('click', () => {
    if (state.activeDossierId) locatePlaceOnMap(state.activeDossierId);
  });
  document.getElementById('btn-dossier-bookmark').addEventListener('click', handleToggleBookmark);

  // Index filters (with lazy pack loading when picking Heritage / Hiking tiers!)
  document.getElementById('filter-tier').addEventListener('change', async (e) => {
    const tier = e.target.value;
    const neededPack = TIER_TO_PACK[tier];
    if (neededPack && !packManager.isLoaded(neededPack)) {
      document.getElementById('index-result-count').textContent = '正在載入官方探索資料分檔…';
      try {
        await packManager.loadPack(neededPack);
        rebuildPlacesIndex();
      } catch (err) {
        showToast(err.message || '載入資料分檔失敗');
      }
    }
    resetIndexPagination();
    renderIndex();
  });

  document.getElementById('filter-geo-class').addEventListener('change', (e) => {
    populateGeoTypeOptions(state.allPlaces, e.target.value);
    resetIndexPagination();
    renderIndex();
  });

  ['index-search', 'filter-generic', 'filter-etymology', 'filter-chronicle', 'filter-geo-type', 'filter-district', 'filter-era', 'filter-status', 'index-sort'].forEach(
    (id) => {
      const el = document.getElementById(id);
      el.addEventListener(id === 'index-search' ? 'input' : 'change', () => {
        resetIndexPagination();
        renderIndex();
      });
    }
  );
  document.getElementById('btn-clear-search').addEventListener('click', () => {
    document.getElementById('index-search').value = '';
    resetIndexPagination();
    renderIndex();
  });

  // Index subtab switcher (Local Research Index vs Live Overpass Explorer)
  document.querySelectorAll('[data-index-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.indexSubtab = btn.dataset.indexTab;
      document.querySelectorAll('[data-index-tab]').forEach((b) =>
        b.classList.toggle('active', b === btn)
      );
      document.getElementById('index-panel-local').classList.toggle('hidden', state.indexSubtab !== 'local');
      document.getElementById('index-panel-overpass').classList.toggle('hidden', state.indexSubtab !== 'overpass');
      if (state.indexSubtab === 'overpass') {
        renderOverpassCacheBar();
      }
    });
  });

  // Overpass Explorer controls
  document.querySelectorAll('[data-overpass-preset]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const preset = OVERPASS_PRESETS.find((p) => p.id === btn.dataset.overpassPreset);
      if (!preset) return;
      document.getElementById('op-tag-input').value = preset.tagSpec;
      const ql = buildPresetQL(preset.tagSpec);
      document.getElementById('op-ql-editor').value = ql;
      executeOverpassSearch({ ql, label: preset.label });
    });
  });

  document.getElementById('op-tag-input').addEventListener('input', (e) => {
    const val = e.target.value.trim();
    if (val) {
      document.getElementById('op-ql-editor').value = buildPresetQL(val);
    }
  });

  document.getElementById('btn-run-overpass').addEventListener('click', () => {
    const tagInput = document.getElementById('op-tag-input').value.trim();
    const qlEl = document.getElementById('op-ql-editor');
    let ql = qlEl.value.trim();
    if (!ql && tagInput) {
      ql = buildPresetQL(tagInput);
      qlEl.value = ql;
    }
    executeOverpassSearch({ ql, label: tagInput || '自訂 QL' });
  });

  document.getElementById('op-name-filter').addEventListener('input', () => {
    state.overpassLimit = 60;
    renderOverpassResults();
  });

  document.getElementById('op-named-only').addEventListener('change', () => {
    state.overpassLimit = 60;
    renderOverpassResults();
  });

  document.getElementById('btn-op-show-map').addEventListener('click', () => {
    showOverpassOnMap(getFilteredOverpassItems(), state.overpassLabel);
  });

  document.getElementById('btn-clear-overpass-map').addEventListener('click', () => {
    clearOverpassFromMap();
    showToast('已清除 Overpass 臨時地圖圖層');
  });

  document.getElementById('btn-op-export-csv').addEventListener('click', () => {
    const items = getFilteredOverpassItems();
    if (!items.length) return;
    const stamp = new Date().toISOString().slice(0, 10);
    const csv = buildOverpassCsv(items, state.overpassLabel);
    triggerDownload(`HKLocName-OSM-${stamp}.csv`, csv, 'text/csv;charset=utf-8');
    showToast(`已匯出 ${items.length} 筆 CSV（含 ODbL 出處）`);
  });

  document.getElementById('btn-op-export-geojson').addEventListener('click', () => {
    const items = getFilteredOverpassItems();
    if (!items.length) return;
    const stamp = new Date().toISOString().slice(0, 10);
    const gj = buildOverpassGeoJson(items, state.overpassLabel);
    triggerDownload(`HKLocName-OSM-${stamp}.geojson`, gj, 'application/geo+json;charset=utf-8');
    showToast(`已匯出 ${items.length} 筆 GeoJSON（含 ODbL 出處）`);
  });

  // Field Log subtabs & Custom Place modal
  document.querySelectorAll('[data-field-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.fieldSubtab = btn.dataset.fieldTab;
      document.querySelectorAll('[data-field-tab]').forEach((b) =>
        b.classList.toggle('active', b === btn)
      );
      renderField();
    });
  });

  document.getElementById('btn-open-custom-modal').addEventListener('click', () => openCustomPlaceModal(null));
  document.getElementById('btn-close-custom-modal').addEventListener('click', closeCustomPlaceModal);
  document.getElementById('custom-place-modal').addEventListener('click', (e) => {
    if (e.target.id === 'custom-place-modal') closeCustomPlaceModal();
  });

  document.getElementById('btn-cp-use-gps').addEventListener('click', () => {
    if (state.userCoords) {
      document.getElementById('cp-lat').value = Number(state.userCoords.lat.toFixed(5));
      document.getElementById('cp-lng').value = Number(state.userCoords.lng.toFixed(5));
      showToast('已填入目前 GPS 座標');
    } else {
      requestGPSLocation(false);
      showToast('正在請求 GPS，取得後請再按一次');
    }
  });

  document.getElementById('btn-cp-pick-map').addEventListener('click', enterMapPickMode);

  document.getElementById('custom-place-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = document.getElementById('cp-id').value || `custom-${Date.now()}`;
    const district = document.getElementById('cp-district').value;
    const altRaw = document.getElementById('cp-alt-names').value.trim();
    const catRaw = document.getElementById('cp-categories').value.trim();

    const customPlace = {
      id,
      tier: 'custom',
      isCustom: true,
      name_zh: document.getElementById('cp-name-zh').value.trim(),
      name_en: document.getElementById('cp-name-en').value.trim(),
      alt_names: altRaw ? altRaw.split(/[、,，]/).map((s) => s.trim()).filter(Boolean) : [],
      jyutping: document.getElementById('cp-jyutping').value.trim(),
      district,
      region: regionForDistrict(district),
      lat: Number(document.getElementById('cp-lat').value),
      lng: Number(document.getElementById('cp-lng').value),
      era: document.getElementById('cp-era').value,
      etymology_classes: document.getElementById('cp-etymology').value ? [document.getElementById('cp-etymology').value] : [],
      chronicle_context: document.getElementById('cp-chronicle').value || '',
      categories: catRaw ? catRaw.split(/[、,，]/).map((s) => s.trim()).filter(Boolean) : ['個人田野考察'],
      summary: document.getElementById('cp-summary').value.trim(),
      origin_story: document.getElementById('cp-story').value.trim(),
      variant_theories: [],
      timeline: [],
      related_ids: [],
      sources: [
        {
          title: document.getElementById('cp-source-title').value.trim(),
          publisher: document.getElementById('cp-source-publisher').value.trim() || '個人田野考證',
          url: document.getElementById('cp-source-url').value.trim(),
          note: '使用者自訂收錄出處'
        }
      ],
      updatedAt: new Date().toISOString()
    };

    await saveCustomPlace(customPlace);
    const idx = state.customPlaces.findIndex((c) => c.id === id);
    if (idx >= 0) state.customPlaces[idx] = customPlace;
    else state.customPlaces.push(customPlace);

    closeCustomPlaceModal();
    refreshAllViews();
    showToast('已儲存自訂地名條目');
  });

  document.getElementById('btn-delete-custom').addEventListener('click', async () => {
    const id = document.getElementById('cp-id').value;
    if (!id) return;
    if (!window.confirm('確定刪除此自訂地名條目及其相關筆記與相片？')) return;
    await deleteCustomPlace(id);
    state.customPlaces = state.customPlaces.filter((c) => c.id !== id);
    state.recordsMap.delete(id);
    state.photosList = state.photosList.filter((p) => p.placeId !== id);
    closeCustomPlaceModal();
    refreshAllViews();
    showToast('已刪除自訂地名');
  });

  // Lightbox
  document.getElementById('btn-close-lightbox').addEventListener('click', closePhotoLightbox);
  document.getElementById('photo-lightbox').addEventListener('click', (e) => {
    if (e.target.id === 'photo-lightbox') closePhotoLightbox();
  });

  // Settings, Preload Offline Packs & Backup
  document.getElementById('select-theme-pref').addEventListener('change', async (e) => {
    applyTheme(e.target.value);
    await setSetting('theme', e.target.value);
  });

  document.getElementById('select-gps-radius').addEventListener('change', async (e) => {
    state.gpsRadius = Number(e.target.value);
    await setSetting('gpsRadius', state.gpsRadius);
    showToast(`實地打卡範圍已設為 ${state.gpsRadius} 公尺`);
  });

  document.getElementById('btn-preload-packs').addEventListener('click', async () => {
    const statusEl = document.getElementById('preload-status');
    statusEl.textContent = '正在下載全部 11 個官方文物、山野、標高柱、市區空間與 OSM 離線資料包…';
    try {
      const total = await packManager.preloadAllOfflinePacks((done, count, key) => {
        statusEl.textContent = `已離線快取 ${done}/${count}：${key}.json`;
      });
      refreshAllViews();
      statusEl.textContent = `完成！已將全部 ${total} 個官方探索資料包快取至本機，行山或離島無訊號均可即時查閱。`;
      showToast('全部離線探索資料包準備完成');
    } catch (err) {
      statusEl.textContent = `預載中斷：${err.message}`;
      showToast('離線資料包預載失敗，請檢查網絡');
    }
  });

  document.getElementById('btn-export-json').addEventListener('click', async () => {
    const payload = await exportFullBackup();
    const stamp = new Date().toISOString().slice(0, 10);
    triggerDownload(`HKLocName-backup-${stamp}.json`, JSON.stringify(payload, null, 2), 'application/json');
    document.getElementById('backup-status').textContent = `已匯出 JSON 備份包（${payload.records.length} 筆紀錄、${payload.photos.length} 張相片、${payload.customPlaces.length} 處自訂地名）。`;
    showToast('已匯出完整 JSON 備份包');
  });

  document.getElementById('btn-export-md').addEventListener('click', () => {
    const md = buildMarkdownExport(state.allPlaces, state.recordsMap, state.photosList);
    const stamp = new Date().toISOString().slice(0, 10);
    triggerDownload(`HKLocName-field-notes-${stamp}.md`, md, 'text/markdown;charset=utf-8');
    document.getElementById('backup-status').textContent = `已匯出 Markdown 考據手記（HKLocName-field-notes-${stamp}.md）。`;
    showToast('已匯出 Markdown 考據手記');
  });

  document.getElementById('input-import-json').addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const summary = await importFullBackup(parsed);
      state.recordsMap = await getAllRecords();
      state.photosList = await getAllPhotos();
      state.customPlaces = await getAllCustomPlaces();
      refreshAllViews();
      document.getElementById('backup-status').textContent = `還原成功：匯入 ${summary.records} 筆紀錄、${summary.photos} 張相片及 ${summary.customPlaces} 處自訂地名。`;
      showToast('備份還原完成');
    } catch (err) {
      document.getElementById('backup-status').textContent = `匯入失敗：${err.message}`;
      showToast('備份檔案格式有誤');
    } finally {
      e.target.value = '';
    }
  });
}

function hydrateGazetteer(gazData, curatedPlaces) {
  state.gazetteerMeta = gazData;
  const curatedLinks = gazData.curated_links || {};
  const srcInfo = gazData.source || {};

  for (const place of curatedPlaces) {
    place.tier = 'curated';
    const link = curatedLinks[place.id];
    if (link) {
      place.geo_name_id = link.geo_name_id;
      place.place_class = link.place_class;
      place.place_type = link.place_type;
      if (link.aliases?.length) {
        place.alt_names = Array.from(new Set([...(place.alt_names || []), ...link.aliases]));
      }
    }
  }

  const sharedSources = [
    {
      title: srcInfo.name || '香港地政總署《地理名稱》開放數據集',
      publisher: srcInfo.publisher || '香港特別行政區政府地政總署（CSDI）',
      url: srcInfo.data_gov_url || '',
      note: `data.gov.hk 資源 ${srcInfo.resource_id || ''}（匯入日期：${srcInfo.imported_at || ''}）`
    },
    {
      title: '空間數據共享平台入門網站（CSDI GeoPortal）地方名稱數據集',
      publisher: '香港空間數據共享平台（CSDI）',
      url: srcInfo.csdi_url || '',
      note: `Dataset ID: ${srcInfo.dataset_id || ''}`
    }
  ];

  state.gazetteerPlaces = (gazData.entries || []).map((row) => {
    const [gid, nameZh, nameEn, aliases, district, pclass, ptype, lat, lng] = row;
    const clsZh = labelForGeoClass(pclass);
    const typeZh = labelForGeoType(ptype);
    return {
      id: `landsd-${gid}`,
      geo_name_id: gid,
      tier: 'gazetteer',
      name_zh: nameZh,
      name_en: nameEn,
      alt_names: aliases || [],
      jyutping: '',
      district,
      region: regionForDistrict(district),
      place_class: pclass,
      place_type: ptype,
      lat,
      lng,
      era: '地政總署總錄（待考據）',
      categories: [`${clsZh}·${typeZh}`],
      summary: `地政總署官方總錄（${clsZh} · ${typeZh}，GEO_ID #${gid}）`,
      origin_story: '',
      variant_theories: [],
      timeline: [],
      related_ids: [],
      sources: sharedSources
    };
  });
}

async function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  try {
    const reg = await navigator.serviceWorker.register('./sw.js', { scope: './' });
    reg.addEventListener('updatefound', () => {
      const worker = reg.installing;
      if (!worker) return;
      worker.addEventListener('statechange', () => {
        if (worker.state === 'installed' && navigator.serviceWorker.controller) {
          showToast('偵測到《港名誌》新版本，重新開啟即可套用更新');
        }
      });
    });
  } catch (err) {
    console.warn('Service worker registration skipped:', err);
  }
}

async function init() {
  const versionBadge = document.getElementById('app-version-badge');
  if (versionBadge) versionBadge.textContent = APP_VERSION;
  document.getElementById('app-cache-ver').textContent = `${APP_VERSION}（${APP_CACHE_DISPLAY}）`;

  populateCustomDistrictSelect();
  populateHistoricalMapSelect();
  bindEvents();
  syncGazetteerControlsUI();
  syncOverlayControlsUI();
  syncHistoricalMapUI();

  const [savedTheme, savedLayer, savedRadius, savedOverlays, savedHistId, savedHistOpacity, savedLuId, savedLuOpacity] =
    await Promise.all([
      getSetting('theme', 'system'),
      getSetting('mapLayer', 'archival'),
      getSetting('gpsRadius', 350),
      getSetting('activeOverlays', []),
      getSetting('historicalMapId', ''),
      getSetting('historicalOpacity', 0.72),
      getSetting('landUseId', ''),
      getSetting('landUseOpacity', 0.62)
    ]);

  applyTheme(savedTheme);
  state.mapLayer = savedLayer;
  state.gpsRadius = Number(savedRadius) || 350;
  state.activeOverlays = Array.isArray(savedOverlays)
    ? savedOverlays.filter((k) => Boolean(OVERLAY_CATALOG[k]))
    : [];
  state.historicalMapId = savedHistId || '';
  state.historicalOpacity = Number(savedHistOpacity) || 0.72;
  state.landUseId = savedLuId || '';
  state.landUseOpacity = Number(savedLuOpacity) || 0.62;

  document.getElementById('select-gps-radius').value = String(state.gpsRadius);
  const layerRadio = document.querySelector(`input[name="map-layer"][value="${savedLayer}"]`);
  if (layerRadio) layerRadio.checked = true;
  syncOverlayControlsUI();
  syncHistoricalMapUI();

  mapCtrl = new HKMapController(document.getElementById('map-canvas'), {
    onSelectPlace: openPlaceDossier,
    onPickCoord: (lat, lng) => {
      document.getElementById('pick-banner').classList.add('hidden');
      openCustomPlaceModal(null, { lat, lng });
    }
  });
  mapCtrl.setLayer(savedLayer);
  mapCtrl.setGazetteerOptions({
    showEmpty: state.showEmptyGazetteer,
    enabledClasses: state.enabledGeoClasses
  });
  if (state.historicalMapId) {
    mapCtrl.setHistoricalMap(state.historicalMapId, state.historicalOpacity, false);
  }
  if (state.landUseId) {
    mapCtrl.setLandUseMap(state.landUseId, state.landUseOpacity);
  }

  try {
    const [curatedResp, gazResp] = await Promise.all([
      fetch('./data/places.json'),
      fetch('./data/landsd_gazetteer.json')
    ]);
    if (!curatedResp.ok) throw new Error(`places.json HTTP ${curatedResp.status}`);
    const curatedDataset = await curatedResp.json();
    state.builtInPlaces = (curatedDataset.places || []).map((p) => ({ ...p, tier: 'curated' }));

    if (gazResp.ok) {
      const gazDataset = await gazResp.json();
      hydrateGazetteer(gazDataset, state.builtInPlaces);
    }
  } catch (err) {
    setStatusMsg('載入地名資料庫失敗，請檢查檔案');
    console.error(err);
    return;
  }

  const [recordsMap, photosList, customPlaces] = await Promise.all([
    getAllRecords(),
    getAllPhotos(),
    getAllCustomPlaces()
  ]);

  state.recordsMap = recordsMap;
  state.photosList = photosList;
  state.customPlaces = customPlaces;
  rebuildPhotoIndex();

  // Lazy-load any packs needed for user's saved overlays or existing personal notes/check-ins
  const neededRecordPacks = detectUserRecordPacks(recordsMap, state.photoPlaceIds);
  if (neededRecordPacks.length > 0) {
    await Promise.all(neededRecordPacks.map((pk) => packManager.loadPack(pk).catch(() => null)));
  }
  if (state.activeOverlays.length > 0) {
    await packManager.ensurePacksForLayers(state.activeOverlays).catch(() => null);
  }

  refreshAllViews();
  registerServiceWorker();
}

window.addEventListener('DOMContentLoaded', init);
