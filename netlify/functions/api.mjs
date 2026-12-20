import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { getStore } from "@netlify/blobs";
import { SEED_ENTRIES } from "./seed-data.mjs";

const store = () => getStore({ name: "tripora-data", consistency: "strong" });
const MAX_BODY = 9 * 1024 * 1024;

function response(status, data, extraHeaders = {}) {
  const isText = typeof data === "string";
  return new Response(isText ? data : JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": isText ? "text/plain; charset=utf-8" : "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "same-origin",
      "X-Frame-Options": "DENY",
      ...extraHeaders,
    },
  });
}

function cleanText(value, max) {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

async function readBody(request) {
  const length = Number(request.headers.get("content-length") || 0);
  if (length > MAX_BODY) throw Object.assign(new Error("İstek çok büyük."), { status: 413 });
  const text = await request.text();
  if (Buffer.byteLength(text, "utf8") > MAX_BODY) throw Object.assign(new Error("İstek çok büyük."), { status: 413 });
  try {
    return JSON.parse(text || "{}");
  } catch {
    throw Object.assign(new Error("Geçersiz veri."), { status: 400 });
  }
}

function sameOrigin(request) {
  const origin = request.headers.get("origin");
  if (!origin) return true;
  try {
    return new URL(origin).host === new URL(request.url).host;
  } catch {
    return false;
  }
}

function parseCookies(header = "") {
  return Object.fromEntries(header.split(";").map((part) => {
    const index = part.indexOf("=");
    return index < 0 ? ["", ""] : [part.slice(0, index).trim(), part.slice(index + 1).trim()];
  }).filter(([key]) => key));
}

function hash(value) {
  return createHash("sha256").update(value).digest();
}

function equalText(left, right) {
  return timingSafeEqual(hash(left), hash(right));
}

function signedSession(secret, payload) {
  const encoded = Buffer.from(payload).toString("base64url");
  const signature = createHmac("sha256", secret).update(encoded).digest("base64url");
  return `${encoded}.${signature}`;
}

function isAdmin(request) {
  const username = process.env.ADMIN_USERNAME;
  const password = process.env.ADMIN_PASSWORD;
  if (!username || !password) return false;
  const token = parseCookies(request.headers.get("cookie") || "").tripora_session;
  if (!token) return false;
  const [encoded, signature] = token.split(".");
  if (!encoded || !signature) return false;
  const expected = createHmac("sha256", password).update(encoded).digest();
  let actual;
  try { actual = Buffer.from(signature, "base64url"); } catch { return false; }
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return false;
  try {
    const session = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8"));
    return session.user === username && session.expires > Date.now();
  } catch {
    return false;
  }
}

async function entriesIndex(db) {
  let ids = await db.get("entries/index", { type: "json" });
  if (!ids) {
    const seeded = await db.get("meta/seeded");
    if (!seeded) {
      ids = SEED_ENTRIES.map((entry) => entry.id);
      for (const entry of SEED_ENTRIES) await db.setJSON(`entries/${entry.id}`, entry);
      await db.setJSON("entries/index", ids);
      await db.set("meta/seeded", "yes");
    } else {
      ids = [];
    }
  }
  const knownIds = new Set(ids);
  const additions = SEED_ENTRIES.filter((entry) => !knownIds.has(entry.id));
  if (additions.length) {
    for (const entry of additions) await db.setJSON(`entries/${entry.id}`, entry);
    ids = [...ids, ...additions.map((entry) => entry.id)];
    await db.setJSON("entries/index", ids);
  }
  // Fill only missing English fields once; preserve every existing Netlify Blob edit.
  if (!(await db.get("meta/seed-translations-v1"))) {
    const seedById = new Map(SEED_ENTRIES.map((entry) => [entry.id, entry]));
    for (const id of ids) {
      const current = await db.get(`entries/${id}`, { type: "json" });
      const seed = seedById.get(id);
      if (!current || !seed) continue;
      let changed = false;
      for (const key of ["countryEn", "cityEn", "titleEn", "excerptEn", "storyEn"]) {
        if (!(typeof current[key] === "string" && current[key].trim()) && typeof seed[key] === "string" && seed[key].trim()) {
          current[key] = seed[key];
          changed = true;
        }
      }
      if (changed) await db.setJSON(`entries/${id}`, current);
    }
    await db.set("meta/seed-translations-v1", "yes");
  }
  if (!(await db.get("meta/algiers-english-fix-v1"))) {
    const current = await db.get("entries/trip-af276d7f-758f-4af4-9372-54b1285616aa", { type: "json" });
    if (current) {
      let changed = false;
      const fixes = {
        cityEn: ["Ancient Roman ruins", "Algiers"],
        titleEn: ["Where Ancient Stones Still Speak", "The White City by the Mediterranean"],
        excerptEn: ["Weathered Roman columns rise above an open landscape, carrying Algeria's layered history into view.", "White façades climb above the Mediterranean, giving Algiers its distinctive coastal skyline."],
        storyEn: ["Among Algeria's ancient stone ruins, rows of weathered columns stand beneath a wide, changing sky. Their carved capitals and timeworn surfaces hint at the lives once gathered here. I walk slowly between the stones, taking in the quiet landscape and the many layers of history held in this place.", "Algiers unfolds across steep streets and bright façades above the Mediterranean. In the Casbah, narrow lanes and historic houses invite a slower walk; nearer the waterfront, the view opens to sea and sky. Give the hillside routes time, wear comfortable shoes, and pause to look back toward the bay. For a first visit, combine the historic centre with a coastal walk rather than trying to cover every district in one day."]
      };
      for (const [key, [oldValue, newValue]] of Object.entries(fixes)) {
        if (current[key] === oldValue) { current[key] = newValue; changed = true; }
      }
      if (changed) await db.setJSON("entries/trip-af276d7f-758f-4af4-9372-54b1285616aa", current);
    }
    await db.set("meta/algiers-english-fix-v1", "yes");
  }
  // Replace only the original guide placeholder excerpts; keep any admin-edited copy intact.
  if (!(await db.get("meta/guide-excerpts-v1"))) {
    const seedById = new Map(SEED_ENTRIES.map((entry) => [entry.id, entry]));
    const oldTurkish = "Bu şehir rehberi taslağını yönetim panelinden 10 öneri, yeme içme, alışveriş ve günlük rota bilgileriyle tamamla.";
    const oldEnglish = "Draft city guide. Add 10 sights, food and shopping recommendations, plus a sample day-by-day route in the admin page.";
    for (const id of ids) {
      const current = await db.get(`entries/${id}`, { type: "json" });
      const seed = seedById.get(id);
      if (!current || !seed || !seed.guide) continue;
      let changed = false;
      if (current.excerpt === oldTurkish && seed.excerpt) { current.excerpt = seed.excerpt; changed = true; }
      if (current.excerptEn === oldEnglish && seed.excerptEn) { current.excerptEn = seed.excerptEn; changed = true; }
      if (changed) await db.setJSON(`entries/${id}`, current);
    }
    await db.set("meta/guide-excerpts-v1", "yes");
  }
  // Apply this reviewed editorial update once to persistent Netlify Blobs.
  // Only guide copy and its citations move; photos, titles, IDs, visibility,
  // and any non-guide/admin fields remain untouched.
  if (!(await db.get("meta/guide-editorial-review-2026-12-11-v1"))) {
    const seedById = new Map(SEED_ENTRIES.map((entry) => [entry.id, entry]));
    const fields = ["excerpt", "excerptEn", "story", "storyEn", "guideSources", "guideUpdatedAt", "guideEditorialVersion"];
    for (const id of ids) {
      const current = await db.get(`entries/${id}`, { type: "json" });
      const seed = seedById.get(id);
      if (!current?.guide || !seed?.guide || seed.guideEditorialVersion !== "2026-12-11-v1") continue;
      for (const key of fields) {
        if (seed[key] !== undefined) current[key] = seed[key];
      }
      await db.setJSON(`entries/${id}`, current);
    }
    await db.set("meta/guide-editorial-review-2026-12-11-v1", "yes");
  }
  // Publish the reviewed city-guide copy from the repository seed to persistent Netlify Blobs.
  // Limit this one-time migration to records still carrying the previous editorial version,
  // so any guide edited in the admin after that version is preserved.
  if (!(await db.get("meta/guide-editorial-review-2026-12-20-v2"))) {
    const seedById = new Map(SEED_ENTRIES.map((entry) => [entry.id, entry]));
    const fields = ["story", "storyEn", "guideSources", "guideUpdatedAt", "guideEditorialVersion"];
    for (const id of ids) {
      const current = await db.get(`entries/${id}`, { type: "json" });
      const seed = seedById.get(id);
      if (!current?.guide || !seed?.guide || seed.guideEditorialVersion !== "2026-12-20-v2") continue;
      if (current.guideEditorialVersion !== "2026-12-11-v1") continue;
      for (const key of fields) {
        if (seed[key] !== undefined) current[key] = seed[key];
      }
      await db.setJSON(`entries/${id}`, current);
    }
    await db.set("meta/guide-editorial-review-2026-12-20-v2", "yes");
  }
  return ids;
}

async function allEntries(db) {
  const ids = await entriesIndex(db);
  const entries = (await Promise.all(ids.map((id) => db.get(`entries/${id}`, { type: "json" })))).filter(Boolean);
  return entries.sort((a, b) => {
    const dateA = /^\d{4}-\d{2}$/.test(a.date || "") ? a.date : "";
    const dateB = /^\d{4}-\d{2}$/.test(b.date || "") ? b.date : "";
    return dateB.localeCompare(dateA);
  });
}

async function allMessages(db) {
  return (await db.get("messages/index", { type: "json" })) || [];
}

async function saveMessages(db, messages) {
  await db.setJSON("messages/index", messages);
}

function normalizedEntry(body, id, image) {
  return {
    id,
    country: cleanText(body.country, 60),
    city: cleanText(body.city, 70),
    continent: cleanText(body.continent, 24),
    date: /^\d{4}-\d{2}$/.test(body.date || "") ? body.date : "",
    title: cleanText(body.title, 90),
    excerpt: cleanText(body.excerpt, 150),
    story: cleanText(body.story, 12000),
    transportNotes: cleanText(body.transportNotes, 3000),
    foodNotes: cleanText(body.foodNotes, 3000),
    fieldNotes: cleanText(body.fieldNotes, 3000),
    practicalNotes: cleanText(body.practicalNotes, 3000),
    countryEn: cleanText(body.countryEn, 60),
    cityEn: cleanText(body.cityEn, 70),
    titleEn: cleanText(body.titleEn, 90),
    excerptEn: cleanText(body.excerptEn, 150),
    storyEn: cleanText(body.storyEn, 12000),
    transportNotesEn: cleanText(body.transportNotesEn, 3000),
    foodNotesEn: cleanText(body.foodNotesEn, 3000),
    fieldNotesEn: cleanText(body.fieldNotesEn, 3000),
    practicalNotesEn: cleanText(body.practicalNotesEn, 3000),
    instagramUrl: cleanText(body.instagramUrl, 500),
    guide: Boolean(body.guide),
    guideDays: Math.max(0, Math.min(30, Math.floor(Number(body.guideDays) || 0))),
    guideCount: Math.max(0, Math.min(50, Math.floor(Number(body.guideCount) || 0))),
    guideType: body.guideType === "things" ? "things" : "days",
    hideFromPublic: Boolean(body.hideFromPublic),
    image,
  };
}

function validInstagramPostUrl(value = "") {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && ["instagram.com", "www.instagram.com"].includes(url.hostname) && /^\/(p|reel|tv)\/[^/]+\/?$/.test(url.pathname);
  } catch {
    return false;
  }
}

