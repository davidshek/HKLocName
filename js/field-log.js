/* ==========================================================================
   field-log.js — Personal Field Journal, Photo Gallery & Custom Places Manager
   ========================================================================== */

import { escapeHtml, formatDateTime } from './geo-utils.js';

export function renderFieldLog({
  activeSubtab,
  allPlacesMap,
  customPlaces,
  recordsMap,
  photosList,
  callbacks
}) {
  // Update summary counters
  let exploredCount = 0;
  let gpsCount = 0;
  let notesAndAnnCount = 0;

  for (const rec of recordsMap.values()) {
    if (rec.explored) exploredCount += 1;
    if (rec.gpsVerified) gpsCount += 1;
    notesAndAnnCount += (rec.notes?.length || 0) + (rec.annotations?.length || 0);
  }

  document.getElementById('stat-explored').textContent = String(exploredCount);
  document.getElementById('stat-gps').textContent = String(gpsCount);
  document.getElementById('stat-notes').textContent = String(notesAndAnnCount);
  document.getElementById('stat-custom').textContent = String(customPlaces.length);

  const container = document.getElementById('field-content');

  if (activeSubtab === 'photos') {
    const sorted = [...photosList].sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
    if (!sorted.length) {
      container.innerHTML = `<div class="empty-state">尚未上載現場相片。打開任何地名檔案即可拍攝或從相簿附上實地照片。</div>`;
      return;
    }
    container.innerHTML = `
      <div class="photo-grid">
        ${sorted
          .map((p) => {
            const place = allPlacesMap.get(p.placeId);
            const title = place ? place.name_zh : '已刪除地名';
            return `
              <div class="photo-thumb-wrap" data-photo-id="${escapeHtml(p.id)}">
                <img src="${p.dataUrl}" alt="${escapeHtml(p.caption || title)}" />
              </div>
            `;
          })
          .join('')}
      </div>
    `;
    container.querySelectorAll('[data-photo-id]').forEach((wrap) => {
      wrap.addEventListener('click', () => {
        const photo = sorted.find((p) => p.id === wrap.dataset.photoId);
        if (photo) callbacks.onViewPhoto(photo);
      });
    });
    return;
  }

  if (activeSubtab === 'custom') {
    if (!customPlaces.length) {
      container.innerHTML = `
        <div class="empty-state">
          尚未建立個人自訂地名條目。<br/>
          點擊右上角「＋ 新增地名」或於地圖選點，即可記錄冷門古巷、石碑或街坊口述歷史。
        </div>
      `;
      return;
    }
    const sorted = [...customPlaces].sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
    container.innerHTML = sorted
      .map(
        (p) => `
        <article class="place-row-card" data-open-id="${escapeHtml(p.id)}">
          <div class="place-row-main">
            <div class="place-row-title-line">
              <h3 class="place-row-title">${escapeHtml(p.name_zh)}</h3>
              <span class="place-row-en">${escapeHtml(p.name_en || '')}</span>
            </div>
            <p class="place-row-summary">${escapeHtml(p.summary)}</p>
            <div class="place-row-tags">
              <span class="tag-pill tag-custom">自訂地名</span>
              <span class="tag-pill">${escapeHtml(p.district)}</span>
              <span class="tag-pill tag-era">${escapeHtml(p.era)}</span>
            </div>
          </div>
          <div class="place-row-side">
            <button type="button" class="chip-btn" data-edit-id="${escapeHtml(p.id)}">編輯</button>
            <button type="button" class="chip-btn" data-locate-id="${escapeHtml(p.id)}">定位</button>
          </div>
        </article>
      `
      )
      .join('');

    container.querySelectorAll('[data-open-id]').forEach((card) => {
      card.addEventListener('click', (e) => {
        if (e.target.closest('button')) return;
        callbacks.onOpenPlace(card.dataset.openId);
      });
    });
    container.querySelectorAll('[data-edit-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = customPlaces.find((c) => c.id === btn.dataset.editId);
        if (target) callbacks.onEditCustomPlace(target);
      });
    });
    container.querySelectorAll('[data-locate-id]').forEach((btn) => {
      btn.addEventListener('click', () => callbacks.onLocatePlace(btn.dataset.locateId));
    });
    return;
  }

  // Default subtab: 'timeline' — Chronological personal research log
  const entries = [];
  for (const rec of recordsMap.values()) {
    const place = allPlacesMap.get(rec.placeId);
    if (!place) continue;
    if (rec.explored && rec.visitedAt) {
      entries.push({
        time: rec.visitedAt,
        kind: rec.gpsVerified ? '實地 GPS 踏足' : '已收錄研讀',
        place,
        text: place.summary
      });
    }
    for (const n of rec.notes || []) {
      entries.push({
        time: n.createdAt,
        kind: '田野筆記',
        place,
        text: n.text
      });
    }
    for (const a of rec.annotations || []) {
      entries.push({
        time: a.createdAt,
        kind: '補充文獻',
        place,
        text: `${a.title}${a.note ? ` — ${a.note}` : ''}`
      });
    }
  }

  entries.sort((a, b) => (b.time || '').localeCompare(a.time || ''));

  if (!entries.length) {
    container.innerHTML = `
      <div class="empty-state">
        你的田野手記暫時為空。<br/>
        於地圖探索或考據索引打開任何香港地名，即可打卡收錄、寫下考察筆記或補充文獻出處。
      </div>
    `;
    return;
  }

  container.innerHTML = entries
    .map(
      (item) => `
      <article class="place-row-card" data-open-id="${escapeHtml(item.place.id)}">
        <div class="place-row-main">
          <div class="place-row-title-line">
            <h3 class="place-row-title">${escapeHtml(item.place.name_zh)}</h3>
            <span class="tag-pill ${item.kind.includes('GPS') || item.kind === '已收錄研讀' ? 'tag-explored' : 'tag-era'}">${escapeHtml(item.kind)}</span>
          </div>
          <p class="place-row-summary">${escapeHtml(item.text)}</p>
          <span class="district-pill">${escapeHtml(formatDateTime(item.time))} · ${escapeHtml(item.place.district)}</span>
        </div>
      </article>
    `
    )
    .join('');

  container.querySelectorAll('[data-open-id]').forEach((card) => {
    card.addEventListener('click', () => callbacks.onOpenPlace(card.dataset.openId));
  });
}
