/* ==========================================================================
   index-view.js — Research Index: Multi-dimensional Filter & Full-Text Search
   ========================================================================== */

import {
  ERA_ORDER,
  HK_DISTRICTS,
  escapeHtml,
  formatDistance,
  haversineMeters
} from './geo-utils.js';

export function populateIndexFilters(allPlaces) {
  const eraSel = document.getElementById('filter-era');
  const catSel = document.getElementById('filter-category');
  const distSel = document.getElementById('filter-district');

  const eras = new Set();
  const cats = new Set();
  for (const p of allPlaces) {
    if (p.era) eras.add(p.era);
    for (const c of p.categories || []) cats.add(c);
  }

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

  const keepCat = catSel.value || 'all';
  catSel.innerHTML = `<option value="all">全部成因</option>${Array.from(cats)
    .sort((a, b) => a.localeCompare(b, 'zh-HK'))
    .map((c) => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`)
    .join('')}`;
  catSel.value = cats.has(keepCat) ? keepCat : 'all';

  const keepDist = distSel.value || 'all';
  distSel.innerHTML = `<option value="all">全港十八區</option>${HK_DISTRICTS.map(
    (d) => `<option value="${escapeHtml(d.district)}">${escapeHtml(d.region)} · ${escapeHtml(d.district)}</option>`
  ).join('')}`;
  distSel.value = keepDist;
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
    ['地名', place.name_zh],
    ['英文名', place.name_en],
    ['舊稱', (place.alt_names || []).join('、')],
    ['粵拼', place.jyutping],
    ['地區', `${place.region} ${place.district}`],
    ['提要', place.summary],
    ['史志考述', place.origin_story],
    [
      '異說辨析',
      (place.variant_theories || []).map((t) => `${t.title} ${t.detail} ${t.assessment || ''}`).join(' ')
    ],
    ['時間線', (place.timeline || []).map((t) => `${t.period} ${t.event}`).join(' ')],
    ['文獻出處', (place.sources || []).map((s) => `${s.title} ${s.publisher} ${s.note || ''}`).join(' ')],
    ['個人筆記', (record?.notes || []).map((n) => n.text).join(' ')],
    [
      '補充文獻',
      (record?.annotations || []).map((a) => `${a.title} ${a.publisher} ${a.note}`).join(' ')
    ]
  ];

  for (const [label, text] of fields) {
    const snippet = check(label, text);
    if (snippet) return { matched: true, hitField: snippet };
  }
  return { matched: false, hitField: '' };
}

export function renderIndexView({ allPlaces, recordsMap, userCoords, onOpenPlace, onLocatePlace }) {
  const query = document.getElementById('index-search').value.trim();
  const era = document.getElementById('filter-era').value;
  const category = document.getElementById('filter-category').value;
  const district = document.getElementById('filter-district').value;
  const status = document.getElementById('filter-status').value;
  const sort = document.getElementById('index-sort').value;

  const clearBtn = document.getElementById('btn-clear-search');
  clearBtn.classList.toggle('hidden', !query);

  const districtOrder = new Map(HK_DISTRICTS.map((d, i) => [d.district, i]));

  const filtered = [];
  for (const place of allPlaces) {
    const rec = recordsMap.get(place.id);
    if (era !== 'all' && place.era !== era) continue;
    if (category !== 'all' && !(place.categories || []).includes(category)) continue;
    if (district !== 'all' && place.district !== district) continue;

    if (status === 'explored' && !rec?.explored) continue;
    if (status === 'gps' && !rec?.gpsVerified) continue;
    if (status === 'annotated' && !((rec?.notes?.length || 0) + (rec?.annotations?.length || 0) > 0)) continue;
    if (status === 'bookmarked' && !rec?.bookmarked) continue;
    if (status === 'custom' && !place.isCustom) continue;
    if (status === 'unexplored' && rec?.explored) continue;

    const match = matchFullText(place, rec, query);
    if (!match.matched) continue;

    const distMeters = userCoords
      ? haversineMeters(userCoords.lat, userCoords.lng, place.lat, place.lng)
      : null;

    filtered.push({ place, rec, hitField: match.hitField, distMeters });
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
    return a.place.name_zh.localeCompare(b.place.name_zh, 'zh-HK');
  });

  document.getElementById('index-result-count').textContent = `符合條件共 ${filtered.length} 處地名`;

  const container = document.getElementById('index-results');
  if (filtered.length === 0) {
    container.innerHTML = `<div class="empty-state">未搵到符合條件嘅歷史地名，試下放寬篩選或更改關鍵字。</div>`;
    return;
  }

  container.innerHTML = filtered
    .map(({ place, rec, hitField, distMeters }) => {
      const noteCount = (rec?.notes?.length || 0) + (rec?.annotations?.length || 0);
      return `
        <article class="place-row-card" role="listitem" data-open-id="${escapeHtml(place.id)}">
          <div class="place-row-main">
            <div class="place-row-title-line">
              <h3 class="place-row-title">${escapeHtml(place.name_zh)}</h3>
              <span class="place-row-en">${escapeHtml(place.name_en || '')}</span>
            </div>
            <p class="place-row-summary">${escapeHtml(place.summary)}</p>
            <div class="place-row-tags">
              <span class="tag-pill tag-era">${escapeHtml(place.era)}</span>
              ${(place.categories || []).slice(0, 2).map((c) => `<span class="tag-pill">${escapeHtml(c)}</span>`).join('')}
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
