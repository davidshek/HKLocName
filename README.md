# 《港名誌》HKLocName — 香港地名史志與田野手記（iPhone PWA）

一款純靜態、離線優先的 **iPhone PWA**，結合香港官方地圖與深度史志考據檔案，讓你一邊行走香港十八區、一邊探索附近歷史地名的典故來源，並長期記錄田野筆記、相片與補充文獻。

- **線上版（GitHub Pages HTTPS）**：[https://davidshek.github.io/HKLocName/](https://davidshek.github.io/HKLocName/)
- **目前版本**：`v2`（Service Worker 快取 `hklocname-v2`）

---

## 核心功能

- **全屏互動地圖＋附近歷史地名**：採用香港地政總署官方地圖 API（`mapapi.hkmapservice.gov.hk`）繁體中文底圖與航拍圖（附 OpenStreetMap 後備層），支援 GPS 定位、距離排序與純淨全屏模式。
- **全港十八區 54 處考據條目**：涵蓋港島、九龍、新界及離島每區 3 處精選歷史地名、古街與古村，每條附中英文名、舊稱、粵拼讀音、**異說辨析**、**歷史時間線**、**關聯地名串聯**及可查證權威出處。
- **考據索引與全文檢索**：按歷史時期、地名成因、十八區、收錄／筆記狀態篩選，並支援橫跨正文、異說、出處與個人筆記的全文搜尋。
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

# 執行全部三項自動化驗證（資料庫出處、PWA 規範與快取同步、ES Module 與 DOM）
python3 tests/validate_data.py && python3 tests/validate_pwa.py && python3 tests/validate_runtime.py
```

---

## 地圖與資料出處聲明

- **地圖資料**：香港官方地圖及航拍影像由香港特別行政區政府地政總署 CSDI 開放地圖 API 提供（`mapapi.hkmapservice.gov.hk`）；後備底圖由 OpenStreetMap 貢獻者提供。
- **史志出處**：內置地名考據均標註具體來源，包括明萬曆《粵大記》、清《新安縣志》、香港地方志中心、古物古蹟辦事處、香港記憶、香港政府檔案處、香港歷史博物館、香港公共圖書館數碼館藏等，並對具爭議說法如實並列異說辨析。
