# 《港名誌》HKLocName — 香港地名史志與田野手記（iPhone PWA）

一款純靜態、離線優先的 **iPhone PWA**，結合香港官方地圖與深度史志考據檔案，讓你一邊行走香港十八區、一邊探索附近歷史地名的典故來源，並長期記錄田野筆記、相片與補充文獻。

- **線上版（GitHub Pages HTTPS）**：[https://davidshek.github.io/HKLocName/](https://davidshek.github.io/HKLocName/)
- **目前版本**：`v4`（Service Worker 快取 `hklocname-v4`）

---

## 核心功能

- **全屏互動地圖＋附近歷史地名**：採用香港地政總署官方地圖 API（`mapapi.hkmapservice.gov.hk`）繁體中文底圖與航拍圖（附 OpenStreetMap 後備層），支援 GPS 定位、距離排序與純淨全屏模式。
- **全港十八區 54 處史志考據 ＋ 2,706 處地政總署官方總錄 ＋ 24 個政府開放數據集**：
  - 核心預載：54 處深度考據（附異說辨析、時間線、關聯地名及權威出處）＋ 地政總署《地理名稱》（`landsd_rcd_1648571595120_89752`）全部 2,706 處官方地名（3 大類 × 19 細類）。
  - 7 個按需懶載入探索資料包（`data/packs/`，共 5,503 筆記錄，亦可於「檔案備份」頁一鍵離線預載）：涵蓋古蹟辦法定古蹟（174）、文物徑（126 站＋106 線段）、考古地點（227）、孫中山史蹟徑（16）、已評級歷史建築（1,182）、古樹名木與石牆樹（738）、鄉村／墟鎮分界（696）、歷史區界（36）、漁護署郊野公園遠足徑（168）、香港地質公園路線（16）、封閉山徑即時警示、25 個郊野公園、景點／觀景台／露營場地／樹木研習徑，以及 1,622 項郊野補給設施（標距柱、加水站、洗手間、涼亭、小食亭、燒烤場、遊客中心）。
- **14 套香港歷史舊地圖疊加（1889–1970）**：直連地政總署 CSDI `MapServer/export` 疊加 1889 維多利亞城至 1970 九龍半島等 14 套官方歷史地圖，配透明度滑桿與一鍵定位。
- **有內容先顯示 ＋ 三大情境一鍵切換**：預設地圖保持清淨，僅顯示有內容條目；可於圖層面板一鍵切換「地名考據」、「古蹟文物」、「山野郊遊」或個別開關 23 個探索圖層。
- **多主題考據索引與雙層官方分類檢索**：按收錄層級、官方地理大類／細類、十八區、歷史時期與狀態篩選，並支援橫跨正文、官方別名、GEO_ID、出處與個人筆記的全文搜尋與分頁瀏覽。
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

# 執行全部三項自動化驗證（54 史志 + 2,706 總錄 + 7 資料包、PWA 規範與快取同步、ES Module 與 DOM）
python3 tests/validate_data.py && python3 tests/validate_pwa.py && python3 tests/validate_runtime.py
```

---

## 地圖與資料出處聲明

- **地圖與官方地名總錄**：香港官方地圖、航拍影像、14 套 1889–1970 歷史舊地圖及《地理名稱》開放數據集（[data.gov.hk 資源 `e0701826-5756-423e-8a48-a5f0c5b2e5e7`](https://data.gov.hk/tc-data/dataset/hk-landsd-openmap-landsd-geographic-name/resource/e0701826-5756-423e-8a48-a5f0c5b2e5e7)／CSDI `landsd_rcd_1648571595120_89752`）由香港特別行政區政府地政總署提供；後備底圖由 OpenStreetMap 貢獻者提供。
- **歷史文物與山野郊遊開放數據**：24 個政府開放數據集分別來自古物古蹟辦事處（AMO）、發展局（DEVB）、文化體育及旅遊局（CSTB）、民政事務總署（HAD）及漁農自然護理署（AFCD），經 [data.gov.hk](https://data.gov.hk/tc/) 與 [CSDI 空間數據共享平台](https://portal.csdi.gov.hk/) 發布，各資料包均附完整官方來源連結。
- **史志出處**：內置地名考據均標註具體來源，包括明萬曆《粵大記》、清《新安縣志》、香港地方志中心、古物古蹟辦事處、香港記憶、香港政府檔案處、香港歷史博物館、香港公共圖書館數碼館藏等，並對具爭議說法如實並列異說辨析。
