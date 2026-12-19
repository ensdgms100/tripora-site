"use strict";

// Local-only preview server. Netlify Blobs/admin writes are intentionally not exposed here.
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");

const root = __dirname;
const port = Number(process.env.PORT || 4175);
const mimeTypes = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".txt": "text/plain; charset=utf-8",
  ".xml": "application/xml; charset=utf-8",
};

function escapeHtml(value = "") {
  return String(value).replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[character]);
}

function slug(entry) {
  const source = [entry.cityEn || entry.city, entry.countryEn || entry.country, entry.titleEn || entry.title].filter(Boolean).join(" ") || entry.id;
  let hash = 2166136261;
  for (const char of String(entry.id || "")) { hash ^= char.charCodeAt(0); hash = Math.imul(hash, 16777619); }
  const suffix = (hash >>> 0).toString(36).padStart(7, "0").slice(-7);
  return `${String(source).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 96) || "travel-story"}-${suffix}`;
}

function send(res, status, body, type = "text/plain; charset=utf-8") {
  res.writeHead(status, { "content-type": type, "cache-control": "no-store", "x-content-type-options": "nosniff" });
  res.end(body);
}

function serveFile(req, res, file) {
  const safeFile = path.resolve(file);
  if (!safeFile.startsWith(root + path.sep)) return send(res, 403, "Forbidden");
  fs.stat(safeFile, (error, stats) => {
    if (error || !stats.isFile()) return send(res, 404, "Not found");
    if (path.extname(safeFile).toLowerCase() === ".html") {
      return fs.readFile(safeFile, "utf8", (readError, html) => {
        if (readError) return send(res, 500, "Could not read page");
        const previewHtml = html.replace(/<script\b[^>]*src=["']https:\/\/pagead\.googlesyndication\.com\/pagead\/js\/adsbygoogle\.js[^>]*><\/script>/gi, "");
        res.writeHead(200, { "content-type": "text/html; charset=utf-8", "cache-control": "no-cache", "x-content-type-options": "nosniff" });
        return res.end(req.method === "HEAD" ? "" : previewHtml);
      });
    }
    res.writeHead(200, {
      "content-type": mimeTypes[path.extname(safeFile).toLowerCase()] || "application/octet-stream",
      "cache-control": "no-cache",
      "x-content-type-options": "nosniff",
    });
    if (req.method === "HEAD") return res.end();
    fs.createReadStream(safeFile).pipe(res);
  });
}

function storyPage(entry, url) {
  const lang = url.searchParams.get("lang") === "tr" ? "tr" : "en";
  const field = (name) => (lang === "en" && entry[`${name}En`] ? entry[`${name}En`] : entry[name]) || "";
  const city = field("city") || entry.city || "";
  const country = field("country") || entry.country || "";
  const title = field("title") || city;
  const description = field("excerpt") || field("story") || title;
  const story = field("story") || description;
  const canonical = `${url.origin}/journeys/${slug(entry)}${lang === "tr" ? "?lang=tr" : ""}`;
  const backHref = entry.guide ? "/#guides" : "/#journeys";
  const notesLabels = lang === "tr" ? { fieldNotes: "Kendi gözlemim", transportNotes: "Ulaşım notlarım", foodNotes: "Yeme içme notlarım", practicalNotes: "Pratik notlar" } : { fieldNotes: "My own observation", transportNotes: "Getting around", foodNotes: "Food and drink", practicalNotes: "Practical notes" };
  const notes = Object.entries(notesLabels).map(([key, label]) => { const value = (lang === "en" && entry[`${key}En`]) || entry[key] || entry[`${key}En`] || ""; return value ? `<section class="story-note"><h3>${escapeHtml(label)}</h3>${String(value).split(/\n+/).map((part) => part.trim()).filter(Boolean).map((part) => `<p>${escapeHtml(part)}</p>`).join("")}</section>` : ""; }).join("");
  const notesMarkup = notes ? `<aside class="story-notes">${notes}</aside>` : "";
  const image = String(entry.image || "");
  const imageBase = image.match(/^\/uploads\/.+\.(?:jpe?g|png)$/i) ? image.replace(/\.(?:jpe?g|png)$/i, "") : "";
  const responsiveImageSource = imageBase ? `<source type="image/webp" srcset="${escapeHtml(imageBase)}-640.webp 640w, ${escapeHtml(imageBase)}-1280.webp 1280w" sizes="(max-width: 860px) 100vw, 860px">` : "";
  const paragraphs = String(story).split(/\n+/).map((line) => line.trim()).filter(Boolean).map((line) => /^(\d{1,2}\.\s+|Day\s+[1-3]\s+[—-]|[1-3]\.\s*Gün\s+[—-]|Before you go:|Yola çıkmadan önce:|How to spread these stops|Bu 10 durağı|A few planning notes|Küçük planlama notları)/i.test(line) ? `<h2>${escapeHtml(line)}</h2>` : `<p>${escapeHtml(line)}</p>`).join("");
  const imageMarkup = image ? `<figure class="story-hero"><picture>${responsiveImageSource}<img src="${escapeHtml(image)}" alt="${escapeHtml(city)}, ${escapeHtml(country)}"></picture><figcaption>${escapeHtml(city)}, ${escapeHtml(country)}</figcaption></figure>` : "";
  return `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escapeHtml(title)} — ${escapeHtml(city)}, ${escapeHtml(country)} | Tripiva</title><meta name="description" content="${escapeHtml(description)}"><link rel="canonical" href="${escapeHtml(canonical)}"><link rel="stylesheet" href="/styles.css"><link rel="icon" href="/favicon.svg" type="image/svg+xml"></head><body><div class="story-shell"><header class="site-header story-nav"><a class="brand" href="/"><span class="brand-type">tri<span>piva</span></span></a><a class="story-back" href="${backHref}">${entry.guide ? (lang === "tr" ? "← Şehir rehberleri" : "← City guides") : (lang === "tr" ? "← Tüm yolculuklar" : "← All journeys")}</a></header><main class="story-page"><p class="eyebrow"><span class="eyebrow-dot"></span>${escapeHtml(country)}</p><h1>${escapeHtml(title)}</h1><p class="story-deck">${escapeHtml(description)}</p>${imageMarkup}<article class="story-content">${paragraphs}</article>${notesMarkup}<p class="story-location">${escapeHtml(city)} · ${escapeHtml(country)}</p><nav class="story-related"><a href="${backHref}">${entry.guide ? (lang === "tr" ? "← Şehir rehberlerine dön" : "← Back to city guides") : (lang === "tr" ? "← Gezi günlüğüne dön" : "← Back to the travel journal")}</a></nav></main></div></body></html>`;
}

const server = http.createServer((req, res) => {
  if (req.method !== "GET" && req.method !== "HEAD") return send(res, 405, "Method not allowed");
  let url;
  try {
    url = new URL(req.url, `http://localhost:${port}`);
  } catch {
    return send(res, 400, "Bad request");
  }

  if (url.pathname === "/api/entries") {
    return serveFile(req, res, path.join(root, "data", "entries.json"));
  }

  if (url.pathname.startsWith("/journeys/")) {
    let id = "";
    try { id = decodeURIComponent(url.pathname.split("/")[2] || ""); } catch { return send(res, 400, "Bad request"); }
    return fs.readFile(path.join(root, "data", "entries.json"), "utf8", (error, content) => {
      if (error) return send(res, 503, "Local journey data unavailable");
      let entries;
      try { entries = JSON.parse(content); } catch { return send(res, 503, "Local journey data unavailable"); }
      const entry = entries.find((item) => String(item.id) === id || slug(item) === id);
      if (!entry || entry.hideFromPublic) return send(res, 404, "Journey not found");
      return send(res, 200, req.method === "HEAD" ? "" : storyPage(entry, url), "text/html; charset=utf-8");
    });
  }

  if (url.pathname.startsWith("/uploads/")) {
    return serveFile(req, res, path.join(root, "data", "uploads", path.basename(url.pathname)));
  }

  let pathname;
  try { pathname = decodeURIComponent(url.pathname); } catch { return send(res, 400, "Bad request"); }
  const relative = pathname === "/" ? "index.html" : pathname.replace(/^\/+/, "");
  return serveFile(req, res, path.resolve(root, relative));
});

server.on("error", (error) => {
  if (error.code === "EADDRINUSE") {
    console.log(`Tripiva test preview is already running at http://localhost:${port}/`);
    return;
  }
  throw error;
});
server.listen(port, "127.0.0.1", () => {
  console.log(`Tripiva test preview is ready at http://localhost:${port}/`);
  console.log("This local preview does not write to GitHub or the live site.");
});
