# 《港名誌》HKLocName — 香港地名史志與田野手記（iPhone PWA）

一款純靜態、離線優先的 **iPhone PWA**，結合香港官方地圖與深度史志考據檔案，讓你一邊行走香港十八區、一邊探索附近歷史地名的典故來源，並長期記錄田野筆記、相片與補充文獻。

- **線上版（GitHub Pages HTTPS）**：[https://davidshek.github.io/HKLocName/](https://davidshek.github.io/HKLocName/)
- **目前版本**：`v3`（Service Worker 快取 `hklocname-v3`）

---

## 核心功能

- **全屏互動地圖＋附近歷史地名**：採用香港地政總署官方地圖 API（`mapapi.hkmapservice.gov.hk`）繁體中文底圖與航拍圖（附 OpenStreetMap 後備層），支援 GPS 定位、距離排序與純淨全屏模式。
- **全港十八區 54 處史志考據 ＋ 2,706 處地政總署官方總錄**：涵蓋 54 處深度考據（附異說辨析、時間線、關聯地名及權威出處），並全量整合地政總署測繪處《地理名稱》（`landsd_rcd_1648571595120_89752`）全部 2,706 處官方地名（居住地 1,613、地形 796、水文 297，共 19 細類）。
- **有內容先顯示（預設清淨地圖）**：預設地圖只顯示有內容地名（史志考據、自訂條目，以及你加上筆記／註解／相片或打卡收錄嘅官方地名）；數千處未有內容官方總錄預設隱藏，可於圖例按居住地／地形／水文隨時手動開啟（輕量 Canvas 渲染）。
- **考據索引與雙層官方分類檢索**：按收錄層級、官方地理大類／細類、十八區、歷史時期與狀態篩選，並支援橫跨正文、官方別名、GEO_ID、出處與個人筆記的全文搜尋與分頁瀏覽。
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

# 執行全部三項自動化驗證（資料庫出處與 2,706 處分類、PWA 規範與快取同步、ES Module 與 DOM）
python3 tests/validate_data.py && python3 tests/validate_pwa.py && python3 tests/validate_runtime.py
```

---

## 地圖與資料出處聲明

- **地圖與官方地名總錄**：香港官方地圖、航拍影像及《地理名稱》開放數據集（[data.gov.hk 資源 `e0701826-5756-423e-8a48-a5f0c5b2e5e7`](https://data.gov.hk/tc-data/dataset/hk-landsd-openmap-landsd-geographic-name/resource/e0701826-5756-423e-8a48-a5f0c5b2e5e7)／CSDI `landsd_rcd_1648571595120_89752`）由香港特別行政區政府地政總署提供；後備底圖由 OpenStreetMap 貢獻者提供。
- **史志出處**：內置地名考據均標註具體來源，包括明萬曆《粵大記》、清《新安縣志》、香港地方志中心、古物古蹟辦事處、香港記憶、香港政府檔案處、香港歷史博物館、香港公共圖書館數碼館藏等，並對具爭議說法如實並列異說辨析。
