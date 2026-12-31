// 提供 app.js 計算 PNG 版面、產生檔名和組合 SVG。中間圖案的尺寸跟 qr.js 共用同一套算法。
import { markLayout, qrColors } from "./qr.js";

export const sizes = [1024, 2048, 4096];

// 網址欄去掉頭尾空白後剛好是「乖乖」時，觸發綠色零食包彩蛋。
export function isSnackTrigger(input) {
  return typeof input === "string" && input.trim() === "乖乖";
}

// SVG 座標最多留兩位小數，轉回數字可去掉小數尾端多餘的零。
const fmt = (n) => String(Number(n.toFixed(2)) || 0);

// 計算整數格大小與置中位移，確保輸出正好是 size × size 且四邊至少四格留白。
export function qrLayout(size, count) {
  if (!Number.isInteger(size) || size <= 0) {
    throw new RangeError("輸出尺寸必須是正整數。");
  }
  if (!Number.isInteger(count) || count <= 0) {
    throw new RangeError("QR Code 格數必須是正整數。");
  }
  // count 只算圖案本身。每個方向的兩端各留 4 格，所以分母要加 8。
  const cell = Math.floor(size / (count + 8));
  if (cell < 1) {
    throw new RangeError("輸出尺寸太小，無法容納 QR Code。");
  }
  const side = cell * (count + 8);
  const offset = Math.floor((size - side) / 2);
  return { cell, side, offset };
}

// 網址放進 SVG 標題前要先跳脫，避免特殊字元被當成 XML 標記。
export function escapeXml(text) {
  return String(text).replace(/[&<>"']/g, (ch) => {
    switch (ch) {
      case "&": return "&amp;";
      case "<": return "&lt;";
      case ">": return "&gt;";
      case '"': return "&quot;";
      case "'": return "&#39;";
      default: return ch;
    }
  });
}

// 依網址主機名稱產生安全檔名（移除 IPv6 方括號、尾端點號與不安全字元）。
export function qrFileName(href, ext = "png") {
  const host = new URL(href).hostname
    .replace(/^\[|\]$/g, "")
    .replace(/[^a-zA-Z0-9._-]+/g, "-")
    .replace(/^[.-]+|[.-]+$/g, "") || "link";
  const cleanExt = String(ext).replace(/^\.+/, "") || "png";
  return `亂入中QRCode-${host}.${cleanExt}`;
}

// 清理並調整外部 SVG 成為可內嵌的巢狀 <svg>，不留外部命名空間或原尺寸。
// 只用在專案內可信任的素材。圖案內部會原樣保留，這裡沒有過濾腳本。
export function embedSvgMark(svgText, { x, y, width, height }) {
  if (typeof svgText !== "string") {
    throw new Error("圖案內容必須是 SVG 字串。");
  }
  for (const [name, value] of Object.entries({ x, y, width, height })) {
    if (!Number.isFinite(value)) {
      throw new RangeError(`圖案位置參數 ${name} 必須是有效數字。`);
    }
  }
  if (width <= 0 || height <= 0) {
    throw new RangeError("圖案寬高必須大於 0。");
  }
  const cleaned = svgText
    .replace(/^\uFEFF/, "")
    .replace(/<\?xml[\s\S]*?\?>/gi, "")
    .replace(/<!DOCTYPE[\s\S]*?>/gi, "")
    .replace(/^(?:\s*<!--[\s\S]*?-->)+/g, "")
    .replace(/(?:<!--[\s\S]*?-->\s*)+$/g, "")
    .trim();
  const match = cleaned.match(/^<svg\b([^>]*)>([\s\S]*)<\/svg>$/i);
  if (!match) {
    throw new Error("圖案內容不是有效的 SVG。");
  }
  const [, rawAttrs, body] = match;
  const attrs = rawAttrs
    .replace(/\s+(?:x|y|width|height|xmlns)\s*=\s*(?:"[^"]*"|'[^']*')/g, "")
    .trim();
  const box = `x="${fmt(x)}" y="${fmt(y)}" width="${fmt(width)}" height="${fmt(height)}"`;
  const open = attrs ? `<svg ${attrs} ${box}>` : `<svg ${box}>`;
  return `${open}${body}</svg>`;
}

// 回傳完整的 SVG 字串。每格預設用 10 個單位，跟頁面選的 PNG 尺寸無關。
export function buildSvg(qr, { color = qrColors.black, href = "", mark = null, cell = 10 } = {}) {
  if (!Number.isFinite(cell) || cell <= 0) {
    throw new RangeError("每格尺寸必須是正數。");
  }
  const count = qr.getModuleCount();
  const side = (count + 8) * cell;
  const parts = [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${fmt(side)} ${fmt(side)}" width="${fmt(side)}" height="${fmt(side)}">`,
  ];
  if (href) {
    parts.push(`<title>${escapeXml(href)}</title>`);
  }
  parts.push(`<rect width="${fmt(side)}" height="${fmt(side)}" fill="${escapeXml(color.light)}"/>`);

  // 每列連續暗格合併為單一矩形路徑，精簡體積且避免相鄰格出現細縫。
  const commands = [];
  for (let row = 0; row < count; row++) {
    let col = 0;
    while (col < count) {
      if (!qr.isDark(row, col)) {
        col++;
        continue;
      }
      const start = col;
      while (col < count && qr.isDark(row, col)) col++;
      const x = (start + 4) * cell;
      const y = (row + 4) * cell;
      const w = (col - start) * cell;
      commands.push(`M${fmt(x)} ${fmt(y)}h${fmt(w)}v${fmt(cell)}h-${fmt(w)}z`);
    }
  }
  parts.push(`<path fill="${escapeXml(color.dark)}" shape-rendering="crispEdges" d="${commands.join("")}"/>`);

  if (mark) {
    // 共用函式回傳的是白底板尺寸，放圖案時要扣掉兩側的內距。
    const { width, height, padding } = markLayout(count, cell, mark.ratio);
    const left = (side - width) / 2;
    const top = (side - height) / 2;
    parts.push(
      `<rect x="${fmt(left)}" y="${fmt(top)}" width="${fmt(width)}" height="${fmt(height)}" rx="${fmt(padding)}" fill="#ffffff"/>`
    );
    parts.push(
      embedSvgMark(mark.svg, {
        x: left + padding,
        y: top + padding,
        width: width - 2 * padding,
        height: height - 2 * padding,
      })
    );
  }

  parts.push("</svg>");
  return parts.join("\n");
}
