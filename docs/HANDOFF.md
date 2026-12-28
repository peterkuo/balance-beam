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
- 目前版本：`v002 · Beta`（2026-12-26 依 `docs/REVIEW.md` 完成關鍵 Bug 與 Top 3 修繕）。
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
- **v002 修繕摘要（2026-12-26，對標 `docs/REVIEW.md`）**：
  - 修正 Sandbox 放第一塊 `x` 傾斜即誤判過關的邏輯漏洞（`levels.js` `solveState` 必驗左右平衡且非零、`app.js` 離開已解態重置 `solvedBannerShown`）。
  - 修正隱藏 `x` 時頂部 `#xValueDisplay` 明碼洩題問題（隱藏時顯示 `?` 並鎖定微調鈕，分享連結 `#mode=custom` 預設進入解題模式隱藏 `x`）。
  - 為 Sandbox 導入「開始解題 ⇄ 修改題目」兩段式切換（清盤開局、鎖定題目快照供 `#shareBtn` 分享原題、未配平題目拒絕產生壞連結並友善提示、大幅精簡手機首屏控件數）。
  - 補齊係數 `5`～`8` 除法支援與動態 `÷k` 按鈕，接活 `dividePreview` 讓 `÷d` hover/focus 即時預覽 SVG 虛線等分框並補齊分組分支移除點擊事件。
  - 關卡「重設」改為保留 `app.history` 可 Undo（R099）、`#nextCta` 移出 `.util-row` 消除過關跳動並補齊第 14 關破關「進入自由出題」收尾出口、補上 SVG 選中秤盤高亮、Top Layer `popover="manual"` Toast（R098）、鍵盤左右鍵切關，以及 18 語系 7 個新鍵值完整翻譯。
- `node --test tools/verify.mjs`：19/19 PASS（含 `solveState` 未平衡必為 `false`、`÷5`/`÷7` 演算與提示、18 語系、離線單檔 `v002`、R037 快取隔離、GoatCounter 隱私隔離、歷史封存隔離）。
- `node tools/stability-lint.mjs balance-beam`：PASS（0 error, 0 warn）。
- `node tools/stability-smoke.mjs balance-beam`：PASS（5/5 gates：clean-load、corrupt-storage、3 viewports overflow、offline-mode、rapid-clicks）。
- 實機待測：iPhone Safari／加入主畫面頂部清晰度與靜音撥片下音效、Android Chrome 安裝與多份行為、實機長按複製與 `Ctrl+S`/`⌘S` 下載重開。

## 已知限制與下一步
- `v001 · Beta` 待使用者試玩回饋與後續轉正前執行 5 角色黑盒假人驗貨（`PERSONA-QA.md`）。
- 可考量未來強化：`÷` 按下瞬間的慢動作分組動畫、負數或小數延伸關卡、家長印製題單匯出。

- 2026-12-27 (v003): 依 R105/R154 補齊 `[hidden] { display: none !important; }` / `#toast:not(:popover-open):not(.show)` 防護，`stability-lint` 0 錯誤與 `stability-smoke` 8/8 通過。

## 2026-12-28 · v004 · 修繕交接

- 舊分頁用整份快照覆寫過關進度。依 R204 分開寫入關卡位置與偏好，在 Web Locks 鎖內重讀並按關卡合併，其他分頁同步進度。兩頁先開，正反順序完成 01／02、重整、清除後再改偏好。自由出題兩邊同數 x 改提示係數與數量。說明內選語言、離線複製回退。另測單頁、雙頁並行完成相同或不同關卡。自由出題 x＝4 已解直接顯示答案。無 Web Locks 時比對存檔世代，測清除後寫入偏好再收到舊事件。
- 保留 v003 歷史及原有語系，修復版僅本機提交。待獨立驗收通過後由發布員更新 Pages 與上架。
- verify 與回歸 21 項通過，strict lint 0 error / 0 warn，smoke 8/8。Edge 1280×800、390×844 觸控模擬與單檔截圖，2.1 內評 95 分，零 P0／P1。
- R105、R110、R099、R053、R203 通過。首關右盤加 2、1 即完成，兩頁正反及並行測試均保留進度，自由出題 x＝4 顯示已解。補測停用 Web Locks、清除後延遲事件，進度維持零。手機秤盤數字較小，主要算式仍清楚。

## 2026-12-28 · v004 · 修繕交接

- [核心任務與測試範圍](../tools/test-profile.json)（R219、R220）
- 舊分頁用整份快照覆寫過關進度。依 R204 分開寫入關卡位置與偏好，在 Web Locks 鎖內重讀並按關卡合併，其他分頁同步進度。兩頁先開，正反順序完成 01／02、重整、清除後再改偏好。自由出題兩邊同數 x 改提示係數與數量。說明內選語言、離線複製回退。另測單頁、雙頁並行完成相同或不同關卡。自由出題 x＝4 已解直接顯示答案。無 Web Locks 時比對存檔世代，測清除後寫入偏好再收到舊事件。切換模式重建題目會清空盤面和復原堆疊。改為在分頁內分別保留自由出題和每一關，重點同頁籤無副作用。驗證 x+2 與 5、x+1 與 2 連續往返後仍能復原，手機放大盤底與砝碼數字。
- 保留 v003 歷史及原有語系，修復版僅本機提交。待獨立驗收通過後由發布員更新 Pages 與上架。
- verify 與回歸 22 項通過，strict lint 0 error / 0 warn，smoke 8/8。Edge 1280×800、390×844 觸控模擬與單檔截圖，2.1 內評 92 分，零 P0／P1。
- R105、R110、R099、R053、R203 通過。重按原模式、來回切換及復原保留兩組題目。22 組視窗與 DPR 測試含單檔。844×390 盤底與砝碼文字框分別 18px、14px，極矮畫面操作後仍需回捲看完整等式。音效實聽 18 組待實機，實物秤重 N/A。
