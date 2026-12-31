// 用 qr.js 產生 QR Code，檢查 export.js 的尺寸、SVG 內容和下載檔名。
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { makeQR, qrColors, qrMarks } from "../qr.js";
import { sizes, isSnackTrigger, qrLayout, escapeXml, qrFileName, embedSvgMark, buildSvg } from "../export.js";

const readAsset = (relPath) => readFileSync(new URL(`../${relPath}`, import.meta.url), "utf8");

test("qrLayout 在三種尺寸與各版本 QR 格數皆滿足整數格、置中與四格留白", () => {
  assert.deepEqual(sizes, [1024, 2048, 4096]);
  for (const size of sizes) {
    // QR Code 第 1 版每邊 21 格，每升一版多 4 格，到第 40 版是 177 格。
    for (let count = 21; count <= 177; count += 4) {
      const { cell, side, offset } = qrLayout(size, count);
      assert.equal(Number.isInteger(cell), true);
      assert.ok(cell > 0, `size=${size} count=${count} 的 cell 應大於 0`);
      assert.equal(side, cell * (count + 8));
      assert.ok(offset >= 0 && offset + side <= size);

      // 剩下的像素如果是奇數，右邊和下邊會各多 1 像素。
      const rightOrBottomExtra = size - side - offset;
      assert.ok(
        Math.abs(offset - rightOrBottomExtra) <= 1,
        `size=${size} count=${count} 未置中：offset=${offset}, extra=${rightOrBottomExtra}`
      );
      assert.ok(offset + 4 * cell >= 4 * cell);
      assert.ok(rightOrBottomExtra + 4 * cell >= 4 * cell);
    }
  }
});

test("qrLayout 遇到尺寸過小或非法參數會丟出 RangeError", () => {
  assert.throws(() => qrLayout(28, 21), RangeError);
  assert.throws(() => qrLayout(184, 177), RangeError);
  assert.throws(() => qrLayout(0, 21), RangeError);
  assert.throws(() => qrLayout(1024, 0), RangeError);
  assert.throws(() => qrLayout(1024.5, 21), RangeError);
  assert.throws(() => qrLayout(1024, 21.5), RangeError);
});

test("buildSvg 的單一 path 與 qr.isDark(row, col) 逐格完全一致", () => {
  const cases = [
    { href: "https://demo.olt.qzz.io/", hasMark: false, cell: 10, color: qrColors.black },
    { href: "https://breaking-doodles.github.io/mascot-photo/", hasMark: true, cell: 12, color: qrColors.teal },
  ];

  for (const { href, hasMark, cell, color } of cases) {
    const qr = makeQR(href, hasMark);
    const count = qr.getModuleCount();
    const svg = buildSvg(qr, { color, href, cell });

    const paths = [...svg.matchAll(/<path\b[^>]*>/g)];
    assert.equal(paths.length, 1, "所有暗格必須合成單一個 <path>");

    const dMatch = paths[0][0].match(/\bd="([^"]*)"/);
    assert.ok(dMatch, "<path> 必須包含 d 屬性");
    const d = dMatch[1];

    // 把每段矩形路徑還原成方格，才能跟原始 QR Code 逐格比對。
    const grid = Array.from({ length: count }, () => Array(count).fill(false));
    const cmdRegex = /M(\d+) (\d+)h(\d+)v(\d+)h-(\d+)z/g;
    let consumed = 0;

    for (const match of d.matchAll(cmdRegex)) {
      assert.equal(match.index, consumed, "path 指令應連續且格式一致");
      consumed += match[0].length;

      const x = Number(match[1]);
      const y = Number(match[2]);
      const w = Number(match[3]);
      const h = Number(match[4]);
      const backW = Number(match[5]);

      assert.equal(h, cell);
      assert.equal(backW, w);
      assert.equal(x % cell, 0);
      assert.equal(y % cell, 0);
      assert.equal(w % cell, 0);

      // 路徑座標包含左側和上方的留白，換回格子編號時要各扣 4 格。
      const startCol = x / cell - 4;
      const row = y / cell - 4;
      const span = w / cell;
      for (let c = startCol; c < startCol + span; c++) {
        assert.equal(grid[row][c], false, `(${row}, ${c}) 不應重複繪製`);
        grid[row][c] = true;
      }
    }
    assert.equal(consumed, d.length, "不應有未解析的 path 指令");

    for (let row = 0; row < count; row++) {
      for (let col = 0; col < count; col++) {
        assert.equal(
          grid[row][col],
          qr.isDark(row, col),
          `第 (${row}, ${col}) 格與 qr.isDark 不一致`
        );
      }
    }
  }
});