function validateEntry(entry) {
  if (!entry.country || !entry.city || !entry.title || !entry.image) return "Ülke, şehir, başlık ve fotoğraf gerekli.";
  if (!["Avrupa", "Asya", "Afrika", "Amerika", "Okyanusya"].includes(entry.continent)) return "Bir kıta seçmelisin.";
  if (entry.instagramUrl && !validInstagramPostUrl(entry.instagramUrl)) return "Geçerli bir Instagram gönderi bağlantısı eklemelisin.";
  if (entry.guide && !entry.hideFromPublic && String(entry.story||'').trim().length < 1000) return 'Şehir rehberini yayına almadan önce metni tamamla.';
  return "";
}

async function storeImage(db, imageData) {
  if (typeof imageData !== "string") return null;
  const match = imageData.match(/^data:image\/(jpeg|webp);base64,([A-Za-z0-9+/=]+)$/);
  if (!match) throw Object.assign(new Error("Fotoğraf biçimi desteklenmiyor."), { status: 400 });
  const extension = match[1] === "webp" ? "webp" : "jpg";
  const contentType = match[1] === "webp" ? "image/webp" : "image/jpeg";
  const bytes = Buffer.from(match[2], "base64");
  if (!bytes.length || bytes.length > 5 * 1024 * 1024) throw Object.assign(new Error("Fotoğraf boyutu çok büyük."), { status: 413 });
  const filename = `trip-${randomBytes(16).toString("hex")}.${extension}`;
  await db.set(filename, bytes, { metadata: { contentType } });
  return `/api/media/${filename}`;
}

