# 專案交接（balance-beam）

## 目標與使用情境
- 產品：「黃銅天平代數」（英文：`Brass Balance`），目標族群為 7～12 歲（台灣國小一～六年級）與陪讀家長／老師。
- 透過黃銅原木實體物理天平建立「等號即平衡」與等量公理直覺，涵蓋認識平衡、兩側同減、平分求解（如 `2x + 3 = 11`）、兩側含未知數（`2x + 3 = x + 8`）共 14 關，以及可分享直達連結的自由出題模式。
- 裝置優先順序：全裝置響應式（手機直向單手操作、平板與桌機滑鼠／鍵盤並重），無硬體感測器依賴，100% 本機離線可用。

## 使用者已確認的偏好、專案例外及原因
- 2026-12-25 全自動授權：建立獨立倉 `peterkuo/balance-beam`（分支 `main`）、標記 `v001 · Beta`、完成驗收、本機提交、GitHub Pages 發布、透過投遞箱（`--queue`）登記公開目錄並完成收尾。
- 專案例外／延伸：
  - `tools/verify.mjs` 與 `tools/history.mjs` 除 `#feedback` 前綴外，額外精確白名單放行 `https://peterkuo.github.io/webApps/`（`#moreApps`，R042），其餘外部 `href`/`src` 仍嚴格禁止。
  - 首發為 `v001 · Beta`，`version.js` 保持 `const RELEASE = 'v001';`，頁首顯示純文字 `v001 · Beta by TaiOne`。
  - 數學算式區、SVG 天平與兩側運算鈕固定 `dir="ltr"`，保護 `ar` RTL 語系可讀性。

## 檔案分工、資料保存、版本與快取機制
- `index.html`、`style.css`：主畫面、SVG 天平、雙模式操作區、關卡選擇窗與說明彈窗。
- `levels.js`：14 關題庫、等量公理純函式、提示推導、砝碼分解與 `#` 分享連結解析／序列化。
- `locales.js`：完整 18 語系翻譯與語言偵測（`zh-TW`/`zh-CN`/`en`/`ja`/`ko`/`es`/`pt`/`fr`/`de`/`it`/`ru`/`tr`/`ar`/`hi`/`bn`/`id`/`vi`/`th`）。
- `app.js`：彈簧阻尼物理擺盪（`requestAnimationFrame`＋`visibilitychange` 暫停）、WebAudio 黃銅共鳴音效、SVG 繪製、錯誤邊界與安全持久化。
- `site.js`、`sw.js`、`download.js`、`versions.js`：瀏覽器自動查版與主畫面手動更新快取隔離、R037 `from=webApps` 支援、單檔下載、`history/` 按需載入、GoatCounter 統計（僅正式站）。
- 資料保存鍵：`balance-beam.language`、`balance-beam.state`（`schemaVersion: 1`，含已解關卡、最後關卡與音效開關）。所有讀寫包 `try/catch` 並直接呼叫 `localStorage.getItem/setItem/removeItem` 以相容歷史封存隔離。

## 單檔離線版產生與驗收、授權和素材來源
- `node tools/offline.mjs`（或 `prepare-preview.mjs`）內嵌樣式、`version.js`、`locales.js`、`levels.js`、`app.js` 與 MIT 授權全文產出 `offline.html`。
- `tools/icons.mjs` 以 Node.js 原生 zlib/crc32 4×4 超採樣繪製黃銅原木天平圖示（180/192/512 PNG），零第三方素材。
- 詳見 [docs/RIGHTS.md](RIGHTS.md) 與根目錄 `LICENSE`（MIT, Copyright (c) 2026 TaiOne）。

## 本次更新的通用偏好與範本同步狀態
- 查核日期：2026-12-25。開工前已完整閱讀 `webapp-kit/AGENTS.md`、`docs/TASTE.md`、`design.md`、`publishing.md`、`languages.md`、`legal.md` 與 `template/`。
- 全數對齊最新規範：80/20 主頁克制、R042 純文字 `by TaiOne`＋底部清單連結、全站統一意見許願箱連結、R053 主頁分享鍵、R034 粗體分段說明、R037 清單入口快取隔離、`#language` 最小寬度防截字、`tabular-nums` 不抖動、全域錯誤逃生列。

## 共用 webApps.html 與 GitHub 公開 webApps 目錄各自的登記及驗收狀態
- 待施工驗收與發布步驟完成後更新此處狀態。

## 本機預覽、測試、建置及發布指令
```sh
node tools/icons.mjs
node tools/prepare-preview.mjs
node --test tools/verify.mjs
node tools/preview.mjs
```
- 發布：於 `../webapp-kit` 執行 `node tools/publish-app.mjs balance-beam --publish --queue`（帶自己的鎖權杖）。

## GitHub 儲存庫、分支、Pages 來源、正式網址
- 儲存庫：`https://github.com/peterkuo/balance-beam`（公開，`main`）
- Pages 正式網址：`https://peterkuo.github.io/balance-beam/`
- 發布狀態：待推送與啟用 Pages（詳見收尾更新）。

## 統計、搜尋驗證及索引狀態
- GoatCounter 端點：`https://taione.goatcounter.com/count`，固定路徑 `/balance-beam/`，標題 `balance-beam`；排除查詢參數、片段、本機預覽與離線單檔。尚未設定 Google Search Console 驗證標籤。

## 已測項目與結果、實機待測項目
- `node --test tools/verify.mjs`：19/19 PASS（含 18 語系、離線單檔與白名單、R037 快取隔離、GoatCounter 隱私隔離、歷史封存隔離、14 關等量公理數學不變量、分享連結解析往返）。
- `node tools/stability-lint.mjs balance-beam --strict`：PASS（0 error, 0 warn）。
- `node tools/stability-smoke.mjs balance-beam`：PASS（5/5 gates：clean-load、corrupt-storage、3 viewports overflow、offline-mode、rapid-clicks）。
- 專屬無頭 Edge CDP E2E（7/7 suites）：0 console.error／0 pageerror／0 HTTP 4xx；驗證 `lvl-10`（`2x+3=11`）禁除提示 → `−2` → `−1` → Hint 分組虛線框（4 框） → `÷2` 求解 `x=4` 與 `localStorage` 保存、`lvl-1` 傾倒至歸零、`lvl-13`（`2x+3=x+8`）`−x` 求解、自由出題／復原／說明彈窗連結、1280×800／390×844／844×390、`de` 最長字串與 `ar` RTL 算式維持 LTR 且零水平溢位、直接以 `file://` 開啟 `offline.html` 切換繁中並解題。
- 視覺檢視：已人工檢視 `icons/app-512.png`、桌機 `1280×800`（`lvl-10` 初始與 `÷2` 提示分組）、手機 `390×844`（繁中與阿拉伯文 RTL）截圖，首屏完整呈現、無重疊與抖動。
- 實機待測：iPhone Safari／加入主畫面頂部清晰度與靜音撥片下音效、Android Chrome 安裝與多份行為、實機長按複製與 `Ctrl+S`/`⌘S` 下載重開。

## 已知限制與下一步
- `v001 · Beta` 待使用者試玩回饋與後續轉正前執行 5 角色黑盒假人驗貨（`PERSONA-QA.md`）。
- 可考量未來強化：`÷` 按下瞬間的慢動作分組動畫、負數或小數延伸關卡、家長印製題單匯出。
