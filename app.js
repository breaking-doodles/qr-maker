// 串接 index.html 的設定和預覽。qr.js 負責畫圖，export.js 負責尺寸、SVG 和檔名。
import { normalizeUrl, qrMarks, qrColors, makeQR, loadImage, drawQR } from "./qr.js";
import { qrLayout, buildSvg, qrFileName, isSnackTrigger } from "./export.js";

// 乖乖彩蛋圖檔與外觀設定（圖檔原始尺寸為 168 × 208）。
const SNACK_SRC = "assets/mascots/snack-bag.svg";
const SNACK_RATIO = 168 / 208;
const SNACK_BG = "#f6f8f7";
const SNACK_MESSAGE = "這包掃不出來，但機器會乖。";

const get = (id) => document.getElementById(id);
const panel = document.querySelector(".panel");
const urlInput = get("url");
const marksGroup = get("marks");
const colorsGroup = get("colors");
const metaEl = get("meta");
const errorEl = document.querySelector(".error");
const copyStatusEl = get("copy-status");
const canvas = document.querySelector("canvas");
const downloadPngBtn = get("download-png");
const downloadSvgBtn = get("download-svg");
const copyBtn = get("copy");

// 能複製文字的瀏覽器不一定能寫入圖片，兩個介面都要檢查。
const canCopyImage =
  typeof ClipboardItem !== "undefined" && typeof navigator.clipboard?.write === "function";
copyBtn.hidden = !canCopyImage;

// 依共用設定建立中間圖案與配色選項。
for (const [key, mark] of Object.entries(qrMarks)) {
  const label = document.createElement("label");
  label.className = "kit-option";
  const input = document.createElement("input");
  input.type = "radio";
  input.name = "mark";
  input.value = key;
  const img = document.createElement("img");
  img.src = mark.src;
  img.alt = "";
  img.setAttribute("aria-hidden", "true");
  const text = document.createElement("span");
  text.textContent = mark.name;
  label.append(input, img, text);
  marksGroup.append(label);
}

for (const [key, color] of Object.entries(qrColors)) {
  const label = document.createElement("label");
  label.className = "kit-option";
  const input = document.createElement("input");
  input.type = "radio";
  input.name = "color";
  input.value = key;
  input.checked = key === "black";
  const swatch = document.createElement("span");
  swatch.className = "swatch";
  swatch.setAttribute("aria-hidden", "true");
  swatch.style.setProperty("--dark", color.dark);
  swatch.style.setProperty("--light", color.light);
  const text = document.createElement("span");
  text.textContent = color.name;
  label.append(input, swatch, text);
  colorsGroup.append(label);
}

const selected = (name) => document.querySelector(`input[name="${name}"]:checked`)?.value ?? "";

// 快取圖案圖片與 SVG 原檔；載入失敗就移除快取，方便使用者重試。
const imageCache = new Map();
const svgCache = new Map();

// 兩份快取都存 Promise，同一張圖還在載入時，後續操作可以一起等。
function getMarkImage(src) {
  if (!imageCache.has(src)) {
    const task = loadImage(src).catch((err) => {
      imageCache.delete(src);
      throw err;
    });
    imageCache.set(src, task);
  }
  return imageCache.get(src);
}

function getMarkSvg(src) {
  if (!svgCache.has(src)) {
    const task = fetch(src)
      .then((res) => {
        if (!res.ok) throw new Error("圖案載入失敗：" + src);
        return res.text();
      })
      .catch((err) => {
        svgCache.delete(src);
        throw err;
      });
    svgCache.set(src, task);
  }
  return svgCache.get(src);
}

// 每次更新都換一個編號。等圖案或剪貼簿操作完成後，只顯示最新一輪的結果。
let revision = 0;
let currentState = null;
let copyTimer = 0;

function clearActionStatus() {
  clearTimeout(copyTimer);
  copyTimer = 0;
  copyStatusEl.textContent = "";
}

// 預設短暫顯示訊息。傳入 persist 時，訊息會保留到下次清除。
function showActionStatus(message, persist = false) {
  clearActionStatus();
  copyStatusEl.textContent = message;
  if (!persist) {
    copyTimer = setTimeout(() => {
      copyStatusEl.textContent = "";
      copyTimer = 0;
    }, 2500);
  }
}

function setExportsEnabled(enabled) {
  downloadPngBtn.disabled = !enabled;
  downloadSvgBtn.disabled = !enabled;
  copyBtn.disabled = !enabled || !canCopyImage;
}

function clearCanvas() {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.resetTransform();
  ctx.clearRect(0, 0, canvas.width, canvas.height);
}

function showFailure(message, invalidUrl = false) {
  urlInput.setAttribute("aria-invalid", String(invalidUrl));
  errorEl.classList.remove("is-snack");
  errorEl.textContent = message;
  canvas.setAttribute("aria-busy", "false");
  canvas.setAttribute("aria-label", message);
  clearCanvas();
}