async function removeImage(db, image) {
  const match = typeof image === "string" && image.match(/^\/api\/media\/(trip-[a-f0-9]+\.(?:jpg|webp))$/);
  if (match) await db.delete(match[1]);
}

export default async (request) => {
  const url = new URL(request.url);
  const db = store();
  try {
    if (request.method === "GET" && url.pathname === "/api/entries") return response(200, await allEntries(db));
    if (request.method === "GET" && url.pathname === "/api/session") return response(200, { authenticated: isAdmin(request) });

    if (request.method === "POST" && url.pathname === "/api/login") {
      if (!sameOrigin(request)) return response(403, { error: "İstek reddedildi." });
      const body = await readBody(request);
      const username = cleanText(body.username, 100);
      const password = typeof body.password === "string" ? body.password : "";
      const adminUser = process.env.ADMIN_USERNAME || "";
      const adminPassword = process.env.ADMIN_PASSWORD || "";
      if (!adminUser || !adminPassword || !equalText(username, adminUser) || !equalText(password, adminPassword)) {
        return response(401, { error: "Kullanıcı adı veya şifre doğru değil." });
      }
      const token = signedSession(adminPassword, JSON.stringify({ user: adminUser, expires: Date.now() + 12 * 60 * 60 * 1000, nonce: randomBytes(16).toString("hex") }));
      return response(200, { authenticated: true }, { "Set-Cookie": `tripora_session=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=43200` });
    }

    if (request.method === "POST" && url.pathname === "/api/logout") {
      if (!sameOrigin(request)) return response(403, { error: "İstek reddedildi." });
      return response(200, { authenticated: false }, { "Set-Cookie": "tripora_session=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0" });
    }

    if (request.method === "POST" && url.pathname === "/api/contact") {
      if (!sameOrigin(request)) return response(403, { error: "İstek reddedildi." });
      const body = await readBody(request);
      if (cleanText(body.website, 200)) return response(200, { sent: true });
      const name = cleanText(body.name, 80);
      const email = cleanText(body.email, 254);
      const message = cleanText(body.message, 2000);
      if (!name || !/^\S+@\S+\.\S+$/.test(email) || message.length < 5) return response(400, { error: "Ad, geçerli bir e-posta ve mesaj gerekli." });
      const ip = request.headers.get("x-nf-client-connection-ip") || request.headers.get("x-forwarded-for")?.split(",")[0].trim() || "unknown";
      const key = `rate/${hash(ip).toString("hex")}`;
      const now = Date.now();
      const attempts = ((await db.get(key, { type: "json" })) || []).filter((time) => now - time < 10 * 60 * 1000);
      if (attempts.length >= 5) return response(429, { error: "Çok kısa sürede fazla mesaj gönderildi. Biraz sonra tekrar dene." });
      attempts.push(now);
      await db.setJSON(key, attempts);
      const messages = await allMessages(db);
      messages.unshift({ id: randomBytes(16).toString("hex"), name, email, message, createdAt: new Date(now).toISOString(), read: false });
      await saveMessages(db, messages);
      return response(201, { sent: true });
    }

    if (request.method === "GET" && url.pathname === "/api/messages") {
      if (!isAdmin(request)) return response(401, { error: "Yönetici girişi gerekli." });
      return response(200, await allMessages(db));
    }

    const messageMatch = url.pathname.match(/^\/api\/messages\/([\w-]+)$/);
    if (messageMatch) {
      if (!isAdmin(request)) return response(401, { error: "Yönetici girişi gerekli." });
      if (!sameOrigin(request)) return response(403, { error: "İstek reddedildi." });
      if (request.method === "PATCH") {
        const messages = await allMessages(db);
        const message = messages.find((item) => item.id === messageMatch[1]);
        if (!message) return response(404, { error: "Mesaj bulunamadı." });
        const body = await readBody(request);
        message.read = body.read === true;
        await saveMessages(db, messages);
        return response(200, { updated: true });
      }
    }

    const mediaMatch = url.pathname.match(/^\/api\/media\/(trip-[a-f0-9]+\.(?:jpg|webp))$/);
    if (request.method === "GET" && mediaMatch) {
      const image = await db.get(mediaMatch[1], { type: "arrayBuffer" });
      if (!image) return response(404, "Bulunamadı.");
      const contentType = mediaMatch[1].endsWith(".webp") ? "image/webp" : "image/jpeg";
      return new Response(image, { headers: { "Content-Type": contentType, "Cache-Control": "public, max-age=86400", "X-Content-Type-Options": "nosniff" } });
    }

    if (url.pathname.startsWith("/api/entries")) {
      if (!isAdmin(request)) return response(401, { error: "Yönetici girişi gerekli." });
      if (!sameOrigin(request)) return response(403, { error: "İstek reddedildi." });
      if (request.method === "POST" && url.pathname === "/api/entries") {
        const body = await readBody(request);
        const image = body.imageData ? await storeImage(db, body.imageData) : null;
        const entry = normalizedEntry(body, `trip-${randomBytes(16).toString("hex")}`, image);
        const error = validateEntry(entry);
        if (error) { if (image) await removeImage(db, image); return response(400, { error }); }
        const ids = await entriesIndex(db);
        await db.setJSON(`entries/${entry.id}`, entry);
        await db.setJSON("entries/index", [entry.id, ...ids]);
        return response(201, entry);
      }
      const match = url.pathname.match(/^\/api\/entries\/([\w-]+)$/);
      if (match) {
        const ids = await entriesIndex(db);
        if (!ids.includes(match[1])) return response(404, { error: "Gezi notu bulunamadı." });
        const current = await db.get(`entries/${match[1]}`, { type: "json" });
        if (request.method === "PUT") {
          const body = await readBody(request);
          let image = current.image;
          if (body.imageData) image = await storeImage(db, body.imageData);
          const updated = normalizedEntry(body, current.id, image);
          const error = validateEntry(updated);
          if (error) { if (image !== current.image) await removeImage(db, image); return response(400, { error }); }
          await db.setJSON(`entries/${updated.id}`, updated);
          if (image !== current.image) await removeImage(db, current.image);
          return response(200, updated);
        }
        if (request.method === "DELETE") {
          await db.setJSON("entries/index", ids.filter((id) => id !== match[1]));
          await db.delete(`entries/${match[1]}`);
          await removeImage(db, current.image);
          return response(200, { deleted: true });
        }
      }
    }

    return response(404, { error: "Bulunamadı." });
  } catch (error) {
    return response(error.status || 500, { error: error.status ? error.message : "Sunucuda bir sorun oluştu." });
  }
};

export const config = { path: "/api/*" };




