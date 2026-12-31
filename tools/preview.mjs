/** 本機預覽：npm start，然後開 http://127.0.0.1:4191/qr-maker/ 。只開給這台電腦。 */
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(fileURLToPath(new URL("..", import.meta.url)));
// 沿用線上的專案路徑。只開這個路徑時，伺服器會回傳根目錄的 index.html。
const base = "/qr-maker/";
const types = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".webp": "image/webp", ".woff2": "font/woff2" };

createServer(async (req, res) => {
  try {
    const path = decodeURIComponent(new URL(req.url, "http://local").pathname);
    if (!path.startsWith(base)) throw new Error("not found");
    const file = resolve(root, path.slice(base.length) || "index.html");
    // 先算出完整路徑，再連同目錄分隔符號一起比對，避免把同名開頭的其他目錄也算進來。
    if (!file.startsWith(root + sep)) throw new Error("not found");
    const body = await readFile(file);
    res.writeHead(200, { "Content-Type": types[extname(file)] ?? "application/octet-stream", "Cache-Control": "no-store" }).end(body);
  } catch {
    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" }).end("找不到檔案");
  }
}).listen(4191, "127.0.0.1", () => console.log("http://127.0.0.1:4191" + base));
