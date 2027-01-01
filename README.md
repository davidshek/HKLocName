# 《港名誌》HKLocName — 香港地名史志與田野手記（iPhone PWA）

一款純靜態、離線優先的 **iPhone PWA**，結合香港官方地圖與深度史志考據檔案，讓你一邊行走香港十八區、一邊探索附近歷史地名的典故來源，並長期記錄田野筆記、相片與補充文獻。

- **線上版（GitHub Pages HTTPS）**：[https://davidshek.github.io/HKLocName/](https://davidshek.github.io/HKLocName/)
- **目前版本**：`v7`（Service Worker 快取 `hklocname-v7`）

---

## 核心功能

- **全屏互動地圖＋附近歷史地名**：採用香港地政總署官方地圖 API（`mapapi.hkmapservice.gov.hk`）繁體中文底圖與航拍圖（附 OpenStreetMap 後備層），支援解鎖至 **`z=22`** 高倍率縮放（地政總署原生高清 `z=20` ＋無白磚超放大）、GPS 定位、距離排序與純淨全屏模式。
- **全港十八區 54 處史志考據 ＋ 2,706 處地政總署官方總錄 ＋ 24 個政府開放數據集 ＋ OpenStreetMap 民間地貌與 Overpass 探索器**：
  - 核心預載：54 處深度考據（附異說辨析、時間線、關聯地名、權威出處，並按饒玖才十二大類與《香港志》建置脈絡分類）＋ 地政總署《地理名稱》（`landsd_rcd_1648571595120_89752`）全部 2,706 處官方地名（3 大類 × 19 細類）。
  - 11 個按需懶載入探索資料包（`data/packs/`，共 9,646 筆記錄，亦可於「檔案備份」頁一鍵離線預載）：涵蓋 7 個政府文物／鄉村／山野包（5,503 筆）、地政總署 230 個三角網測站／標高柱（`geodetic_trig.json`）、99 處公眾休憩空間＋416 支多功能智慧燈柱（`urban_civic.json`），以及 2 個 OpenStreetMap 民間自然地貌與歷史遺跡包（3,398 筆）。
- **App 內建 Overpass 即時探索器**：設於「考據索引」子分頁，一鍵查詢全港任意 OSM 標籤或自訂 Overpass QL，支援整批結果標示地圖、匯出 UTF-8 CSV 與標準 GeoJSON、IndexedDB 查詢快取及一鍵收錄為個人自訂地名。
- **香港地名學四層分類檢索**：結合地政總署雙層分類、OSM 標籤、粵語地名通名（灣／環／澳／港、山／嶺／坳、村／圍／墟／約等），以及饒玖才十二大命名成因與《香港志：自然・建置與地區概況》建置脈絡。
- **14 套香港歷史舊地圖（1889–1970）＋ 規劃署 2018–2025 土地用途網格（10 米分辨率）**：直連地政總署 CSDI `MapServer/export` 疊加 14 套歷史地圖，以及規劃署 CSDI `MapServer/WMSServer` 疊加 2018–2025 共 8 年全港土地用途網格（均為 0 KB 靜態體積，配獨立透明度滑桿與官方色彩圖例）。
- **有內容先顯示 ＋ 三大情境一鍵切換**：預設地圖保持清淨，僅顯示有內容條目；可於圖層面板一鍵切換「地名考據」、「古蹟文物」、「山野郊遊（含 230 個標高柱）」或個別開關 36 個探索圖層。
- **本地離線田野手記（IndexedDB）**：支援實地 GPS 踏足打卡、手動收錄、撰寫多則個人筆記、上載自動壓縮現場相片、為內置地名補充文獻註解、在地圖選點新增自訂地名，以及一鍵匯出／還原 JSON 備份包與 Markdown 筆記。
- **香港史志檔案美學**：宣紙淺色與「夜讀墨卷」深色模式，針對 iPhone 窄屏與 Safe Area 最佳化。

---

## iPhone 安裝與使用

1. 使用 iPhone **Safari** 開啟 [https://davidshek.github.io/HKLocName/](https://davidshek.github.io/HKLocName/)。
2. 點選底部「**分享**」按鈕 → 選擇「**加入主畫面**」。
3. 從主畫面開啟《港名誌》，允許定位權限即可享受全屏體驗、實地 GPS 打卡與離線查閱。

---

## 本機開發預覽與自動化驗證

```bash
# 啟動零依賴本機預覽伺服器（http://127.0.0.1:8765/）
python3 scripts/serve.py --port 8765

# 重新從香港空間數據共享平台（CSDI WFS）同步地政總署官方總錄
python3 scripts/import_landsd_gazetteer.py

# 重新從 data.gov.hk / CSDI / AFCD 同步全部 24 個政府開放數據集（生成 7 個 data/packs/*.json）
python3 scripts/import_opendata_packs.py

# 重新從 OpenStreetMap Overpass API 同步 2 個香港自然地貌與民間歷史遺跡離線包（ODbL）
python3 scripts/import_osm_packs.py

# 重新同步地政總署 230 個三角網測站（標高柱）、99 處公眾休憩空間與 416 支智慧燈柱
python3 scripts/import_geodetic_trig.py && python3 scripts/import_urban_civic.py

# 執行全部三項自動化驗證（54 史志 + 2,706 總錄 + 11 資料包、PWA 規範與快取同步、ES Module 與 DOM）
PYTHONDONTWRITEBYTECODE=1 python3 tests/validate_data.py && PYTHONDONTWRITEBYTECODE=1 python3 tests/validate_pwa.py && PYTHONDONTWRITEBYTECODE=1 python3 tests/validate_runtime.py
```

---

## 地圖與資料出處聲明

- **地圖、官方地名總錄與大地測量／市區數據**：香港官方地圖、航拍影像、14 套 1889–1970 歷史舊地圖、《地理名稱》總錄（CSDI `landsd_rcd_1648571595120_89752`）、《大地測量控制站數據庫》（`landsd_rcd_1637226129981_91080`）、《公眾休憩空間》（`landsd_rcd_1637304969323_68704`）及《多功能智慧燈柱定位裝置》（`landsd_rcd_1637304187229_53696`）由地政總署提供；2018–2025《土地用途網格》由規劃署經 CSDI 提供；後備底圖由 OpenStreetMap 貢獻者提供。
- **歷史文物與山野郊遊開放數據**：24 個政府開放數據集分別來自古物古蹟辦事處（AMO）、發展局（DEVB）、文化體育及旅遊局（CSTB）、民政事務總署（HAD）及漁農自然護理署（AFCD），經 [data.gov.hk](https://data.gov.hk/tc/) 與 [CSDI 空間數據共享平台](https://portal.csdi.gov.hk/) 發布，各資料包均附完整官方來源連結。
- **OpenStreetMap 與 Overpass 數據**：離線 OSM 民間地貌／歷史遺跡包及即時 Overpass 探索結果版權屬 **© OpenStreetMap contributors**，依 [ODbL 授權條款](https://www.openstreetmap.org/copyright) 發布。
- **史志出處與地名學分類參考**：內置地名考據均標註具體來源（《粵大記》、《新安縣志》、香港地方志中心、古蹟辦、香港記憶、政府檔案處等），並對具爭議說法如實並列異說辨析；地名命名成因十二大類與粵語地名通名結構參考饒玖才《香港地名探索》（1998）與《香港的地名與地方歷史》（2011–2012），建置與地區脈絡參考香港地方志中心《香港志：自然・建置與地區概況 人口》（中華書局，2023）。
