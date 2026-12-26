// Local preview: runs the same functions as the live site, with an in-memory store. Nothing leaves this computer.
import http from "node:http";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "public");
const port = Number(process.env.PORT || 4175);
const types = { ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json; charset=utf-8", ".svg": "image/svg+xml", ".jpg": "image/jpeg", ".webp": "image/webp", ".txt": "text/plain; charset=utf-8" };

const blobs = new Map();
globalThis.TRIPIVA_STORE = {
  async get(key, options) { const value = blobs.get(key); return value === undefined ? null : options?.type === "json" ? JSON.parse(value) : value; },
  async set(key, value, options) { if (!(options?.onlyIfNew && blobs.has(key))) blobs.set(key, value); },
  async setJSON(key, value, options) { return this.set(key, JSON.stringify(value), options); },
  async delete(key) { blobs.delete(key); },
};
// TRIPIVA_CONTENT can point at a backup of /api/entries, to try the move from the previous site's content.
if (process.env.TRIPIVA_CONTENT) {
  const entries = JSON.parse(await readFile(process.env.TRIPIVA_CONTENT, "utf8"));
  for (const entry of entries) blobs.set(`entries/${entry.id}`, JSON.stringify(entry));
  blobs.set("entries/index", JSON.stringify(entries.map((entry) => entry.id)));
}
const api = await import("./netlify/functions/api.mjs"), pages = await import("./netlify/functions/pages.mjs");
const isPage = (pathname) => pages.config.path.some((rule) => (rule.endsWith("*") ? pathname.startsWith(rule.slice(0, -1)) : rule === pathname));

http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host}`);
    const run = url.pathname.startsWith("/api/") ? api.default : isPage(url.pathname) ? pages.default : null;
    if (run) {
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      const answer = await run(new Request(url, { method: req.method === "HEAD" ? "GET" : req.method, headers: req.headers, body: chunks.length ? Buffer.concat(chunks) : undefined }));
      res.writeHead(answer.status, Object.fromEntries(answer.headers));
      const body = Buffer.from(await answer.arrayBuffer());
      const preview = /html/.test(answer.headers.get("content-type")) ? body.toString().replace(/<script async src="https:\/\/pagead2[^>]*><\/script>/, "") : body;
      return res.end(req.method === "HEAD" ? undefined : preview);
    }
    const file = path.join(root, path.normalize(decodeURIComponent(url.pathname)));
    if (!file.startsWith(root + path.sep)) throw new Error("outside the site");
    const body = await readFile(file);
    res.writeHead(200, { "content-type": types[path.extname(file)] || "application/octet-stream", "cache-control": "no-cache" });
    res.end(body);
  } catch {
    res.writeHead(404, { "content-type": "text/plain; charset=utf-8" }).end("Not found");
  }
}).listen(port, "127.0.0.1", () => console.log(`Tripiva önizlemesi hazır: http://localhost:${port}/`));
