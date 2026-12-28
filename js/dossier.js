/* ==========================================================================
   dossier.js — Deep Research Dossier, LandsD Gazetteer & Heritage/Hiking Drawer
   ========================================================================== */

import {
  escapeHtml,
  formatDateTime,
  formatDistance,
  haversineMeters,
  labelForGeoClass,
  labelForGeoType,
  sanitizeUrl
} from './geo-utils.js';
import { compressImageFile } from './photo-utils.js';

export function renderDossier({
  containerEl,
  place,
  record,
  photos,
  allPlacesMap,
  userCoords,
  gpsRadius,
  callbacks
}) {
  const distMeters = userCoords
    ? haversineMeters(userCoords.lat, userCoords.lng, place.lat, place.lng)
    : null;
  const withinGps = distMeters != null && distMeters <= gpsRadius;

  const altNamesHtml = place.alt_names?.length
    ? `<p class="alt-names-line"><strong>舊稱／官方別名：</strong>${place.alt_names.map(escapeHtml).join('、')}</p>`
    : '';

  const categoryBadges = (place.categories || [])
    .map((c) => `<span class="tag-pill">${escapeHtml(c)}</span>`)
    .join('');

  const etymologyBadges = (place.etymology_classes || [])
    .map((c) => `<span class="tag-pill tag-etymology">${escapeHtml(c)}</span>`)
    .join('');

  const chronicleBadge = place.chronicle_context
    ? `<span class="tag-pill tag-chronicle">${escapeHtml(place.chronicle_context)}</span>`
    : '';

  const officialGeoBadge = place.place_class
    ? `<span class="tag-pill tag-geo-${escapeHtml(place.place_class.toLowerCase())}">${escapeHtml(labelForGeoClass(place.place_class))} · ${escapeHtml(labelForGeoType(place.place_type))}</span>`
    : '';

  const geoIdBadge = place.geo_name_id
    ? `<span class="jyutping-pill">GEO_ID #${escapeHtml(place.geo_name_id)}</span>`
    : '';

  let statusBadge = '';
  if (place.isCustom) {
    statusBadge = `<span class="tag-pill tag-custom">自訂條目</span>`;
  } else if (place.tier === 'gazetteer') {
    statusBadge = `<span class="tag-pill">地政總署官方總錄</span>`;
  }
  if (record?.gpsVerified) {
    statusBadge += `<span class="tag-pill tag-explored">實地 GPS 踏足</span>`;
  } else if (record?.explored) {
    statusBadge += `<span class="tag-pill tag-explored">已收錄研讀</span>`;
  }

  let checkInLabel = withinGps ? '實地 GPS 踏足打卡' : '標記已探索／已收錄';
  if (record?.gpsVerified) {
    checkInLabel = '已完成實地 GPS 踏足（點擊取消）';
  } else if (record?.explored && withinGps) {
    checkInLabel = '升級為實地 GPS 踏足打卡';
  } else if (record?.explored) {
    checkInLabel = '已收錄（點擊取消標記）';
  }

  const safeOfficialImage = sanitizeUrl(place.image_url);
  const officialImageHtml = safeOfficialImage
    ? `
      <div class="official-photo-wrap">
        <img src="${escapeHtml(safeOfficialImage)}" alt="${escapeHtml(place.name_zh)}" loading="lazy" onerror="this.parentElement.style.display='none'" />
      </div>
    `
    : '';

  const safeDetailUrl = sanitizeUrl(place.detail_url);
  const detailLinkHtml = safeDetailUrl
    ? `<p style="margin:10px 0 0;"><a class="source-link" href="${escapeHtml(safeDetailUrl)}" target="_blank" rel="noopener noreferrer">查閱官方詳情頁面 ↗</a></p>`
    : '';

  const originSectionHtml =
    place.tier === 'gazetteer'
      ? `
        <section class="dossier-section">
          <h3>地政總署官方地理檔案</h3>
          <div class="gazetteer-notice">
            <p>此地名收錄自香港地政總署測繪處《地理名稱》開放數據集（官方分類：<strong>${escapeHtml(labelForGeoClass(place.place_class))} · ${escapeHtml(labelForGeoType(place.place_type))}</strong>，座標 <code>${place.lat.toFixed(5)}, ${place.lng.toFixed(5)}</code>）。</p>
            <p>目前尚未內置史志故事（嚴守絕不虛構原則）。你可於下方撰寫個人田野筆記、上載現場相片、標記打卡或補充文獻考證出處——<strong>一旦加入內容，此地名將自動顯示於預設地圖</strong>。</p>
          </div>
        </section>
      `
      : `
        <section class="dossier-section">
          <h3>${place.tier === 'curated' ? '地名由來與史志考述' : '官方檔案資料'}</h3>
          ${officialImageHtml}
          <p class="dossier-prose">${escapeHtml(place.origin_story)}</p>
          ${detailLinkHtml}
        </section>
      `;

  const theoriesHtml = place.variant_theories?.length
    ? `
      <section class="dossier-section">
        <h3>異說辨析與學界考證</h3>
        ${place.variant_theories
          .map(
            (t) => `
          <div class="theory-card">
            <h4 class="theory-title">${escapeHtml(t.title)}</h4>
            <p class="theory-detail">${escapeHtml(t.detail)}</p>
            ${t.assessment ? `<p class="theory-assess">考證評註：${escapeHtml(t.assessment)}</p>` : ''}
          </div>
        `
          )
          .join('')}
      </section>
    `
    : '';

  const timelineHtml = place.timeline?.length
    ? `
      <section class="dossier-section">
        <h3>歷史時間線</h3>
        <ol class="timeline-list">
          ${place.timeline
            .map(
              (item) => `
            <li class="timeline-item">
              <span class="timeline-period">${escapeHtml(item.period)}</span>
              <p class="timeline-event">${escapeHtml(item.event)}</p>
            </li>
          `
            )
            .join('')}
        </ol>
      </section>
    `
    : '';

  const relatedPlaces = (place.related_ids || [])
    .map((id) => allPlacesMap.get(id))
    .filter(Boolean);

  const relatedHtml = relatedPlaces.length
    ? `
      <section class="dossier-section">
        <h3>相關鄰近與史脈地名串聯</h3>
        <div class="related-chips">
          ${relatedPlaces
            .map(
              (rp) => `
            <button type="button" class="related-chip" data-open-place="${escapeHtml(rp.id)}">
              ${escapeHtml(rp.name_zh)} · ${escapeHtml(rp.district)}
            </button>
          `
            )
            .join('')}
        </div>
      </section>
    `
    : '';

  const officialSources = (place.sources || [])
    .map((s) => {
      const safeUrl = sanitizeUrl(s.url);
      return `
        <li class="source-item">
          <div class="source-item-head">
            <span class="source-title">${escapeHtml(s.title)}</span>
            <span class="source-pub">${escapeHtml(s.publisher || '')}</span>
          </div>
          ${s.note ? `<p class="source-note">${escapeHtml(s.note)}</p>` : ''}
          ${safeUrl ? `<a class="source-link" href="${escapeHtml(safeUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(safeUrl)}</a>` : ''}
        </li>
      `;
    })
    .join('');

  const userAnnotations = (record?.annotations || [])
    .map((a) => {
      const safeUrl = sanitizeUrl(a.url);
      return `
        <li class="source-item">
          <div class="source-item-head">
            <span class="source-title">[個人補充] ${escapeHtml(a.title)}</span>
            <button type="button" class="chip-btn" data-del-annotation="${escapeHtml(a.id)}">刪除</button>
          </div>
          <p class="source-note">${escapeHtml(a.publisher || '個人考證')}${a.note ? `：${escapeHtml(a.note)}` : ''}</p>
          ${safeUrl ? `<a class="source-link" href="${escapeHtml(safeUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(safeUrl)}</a>` : ''}
        </li>
      `;
    })
    .join('');

  const notesListHtml = (record?.notes || []).length
    ? record.notes
        .map(
          (n) => `
        <div class="note-item">
          <div class="note-meta">
            <span>${escapeHtml(formatDateTime(n.createdAt))}</span>
            <button type="button" class="chip-btn" data-del-note="${escapeHtml(n.id)}">刪除</button>
          </div>
          <p class="note-text">${escapeHtml(n.text)}</p>
        </div>
      `
        )
        .join('')
    : '<p class="helper-note">尚未撰寫田野筆記，隨時記錄你的現場觀察、街坊口述或行程心得。</p>';

  const photosHtml = photos.length
    ? `
      <div class="photo-grid">
        ${photos
          .map(
            (p) => `
          <div class="photo-thumb-wrap">
            <img src="${p.dataUrl}" alt="${escapeHtml(p.caption || place.name_zh)}" data-view-photo="${escapeHtml(p.id)}" />
            <button type="button" class="photo-del-btn" data-del-photo="${escapeHtml(p.id)}" aria-label="刪除相片">×</button>
          </div>
        `
          )
          .join('')}
      </div>
    `
    : '';

  containerEl.innerHTML = `
    <div class="dossier-header">
      <div class="dossier-kicker">
        <span class="tag-pill">${escapeHtml(place.region)} · ${escapeHtml(place.district)}</span>
        ${officialGeoBadge}
        ${place.era && place.tier !== 'gazetteer' ? `<span class="tag-pill tag-era">${escapeHtml(place.era)}</span>` : ''}
        ${statusBadge}
        ${distMeters != null ? `<span class="dist-badge">距目前位置 ${escapeHtml(formatDistance(distMeters))}</span>` : ''}
      </div>
      <h2 id="dossier-title" class="dossier-title">${escapeHtml(place.name_zh)}</h2>
      <div class="dossier-subtitle">
        ${place.name_en ? `<span>${escapeHtml(place.name_en)}</span>` : ''}
        ${place.jyutping ? `<span class="jyutping-pill">${escapeHtml(place.jyutping)}</span>` : ''}
        ${geoIdBadge}
      </div>
      ${altNamesHtml}
      ${etymologyBadges || chronicleBadge || categoryBadges ? `<div class="place-row-tags" style="margin-top:8px;">${etymologyBadges}${chronicleBadge}${categoryBadges}</div>` : ''}
      <div class="dossier-action-bar">
        <button id="btn-dossier-checkin" class="${record?.explored ? 'btn-secondary' : 'btn-primary'} btn-sm" type="button">
          ${escapeHtml(checkInLabel)}
        </button>
        ${place.isCustom ? `<button id="btn-dossier-edit-custom" class="btn-secondary btn-sm" type="button">編輯自訂條目</button>` : ''}
      </div>
      ${record?.visitedAt ? `<p class="helper-note">最近打卡／收錄：${escapeHtml(formatDateTime(record.visitedAt))}</p>` : ''}
    </div>

    ${originSectionHtml}
    ${theoriesHtml}
    ${timelineHtml}
    ${relatedHtml}

    <section class="dossier-section">
      <h3>
        <span>文獻出處與個人考證註解</span>
        <button id="btn-toggle-ann-form" class="chip-btn" type="button">＋ 補充文獻</button>
      </h3>
      <ul class="source-list">
        ${officialSources}
        ${userAnnotations}
      </ul>
      <form id="form-add-annotation" class="inline-form hidden">
        <input id="ann-title" type="text" required placeholder="文獻／書目／碑記標題 *" />
        <input id="ann-publisher" type="text" placeholder="機構／作者／出處（例如：饒玖才《香港地名探索》）" />
        <input id="ann-url" type="url" placeholder="可查證網址（選填，https://...）" />
        <textarea id="ann-note" rows="2" placeholder="補充摘要或頁碼註記"></textarea>
        <button class="btn-primary btn-sm" type="submit">儲存補充文獻</button>
      </form>
    </section>

    <section class="dossier-section">
      <h3>個人田野手記與現場相片</h3>
      <div>${notesListHtml}</div>
      <form id="form-add-note" class="inline-form">
        <textarea id="field-note-input" rows="3" required placeholder="寫下實地考察見聞、舊街牌線索或行山紀錄…"></textarea>
        <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center;">
          <button class="btn-primary btn-sm" type="submit">新增筆記</button>
          <label class="btn-secondary btn-sm file-input-label">
            <span>＋ 上載現場相片</span>
            <input id="field-photo-input" type="file" accept="image/*" hidden />
          </label>
        </div>
      </form>
      ${photosHtml}
    </section>
  `;

  containerEl.querySelector('#btn-dossier-checkin')?.addEventListener('click', () => {
    callbacks.onToggleCheckIn(place, withinGps);
  });

  containerEl.querySelector('#btn-dossier-edit-custom')?.addEventListener('click', () => {
    callbacks.onEditCustomPlace(place);
  });

  containerEl.querySelectorAll('[data-open-place]').forEach((btn) => {
    btn.addEventListener('click', () => {
      callbacks.onOpenPlace(btn.dataset.openPlace);
    });
  });

  const annForm = containerEl.querySelector('#form-add-annotation');
  containerEl.querySelector('#btn-toggle-ann-form')?.addEventListener('click', () => {
    annForm?.classList.toggle('hidden');
  });

  annForm?.addEventListener('submit', (e) => {
    e.preventDefault();
    const title = containerEl.querySelector('#ann-title').value.trim();
    const publisher = containerEl.querySelector('#ann-publisher').value.trim();
    const url = containerEl.querySelector('#ann-url').value.trim();
    const note = containerEl.querySelector('#ann-note').value.trim();
    if (!title) return;
    callbacks.onAddAnnotation(place.id, { title, publisher, url, note });
  });

  containerEl.querySelectorAll('[data-del-annotation]').forEach((btn) => {
    btn.addEventListener('click', () => {
      callbacks.onDeleteAnnotation(place.id, btn.dataset.delAnnotation);
    });
  });

  containerEl.querySelector('#form-add-note')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const text = containerEl.querySelector('#field-note-input').value.trim();
    if (!text) return;
    callbacks.onAddNote(place.id, text);
  });

  containerEl.querySelectorAll('[data-del-note]').forEach((btn) => {
    btn.addEventListener('click', () => {
      callbacks.onDeleteNote(place.id, btn.dataset.delNote);
    });
  });

  containerEl.querySelector('#field-photo-input')?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageFile(file);
      const caption = window.prompt('為現場相片加上簡短說明（可留空）：', `${place.name_zh} 現場紀錄`) ?? '';
      callbacks.onAddPhoto(place.id, {
        dataUrl: compressed.dataUrl,
        caption: caption.trim()
      });
    } catch (err) {
      callbacks.onError(err.message || '無法處理相片');
    } finally {
      e.target.value = '';
    }
  });

  containerEl.querySelectorAll('[data-view-photo]').forEach((img) => {
    img.addEventListener('click', () => {
      const target = photos.find((p) => p.id === img.dataset.viewPhoto);
      if (target) callbacks.onViewPhoto(target);
    });
  });

  containerEl.querySelectorAll('[data-del-photo]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      callbacks.onDeletePhoto(place.id, btn.dataset.delPhoto);
    });
  });
}
