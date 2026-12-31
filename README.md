<p align="center">
  <img src="assets/logo/logo-mark.svg" alt="亂入中 Breaking Doodles" width="84" />
</p>

<h1 align="center">亂入中 Breaking Doodles｜QR Code 產生器</h1>

<p align="center">
  給工作人員和各組作品團隊，貼上網址就能做出展覽風格的 QR Code。<br />
  <strong>資料不離開瀏覽器，不用安裝軟體。</strong>
</p>

<p align="center">
  <img alt="PNG / SVG" src="https://img.shields.io/badge/Output-PNG_%2F_SVG-40c2c2?style=flat-square" />
  <img alt="ES Modules" src="https://img.shields.io/badge/Frontend-ES_Modules-40c2c2?style=flat-square&logo=javascript&logoColor=white" />
  <img alt="Build not needed" src="https://img.shields.io/badge/Build-not_needed-e35097?style=flat-square" />
  <img alt="GitHub Pages" src="https://img.shields.io/badge/GitHub_Pages-auto_deploy-2088FF?style=flat-square&logo=githubactions&logoColor=white" />
</p>

<p align="center">
  <a href="https://breaking-doodles.github.io/qr-maker/"><strong>開啟 QR Code 產生器</strong></a>　·　
  <a href="#能做什麼">能做什麼</a>　·　
  <a href="#快速開始">快速開始</a>　·　
  <a href="#專案結構">專案結構</a>　·　
  <a href="#維護">維護</a>
</p>

![QR Code 產生器](docs/images/page.jpg)

---

## 能做什麼

| | 功能 | 說明 |
|---|---|---|
| 📱 | **即時預覽** | 貼上網址就立刻產生 QR Code；沒寫開頭會自動補上 `https://`，桌機右邊預覽、手機先顯示預覽再列設定 |
| ⚡ | **快速帶入** | 一鍵填入塗鴉牆或吉祥物合照的網址 |
| 🏃 | **中間圖案** | 可選不放、Logo、Bezier 或 Clipdrop；放圖案時自動提高容錯等級到 H |
| 🎨 | **六種展覽配色** | 提供黑、炭灰、墨青、深青、粉紅與主青底，色塊旁都有名稱方便辨識 |
| 🖼️ | **PNG 尺寸** | 支援 1024、2048（預設）、4096 px，每格對齊整數像素、置中並補底色，邊緣不模糊 |
| 📐 | **下載 SVG** | 輸出純向量檔案，中間圖案直接內嵌在檔案裡，不連外部檔案 |
| 📋 | **複製圖片** | 一鍵把 QR Code 複製到剪貼簿，只有瀏覽器支援時才會顯示按鈕 |
| 🟢 | **乖乖彩蛋** | 在網址欄只輸入「乖乖」（前後可留空白），預覽會改顯示綠色零食包保佑機器不當機，下載與複製維持停用 |
| 🟢 | **404 彩蛋** | 在 404 頁點中間的「0」，它會變成乖乖，再被兩隻吉祥物吃掉。再點一次復原 |

> [!IMPORTANT]
> 使用或印製前，請先用手機掃一次預覽畫面，確認可以掃出正確網址（特別是有放中間圖案時）。

## 運作方式

```mermaid
flowchart LR
  A[貼上或帶入網址] --> B[檢查並補齊網址]
  B --> C[選擇圖案與配色]
  C --> D[即時繪製預覽]
  D --> E[下載 PNG 或 SVG]
  D --> F[複製圖片]
```

---

## 快速開始

線上版直接開 https://breaking-doodles.github.io/qr-maker/ 。要在自己電腦上改，需要 **Node.js 20 以上**，不用安裝套件。

```powershell
npm start    # 本機預覽，開啟 http://127.0.0.1:4191/qr-maker/
npm test     # 執行檢查
```

---

## 專案結構

有 ★ 的是最常改的檔案。

```text
qr-maker/
├── export.js            # ★ 尺寸計算與 SVG 輸出
├── app.js               # ★ 介面操作、快速帶入、下載與複製
├── year.js              # 頁尾年份自動顯示今年，從 doodle-brand 複製
├── qr.js                # 共用 QR 繪製程式，從 doodle-brand 複製，不要直接改
├── qrcode.js            # QR Code 產生程式（MIT 授權），從 doodle-brand 複製，不要直接改
├── index.html           # 頁面，含連結分享用的 meta 標籤
├── 404.html             # 找不到頁面
├── styles/              # 樣式；tool.css 放本工具版面，kit.css 從 doodle-brand 複製不要直接改
├── assets/              # 從 doodle-brand 複製的素材，不要直接改
├── fonts/               # 字型與授權
├── tests/               # 自動檢查
├── tools/preview.mjs    # 本機預覽伺服器
└── docs/SPEC.md         # 規格說明
```

---

## 維護

> [!WARNING]
> 合併到 `main` 會直接更新線上。請先開分支，再發 Pull Request。

- 上線前執行 `npm run brand:check`，確認素材和 `doodle-brand` 一致（兩個專案要放在同一層）。不一致時 GitHub 不會部署。
- 每天 09:27 GitHub 會自動同步素材並上線。404 範本有變時要手動改。
- 開發規則在 [`AGENTS.md`](AGENTS.md)。

## 授權

字型 GenSekiGothic TW 與 Sarasa Mono TC 採 SIL Open Font License 1.1，授權檔在 `fonts/`。`qrcode.js` 採 MIT 授權，條款寫在檔案開頭。