// 重畫前先停用輸出，等畫布和下載用的資料都準備好才開放操作。
async function update() {
  const ticket = ++revision;
  currentState = null;
  setExportsEnabled(false);
  errorEl.textContent = "";
  errorEl.classList.remove("is-snack");
  clearActionStatus();
  canvas.setAttribute("aria-busy", "true");

  const rawUrl = urlInput.value;
  const markKey = selected("mark");
  const mark = markKey ? qrMarks[markKey] : null;
  const color = qrColors[selected("color")] || qrColors.black;
  const size = Number(selected("size")) || 2048;

  metaEl.textContent = `${size} × ${size} px · 容錯 ${mark ? "H" : "M"}`;

  if (isSnackTrigger(rawUrl)) {
    urlInput.setAttribute("aria-invalid", "false");
    clearCanvas();
    let snackImage;
    try {
      snackImage = await getMarkImage(SNACK_SRC);
    } catch {
      if (ticket !== revision) return;
      showFailure("圖案載入失敗，請稍後再試。");
      return;
    }
    if (ticket !== revision) return;

    try {
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("無法取得畫布繪圖環境。");
      ctx.resetTransform();
      ctx.fillStyle = SNACK_BG;
      ctx.fillRect(0, 0, size, size);
      // 依原圖比例置中畫出大零食包，高度占畫布 72%。
      const height = Math.round(size * 0.72);
      const width = Math.round(height * SNACK_RATIO);
      ctx.drawImage(
        snackImage,
        Math.round((size - width) / 2),
        Math.round((size - height) / 2),
        width,
        height
      );
    } catch {
      showFailure("無法繪製乖乖預覽，請改選較小尺寸或重新整理頁面。");
      return;
    }

    errorEl.classList.add("is-snack");
    errorEl.textContent = SNACK_MESSAGE;
    canvas.setAttribute("aria-busy", "false");
    canvas.setAttribute("aria-label", "乖乖綠色零食包預覽");
    return;
  }

  const href = normalizeUrl(rawUrl);

  if (!href) {
    showFailure(rawUrl.trim() ? "請輸入有效的 HTTP 或 HTTPS 網址。" : "請輸入網址。", true);
    return;
  }
  urlInput.setAttribute("aria-invalid", "false");

  let qr;
  try {
    qr = makeQR(href, Boolean(mark));
  } catch {
    showFailure("網址太長，無法產生 QR Code，請縮短後再試。", true);
    return;
  }

  let layout;
  try {
    layout = qrLayout(size, qr.getModuleCount());
  } catch {
    showFailure("輸出尺寸太小，請改選較大的尺寸。");
    return;
  }

  let markImage = null;
  let markSvg = null;
  if (mark) {
    clearCanvas(); // 圖案還在載入時，不留下舊網址的 QR Code。
    try {
      // 畫布要用圖片物件，下載 SVG 則要把圖案原文嵌進檔案。
      [markImage, markSvg] = await Promise.all([getMarkImage(mark.src), getMarkSvg(mark.src)]);
    } catch {
      if (ticket !== revision) return;
      showFailure("圖案載入失敗，請稍後再試。");
      return;
    }
    if (ticket !== revision) return;
  }

  try {
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("無法取得畫布繪圖環境。");
    ctx.resetTransform();
    // 整數格不一定剛好鋪滿畫布，先替四周剩下的像素補底色。
    ctx.fillStyle = color.light;
    ctx.fillRect(0, 0, size, size);
    drawQR(ctx, qr, {
      x: layout.offset,
      y: layout.offset,
      cell: layout.cell,
      color,
      mark: mark ? { image: markImage, ratio: mark.ratio } : null,
    });
  } catch {
    showFailure("無法繪製 QR Code，請改選較小尺寸或重新整理頁面。");
    return;
  }

  currentState = {
    qr,
    href,
    color,
    mark: mark ? { svg: markSvg, ratio: mark.ratio } : null,
  };
  canvas.setAttribute("aria-busy", "false");
  canvas.setAttribute("aria-label", `QR Code 預覽，掃碼前往 ${href}`);
  setExportsEnabled(true);
}

function canvasToBlob() {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("無法產生圖片。"));
    }, "image/png");
  });
}

function triggerDownload(blob, fileName) {
  const link = document.createElement("a");
  const objectUrl = URL.createObjectURL(blob);
  link.download = fileName;
  link.href = objectUrl;
  link.click();
  // 留 30 秒讓瀏覽器開始下載，再釋放這個暫時網址。
  setTimeout(() => URL.revokeObjectURL(objectUrl), 30000);
}

downloadPngBtn.addEventListener("click", async () => {
  if (!currentState) return;
  const { href } = currentState;
  clearActionStatus();
  try {
    // toBlob 會先留下當時的畫面，之後改設定也不影響這次下載。
    const blob = await canvasToBlob();
    triggerDownload(blob, qrFileName(href, "png"));
  } catch {
    showActionStatus("下載 PNG 失敗，請再試一次。", true);
  }
});

downloadSvgBtn.addEventListener("click", () => {
  if (!currentState) return;
  clearActionStatus();
  try {
    const svg = buildSvg(currentState.qr, {
      color: currentState.color,
      href: currentState.href,
      mark: currentState.mark,
    });
    const blob = new Blob([svg], { type: "image/svg+xml;charset=utf-8" });
    triggerDownload(blob, qrFileName(currentState.href, "svg"));
  } catch {
    showActionStatus("下載 SVG 失敗，請再試一次。", true);
  }
});

copyBtn.addEventListener("click", async () => {
  if (!canCopyImage || !currentState) return;
  const ticket = revision;
  clearActionStatus();
  try {
    // 傳入 Promise 給 ClipboardItem，同時相容 Safari 與 Chrome 的剪貼簿限制。
    const item = new ClipboardItem({ "image/png": canvasToBlob() });
    await navigator.clipboard.write([item]);
    if (ticket !== revision) return;
    showActionStatus("已複製圖片");
  } catch {
    if (ticket !== revision) return;
    showActionStatus("複製失敗，請改用下載 PNG。", true);
  }
});

// 直接指定輸入框的值不會觸發 input 事件，要主動更新預覽。
function applyPreset(url) {
  urlInput.value = url;
  update();
}

get("wall").addEventListener("click", () => applyPreset("https://demo.olt.qzz.io/"));
get("photo").addEventListener("click", () => applyPreset("https://breaking-doodles.github.io/mascot-photo/"));
panel.addEventListener("input", update);

get("wall").click();
