# balance-beam 專案規則

此為獨立的 GitHub Pages Web App（公開儲存庫 `peterkuo/balance-beam`，分支 `main`，顯示名稱「黃銅天平代數」／`Brass Balance`）。開工前先讀 `../webapp-kit/AGENTS.md` 及其共用章節，並依序讀本專案 `README.md`、`docs/HANDOFF.md`、`docs/KNOWLEDGE.md`（必先讀完第一層與第二層，絕不擅改真人原話與憲法）、`docs/RIGHTS.md` 與 Git 工作區。使用繁體中文（台灣）。

## 本專案特有需求與約定

- **版號與 Beta 標記**：`version.js` 嚴格保持 `const RELEASE = 'v001';`（符合三位數標準格式），頁首於 `#version` 旁以純文字不可點擊呈現 `· Beta` 與 `by TaiOne`（`v001 · Beta by TaiOne`，R042）。轉正移除 `Beta` 前須通過 `webapp-kit/docs/PERSONA-QA.md` 5 角色黑盒假人驗貨。
- **美學與物理**：嚴格遵守 `webapp-kit/docs/TASTE.md`（極簡無印 × 黃銅原木實體教具質感、零 emoji 充當主介面圖示、零外部 CDN、`tabular-nums` 等寬數字不抖動、大按鈕 ≥ 44px、尊重 `prefers-reduced-motion`）。
- **離線與歷史封存相容**：`app.js` 僅直接呼叫 `localStorage.getItem` / `setItem` / `removeItem`（勿呼叫 `clear()` 或指派別名），讓 `tools/history.mjs` 可安全進行版本儲存隔離。`tools/verify.mjs` 與 `tools/history.mjs` 僅白名單放行 `#feedback` 與 `#moreApps` 兩個明確外連。
- **RTL 與數學算式**：阿拉伯文（`ar`）模式下整頁切換 `dir="rtl"`，但天平 SVG、方程式讀數（`2x + 3 = 11`）、砝碼與兩側操作按鈕固定 `dir="ltr"` 以免算式翻轉。
- **分享歸類（R053）**：屬互動解題與可分享自訂題目型工具，分享鍵置於頁首右上角，產出含 `#level=<n>` 或 `#mode=custom&lx=...&ln=...&rx=...&rn=...&x=...` 的直達連結。
- **開發與驗證指令**：
  - `node tools/icons.mjs`（僅首次或加 `--force` 重繪圖示）
  - `node tools/prepare-preview.mjs`
  - `node --test tools/verify.mjs`
  - `node tools/preview.mjs`
  - 跨工具靜態與無頭測試：`cd ../webapp-kit && node tools/stability-lint.mjs balance-beam`、`node tools/stability-smoke.mjs balance-beam`
