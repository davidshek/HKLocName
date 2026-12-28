/* ==========================================================================
   index-view.js — Multi-Theme Research Index (Places, Gazetteer, Heritage & Hiking)
   ========================================================================== */

import {
  CANTONESE_GENERICS,
  ERA_ORDER,
  HK_CHRONICLES_CONTEXTS,
  HK_DISTRICTS,
  LANDSD_CLASSES,
  LANDSD_TYPES,
  RAO_ETYMOLOGY_CLASSES,
  escapeHtml,
  formatDistance,
  hasPlaceContent,
  haversineMeters,
  labelForGeoClass,
  labelForGeoType,
  matchCantoneseGeneric
} from './geo-utils.js';

const PAGE_SIZE = 60;
let currentLimit = PAGE_SIZE;

export function resetIndexPagination() {
  currentLimit = PAGE_SIZE;
}

export function populateIndexFilters(allPlaces) {
  const geoClassSel = document.getElementById('filter-geo-class');
  const eraSel = document.getElementById('filter-era');
  const distSel = document.getElementById('filter-district');

  const classCounts = { Settlement: 0, Topographic: 0, Hydrographic: 0 };
  const eras = new Set();
  for (const p of allPlaces) {
    if (p.place_class && classCounts[p.place_class] !== undefined) {
      classCounts[p.place_class] += 1;
    }
    if (p.tier === 'curated' && p.era) eras.add(p.era);
  }

  const keepClass = geoClassSel.value || 'all';
  geoClassSel.innerHTML = `<option value="all">全部地理大類</option>${Object.entries(LANDSD_CLASSES)
    .map(
      ([code, meta]) =>
        `<option value="${code}">${escapeHtml(meta.zh)} ${escapeHtml(meta.en)} (${classCounts[code] || 0})</option>`
    )
    .join('')}`;
  geoClassSel.value = keepClass;

  populateGeoTypeOptions(allPlaces, geoClassSel.value);

  const orderedEras = Array.from(eras).sort((a, b) => {
    const ia = ERA_ORDER.indexOf(a);
    const ib = ERA_ORDER.indexOf(b);
    return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
  });

  const keepEra = eraSel.value || 'all';
  eraSel.innerHTML = `<option value="all">全部時期</option>${orderedEras
    .map((e) => `<option value="${escapeHtml(e)}">${escapeHtml(e)}</option>`)
    .join('')}`;
  eraSel.value = eras.has(keepEra) ? keepEra : 'all';

  const keepDist = distSel.value || 'all';
  distSel.innerHTML = `<option value="all">全港十八區</option>${HK_DISTRICTS.map(
    (d) => `<option value="${escapeHtml(d.district)}">${escapeHtml(d.region)} · ${escapeHtml(d.district)}</option>`
  ).join('')}`;
  distSel.value = keepDist;

  const genSel = document.getElementById('filter-generic');
  if (genSel) {
    const keepGen = genSel.value || 'all';
    genSel.innerHTML = `<option value="all">全部粵語通名</option>${Object.entries(CANTONESE_GENERICS)
      .map(([k, meta]) => `<option value="${escapeHtml(k)}">${escapeHtml(meta.label)}</option>`)
      .join('')}`;
    genSel.value = keepGen;
  }

  const etymSel = document.getElementById('filter-etymology');
  if (etymSel) {
    const keepEtym = etymSel.value || 'all';
    etymSel.innerHTML = `<option value="all">全部命名成因（饒玖才）</option>${RAO_ETYMOLOGY_CLASSES.map(
      (c) => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.id)}</option>`
    ).join('')}`;
    etymSel.value = keepEtym;
  }

  const chrSel = document.getElementById('filter-chronicle');
  if (chrSel) {
    const keepChr = chrSel.value || 'all';
    chrSel.innerHTML = `<option value="all">全部《香港志》脈絡</option>${HK_CHRONICLES_CONTEXTS.map(
      (c) => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`
    ).join('')}`;
    chrSel.value = keepChr;
  }
}

