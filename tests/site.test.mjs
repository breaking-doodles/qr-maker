// 直接讀取 index.html、根目錄的 JS 和 styles 裡的樣式，檢查檔案引用和分享預覽圖。
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";

const url = (name) => new URL(`../${name}`, import.meta.url);
const read = (name) => readFileSync(url(name), "utf8");
const html = read("index.html");

test("頁面引用的檔案都存在，沒有外部資源", () => {
  for (const [, ref] of html.matchAll(/\b(?:href|src)="([^"#][^"]*)"/g)) {
    // 回入口網站的連結指向另一個專案，本機目錄裡沒有那個頁面。
    if (ref.startsWith("/doodle-portal/")) continue;
    assert.doesNotMatch(ref, /^(?:https?:)?\/\//);
    assert.ok(existsSync(url(ref)), ref);
  }
  for (const [, ref] of read("styles/fonts.css").matchAll(/url\(([^)]+)\)/g)) {
    assert.ok(existsSync(url("styles/" + ref.replace(/['"]/g, ""))), ref);
  }
});

// 這裡只比對原始碼文字，註解裡的範例也會被掃到。
test("程式不連到外部網站", () => {
  for (const name of readdirSync(url(".")).filter((f) => f.endsWith(".js") && f !== "qrcode.js")) {
    assert.doesNotMatch(read(name), /fetch\(\s*["'`]https?:|import\(?\s*["']https?:|sendBeacon|XMLHttpRequest|WebSocket/, name);
  }
});

test("分享標籤和 1200 × 630 預覽圖都在", () => {
  assert.ok(html.includes('property="og:image" content="https://breaking-doodles.github.io/qr-maker/assets/share.png"'));
  assert.ok(html.includes('property="og:title" content="亂入中QR Code 產生器"'));
  const png = readFileSync(url("assets/share.png"));
  assert.equal(png.toString("ascii", 1, 4), "PNG");
  // PNG 檔頭從第 16、20 個位元組偏移處依序存放寬、高，各占 4 個位元組，高位在前。
  assert.equal(png.readUInt32BE(16), 1200);
  assert.equal(png.readUInt32BE(20), 630);
});

// 共用樣式每天自動同步並上線，新版多用一張圖而這裡沒有時，要在部署前擋下來。
test("樣式引用的圖片和字體都存在", () => {
  for (const css of ["styles/kit.css", "styles/tool.css"]) {
    const base = new URL(`../${css}`, import.meta.url);
    for (const [, ref] of readFileSync(base, "utf8").matchAll(/url\(["']?([^"')]+)["']?\)/g)) {
      if (ref.startsWith("data:") || ref.startsWith("%23")) continue; // 寫在樣式裡的圖
      assert.ok(existsSync(new URL(ref, base)), `${css}：${ref}`);
    }
  }
});

test("乖乖彩蛋圖檔存在，且頁面 HTML 不提示觸發方式", () => {
  assert.ok(existsSync(url("assets/mascots/snack-bag.svg")));
  assert.doesNotMatch(html, /乖乖/);
});