test("buildSvg 內嵌三種中間圖案皆有白色圓角底板、巢狀 svg，且無外部參照", () => {
  const href = "https://demo.olt.qzz.io/";
  const qr = makeQR(href, true);

  for (const [key, mark] of Object.entries(qrMarks)) {
    const rawSvg = readAsset(mark.src);
    const svg = buildSvg(qr, {
      color: qrColors.tealInk,
      href,
      mark: { svg: rawSvg, ratio: mark.ratio },
    });

    // 白色圓角底板
    const plateMatch = svg.match(/<rect\b[^>]*\brx="([^"]+)"[^>]*\bfill="#ffffff"[^>]*\/>/);
    assert.ok(plateMatch, `${key} 應包含白色圓角底板`);
    assert.ok(Number(plateMatch[1]) > 0, `${key} 底板圓角應大於 0`);

    // 應有根節點與內嵌圖案共兩個 <svg> 開頭標籤
    const svgOpenTags = [...svg.matchAll(/<svg\b[^>]*>/g)].map((m) => m[0]);
    assert.equal(svgOpenTags.length, 2, `${key} 應包含一個巢狀 <svg>`);

    const nested = svgOpenTags[1];
    for (const attr of ["x", "y", "width", "height", "viewBox"]) {
      assert.match(nested, new RegExp(`\\b${attr}="[^"]+"`), `${key} 巢狀 <svg> 缺少 ${attr}`);
    }
    assert.doesNotMatch(nested, /\bxmlns=/, `${key} 巢狀 <svg> 不應重複保留 xmlns`);

    // 不可有任何外部參照
    assert.doesNotMatch(svg, /<image\b/i);
    assert.doesNotMatch(svg, /\bxlink:href=/i);
    assert.doesNotMatch(svg, /\bhref=/i);
    assert.doesNotMatch(svg, /\bsrc=/i);
    assert.doesNotMatch(svg, /\burl\(/i);

    // 命名空間和標題裡的網址都不會載入圖片，先排除再檢查其他網址。
    const withoutRootNsAndTitle = svg
      .replace('xmlns="http://www.w3.org/2000/svg"', "")
      .replace(/<title>[\s\S]*?<\/title>/, "");
    assert.doesNotMatch(withoutRootNsAndTitle, /https?:\/\//i, `${key} 不應包含外部網址`);
  }
});

test("embedSvgMark 會清理 XML 宣告、註解與舊屬性，非法內容或非正寬高會丟錯", () => {
  const input = `<?xml version="1.0" encoding="UTF-8"?>
<!-- 來源註解 -->
<!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "http://www.w3.org/Graphics/SVG/1.1/DTD/svg11.dtd">
<!-- 前置註解 -->
<svg xmlns="http://www.w3.org/2000/svg" x="5" y="6" width="100" height="200" viewBox="0 0 10 20"><rect width="10" height="20"/></svg>
<!-- 尾端註解 -->`;
  const embedded = embedSvgMark(input, { x: 1.234, y: 2.5, width: 30, height: 40 });
  assert.ok(embedded.startsWith('<svg viewBox="0 0 10 20" x="1.23" y="2.5" width="30" height="40">'));
  assert.doesNotMatch(embedded, /<\?xml|<!DOCTYPE|xmlns=/i);

  assert.throws(() => embedSvgMark("<div>not svg</div>", { x: 0, y: 0, width: 10, height: 10 }));
  assert.throws(() => embedSvgMark("", { x: 0, y: 0, width: 10, height: 10 }));
  assert.throws(() => embedSvgMark('<svg viewBox="0 0 10 10"></svg>', { x: 0, y: 0, width: 0, height: 10 }), RangeError);
  assert.throws(() => embedSvgMark('<svg viewBox="0 0 10 10"></svg>', { x: 0, y: 0, width: 10, height: -5 }), RangeError);

  const qr = makeQR("https://demo.olt.qzz.io/", false);
  assert.throws(() => buildSvg(qr, { cell: 0 }), RangeError);
  assert.throws(() => buildSvg(qr, { cell: -2 }), RangeError);
});

test("escapeXml 與 buildSvg 會正確跳脫特殊字元", () => {
  assert.equal(escapeXml(`& < > " '`), "&amp; &lt; &gt; &quot; &#39;");

  const trickyHref = `https://example.com/?a=1&b=<tag>&c="q"&d='s'`;
  const qr = makeQR(trickyHref, false);
  const svg = buildSvg(qr, { href: trickyHref });
  const titleMatch = svg.match(/<title>([\s\S]*?)<\/title>/);
  assert.ok(titleMatch);
  const title = titleMatch[1];

  assert.equal(title, "https://example.com/?a=1&amp;b=&lt;tag&gt;&amp;c=&quot;q&quot;&amp;d=&#39;s&#39;");
  assert.doesNotMatch(title, /[<>'"]/);
  assert.doesNotMatch(title, /&(?!(?:amp|lt|gt|quot|#39);)/);
});

test("qrFileName 依主機名稱產生 PNG 與 SVG 檔名並處理特殊主機字元", () => {
  assert.equal(qrFileName("https://demo.olt.qzz.io/"), "亂入中QRCode-demo.olt.qzz.io.png");
  assert.equal(qrFileName("https://demo.olt.qzz.io/", "svg"), "亂入中QRCode-demo.olt.qzz.io.svg");
  assert.equal(
    qrFileName("https://breaking-doodles.github.io/mascot-photo/?from=qr#top", "png"),
    "亂入中QRCode-breaking-doodles.github.io.png"
  );
  assert.equal(
    qrFileName("https://breaking-doodles.github.io/mascot-photo/?from=qr#top", "svg"),
    "亂入中QRCode-breaking-doodles.github.io.svg"
  );

  assert.equal(qrFileName("https://example.com./", "png"), "亂入中QRCode-example.com.png");

  const ipv6Name = qrFileName("http://[2001:db8::1]:8080/test", "png");
  assert.ok(ipv6Name.startsWith("亂入中QRCode-"));
  assert.ok(ipv6Name.endsWith(".png"));
  assert.doesNotMatch(ipv6Name, /[:\[\]<>:"/\\|?*]/);
});

test("isSnackTrigger 只在去掉頭尾空白後剛好是「乖乖」時回傳 true", () => {
  for (const hit of ["乖乖", " 乖乖 ", "\t乖乖\n", "　乖乖　"]) {
    assert.equal(isSnackTrigger(hit), true, `${JSON.stringify(hit)} 應觸發彩蛋`);
  }
  for (const miss of [
    "",
    "   ",
    "乖",
    "乖乖乖",
    "乖 乖",
    "https://乖乖",
    "乖乖/",
    "https://example.com/",
    null,
    undefined,
    123,
  ]) {
    assert.equal(isSnackTrigger(miss), false, `${JSON.stringify(miss)} 不應觸發彩蛋`);
  }
});