export function populateGeoTypeOptions(allPlaces, selectedClass) {
  const geoTypeSel = document.getElementById('filter-geo-type');
  const typeCounts = new Map();

  for (const p of allPlaces) {
    if (!p.place_type) continue;
    if (selectedClass !== 'all' && p.place_class !== selectedClass) continue;
    typeCounts.set(p.place_type, (typeCounts.get(p.place_type) || 0) + 1);
  }

  const keepType = geoTypeSel.value || 'all';
  const sortedTypes = Object.entries(LANDSD_TYPES)
    .filter(([code, meta]) => {
      if (selectedClass !== 'all' && meta.placeClass !== selectedClass) return false;
      return (typeCounts.get(code) || 0) > 0;
    })
    .sort((a, b) => (typeCounts.get(b[0]) || 0) - (typeCounts.get(a[0]) || 0));

  geoTypeSel.innerHTML = `<option value="all">全部地理細類</option>${sortedTypes
    .map(
      ([code, meta]) =>
        `<option value="${code}">${escapeHtml(meta.zh)} ${escapeHtml(meta.en)} (${typeCounts.get(code)})</option>`
    )
    .join('')}`;
  geoTypeSel.value = sortedTypes.some(([code]) => code === keepType) ? keepType : 'all';
}

function matchFullText(place, record, query) {
  if (!query) return { matched: true, hitField: '' };
  const q = query.toLowerCase();

  const check = (label, text) => {
    if (!text) return null;
    const str = String(text);
    const idx = str.toLowerCase().indexOf(q);
    if (idx === -1) return null;
    const start = Math.max(0, idx - 18);
    const end = Math.min(str.length, idx + q.length + 34);
    const prefix = start > 0 ? '…' : '';
    const suffix = end < str.length ? '…' : '';
    return `${label}：${prefix}${str.slice(start, end)}${suffix}`;
  };

  const fields = [
    ['名稱', place.name_zh],
    ['英文名', place.name_en],
    ['別名', (place.alt_names || []).join('、')],
    ['GEO_ID', place.geo_name_id],
    ['粵拼', place.jyutping],
    ['分類', `${labelForGeoClass(place.place_class)} ${labelForGeoType(place.place_type)} ${(place.categories || []).join(' ')} ${(place.etymology_classes || []).join(' ')} ${place.chronicle_context || ''}`],
    ['地區', `${place.region} ${place.district}`],
    ['提要', place.summary],
    ['檔案正文', place.origin_story],
    ['異說辨析', (place.variant_theories || []).map((t) => `${t.title} ${t.detail}`).join(' ')],
    ['時間線', (place.timeline || []).map((t) => `${t.period} ${t.event}`).join(' ')],
    ['文獻出處', (place.sources || []).map((s) => `${s.title} ${s.publisher} ${s.note || ''}`).join(' ')],
    ['個人筆記', (record?.notes || []).map((n) => n.text).join(' ')],
    ['補充文獻', (record?.annotations || []).map((a) => `${a.title} ${a.publisher} ${a.note}`).join(' ')]
  ];

  for (const [label, text] of fields) {
    const snippet = check(label, text);
    if (snippet) return { matched: true, hitField: snippet };
  }
  return { matched: false, hitField: '' };
}

export function renderIndexView({
  allPlaces,
  recordsMap,
  photoPlaceIds,
  userCoords,
  onOpenPlace,
  onLocatePlace
}) {
  const query = document.getElementById('index-search').value.trim();
  const tier = document.getElementById('filter-tier').value;
  const generic = document.getElementById('filter-generic')?.value || 'all';
  const etymology = document.getElementById('filter-etymology')?.value || 'all';
  const chronicle = document.getElementById('filter-chronicle')?.value || 'all';
  const geoClass = document.getElementById('filter-geo-class').value;
  const geoType = document.getElementById('filter-geo-type').value;
  const district = document.getElementById('filter-district').value;
  const era = document.getElementById('filter-era').value;
  const status = document.getElementById('filter-status').value;
  const sort = document.getElementById('index-sort').value;

  const clearBtn = document.getElementById('btn-clear-search');
  clearBtn.classList.toggle('hidden', !query);

  const districtOrder = new Map(HK_DISTRICTS.map((d, i) => [d.district, i]));

  const filtered = [];
  let hiddenGazetteerHits = 0;

  for (const place of allPlaces) {
    const rec = recordsMap.get(place.id);
    const hasContent = hasPlaceContent(place, rec, photoPlaceIds);

    if (generic !== 'all' && !matchCantoneseGeneric(place, generic)) continue;
    if (etymology !== 'all' && !(place.etymology_classes || []).includes(etymology)) continue;
    if (chronicle !== 'all' && place.chronicle_context !== chronicle) continue;
    if (geoClass !== 'all' && place.place_class !== geoClass) continue;
    if (geoType !== 'all' && place.place_type !== geoType) continue;
    if (district !== 'all' && place.district !== district) continue;
    if (era !== 'all' && place.era !== era) continue;

    if (status === 'explored' && !rec?.explored) continue;
    if (status === 'gps' && !rec?.gpsVerified) continue;
    if (status === 'annotated' && !((rec?.notes?.length || 0) + (rec?.annotations?.length || 0) > 0)) continue;
    if (status === 'bookmarked' && !rec?.bookmarked) continue;
    if (status === 'custom' && !place.isCustom) continue;
    if (status === 'unexplored' && rec?.explored) continue;

    const match = matchFullText(place, rec, query);
    if (!match.matched) continue;

    // Auto-expand across all loaded gazetteer/OSM places when filtering by Cantonese generic suffix
    let tierPass = true;
    if (tier === 'content' && generic === 'all') tierPass = hasContent;
    else if (tier === 'curated') tierPass = place.tier === 'curated';
    else if (tier === 'gazetteer') tierPass = Boolean(place.geo_name_id);
    else if (tier === 'custom') tierPass = Boolean(place.isCustom);
    else if (tier !== 'all' && !(tier === 'content' && generic !== 'all')) tierPass = place.tier === tier;

    if (!tierPass) {
      if (tier === 'content' && query && place.tier === 'gazetteer') {
        hiddenGazetteerHits += 1;
      }
      continue;
    }

    const distMeters = userCoords
      ? haversineMeters(userCoords.lat, userCoords.lng, place.lat, place.lng)
      : null;

    filtered.push({ place, rec, hasContent, hitField: match.hitField, distMeters });
  }

  filtered.sort((a, b) => {
    if (sort === 'distance') {
      if (a.distMeters == null && b.distMeters == null) return 0;
      if (a.distMeters == null) return 1;
      if (b.distMeters == null) return -1;
      return a.distMeters - b.distMeters;
    }
    if (sort === 'era') {
      const ia = ERA_ORDER.indexOf(a.place.era);
      const ib = ERA_ORDER.indexOf(b.place.era);
      return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
    }
    if (sort === 'recent') {
      const ta = a.rec?.updatedAt || '';
      const tb = b.rec?.updatedAt || '';
      return tb.localeCompare(ta);
    }
    const da = districtOrder.get(a.place.district) ?? 99;
    const db = districtOrder.get(b.place.district) ?? 99;
    if (da !== db) return da - db;
    if (a.hasContent !== b.hasContent) return a.hasContent ? -1 : 1;
    return a.place.name_zh.localeCompare(b.place.name_zh, 'zh-HK');
  });

  document.getElementById('index-result-count').textContent = `符合條件共 ${filtered.length} 項`;

  const container = document.getElementById('index-results');

  const bridgeBanner =
    hiddenGazetteerHits > 0
      ? `
        <div class="gazetteer-bridge-banner">
          <span>於預設隱藏嘅地政總署官方總錄另有 <strong>${hiddenGazetteerHits}</strong> 處相符結果</span>
          <button id="btn-expand-gazetteer-hits" class="btn-primary btn-sm" type="button">展開全部結果</button>
        </div>
      `
      : '';

  if (filtered.length === 0) {
    container.innerHTML =
      bridgeBanner +
      `<div class="empty-state">未搵到符合條件嘅條目，可切換「收錄層級」以載入古蹟文物、山野郊遊或地政總署總錄。</div>`;
    bindBridgeBanner(container, {
      allPlaces,
      recordsMap,
      photoPlaceIds,
      userCoords,
      onOpenPlace,
      onLocatePlace
    });
    return;
  }

  const visibleSlice = filtered.slice(0, currentLimit);
  const remainingCount = filtered.length - visibleSlice.length;

  const cardsHtml = visibleSlice
    .map(({ place, rec, hitField, distMeters }) => {
      const noteCount = (rec?.notes?.length || 0) + (rec?.annotations?.length || 0);
      const geoPill = place.place_class
        ? `<span class="tag-pill tag-geo-${escapeHtml(place.place_class.toLowerCase())}">${escapeHtml(labelForGeoClass(place.place_class))} · ${escapeHtml(labelForGeoType(place.place_type))}</span>`
        : '';

      return `
        <article class="place-row-card" role="listitem" data-open-id="${escapeHtml(place.id)}">
          <div class="place-row-main">
            <div class="place-row-title-line">
              <h3 class="place-row-title">${escapeHtml(place.name_zh)}</h3>
              <span class="place-row-en">${escapeHtml(place.name_en || '')}</span>
            </div>
            <p class="place-row-summary">${escapeHtml(place.summary)}</p>
            <div class="place-row-tags">
              ${geoPill}
              ${(place.etymology_classes || []).map((ec) => `<span class="tag-pill tag-etymology">${escapeHtml(ec)}</span>`).join('')}
              ${place.chronicle_context ? `<span class="tag-pill tag-chronicle">${escapeHtml(place.chronicle_context)}</span>` : ''}
              ${place.tier !== 'gazetteer' && place.era ? `<span class="tag-pill tag-era">${escapeHtml(place.era)}</span>` : ''}
              ${place.isCustom ? `<span class="tag-pill tag-custom">自訂</span>` : ''}
              ${rec?.gpsVerified ? `<span class="tag-pill tag-explored">GPS 踏足</span>` : rec?.explored ? `<span class="tag-pill tag-explored">已收錄</span>` : ''}
              ${noteCount > 0 ? `<span class="tag-pill">筆記/註解 ${noteCount}</span>` : ''}
            </div>
            ${hitField ? `<p class="match-snippet">${escapeHtml(hitField)}</p>` : ''}
          </div>
          <div class="place-row-side">
            <span class="district-pill">${escapeHtml(place.district)}</span>
            ${distMeters != null ? `<span class="dist-badge">${escapeHtml(formatDistance(distMeters))}</span>` : ''}
            <button type="button" class="chip-btn" data-locate-id="${escapeHtml(place.id)}" style="margin-top:4px;">定位</button>
          </div>
        </article>
      `;
    })
    .join('');

  const loadMoreHtml =
    remainingCount > 0
      ? `<div class="load-more-wrap"><button id="btn-index-load-more" class="btn-secondary" type="button">載入更多（尚餘 ${remainingCount} 項）</button></div>`
      : '';

  container.innerHTML = bridgeBanner + cardsHtml + loadMoreHtml;

  bindBridgeBanner(container, {
    allPlaces,
    recordsMap,
    photoPlaceIds,
    userCoords,
    onOpenPlace,
    onLocatePlace
  });

  container.querySelector('#btn-index-load-more')?.addEventListener('click', () => {
    currentLimit += PAGE_SIZE;
    renderIndexView({
      allPlaces,
      recordsMap,
      photoPlaceIds,
      userCoords,
      onOpenPlace,
      onLocatePlace
    });
  });

  container.querySelectorAll('[data-open-id]').forEach((card) => {
    card.addEventListener('click', (e) => {
      if (e.target.closest('[data-locate-id]')) return;
      onOpenPlace(card.dataset.openId);
    });
  });

  container.querySelectorAll('[data-locate-id]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      onLocatePlace(btn.dataset.locateId);
    });
  });
}

function bindBridgeBanner(container, params) {
  container.querySelector('#btn-expand-gazetteer-hits')?.addEventListener('click', () => {
    document.getElementById('filter-tier').value = 'all';
    resetIndexPagination();
    renderIndexView(params);
  });
}
