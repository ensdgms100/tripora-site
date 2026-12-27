import { randomBytes } from "node:crypto";
import { store } from "../lib/store.mjs";
import { allPlaces, placeSlugs, publicList, slugify, uniqueSlug, withGuide } from "../lib/places.mjs";
import { cached, equalText, fail, isAdmin, readBody, refresh, response, sameOrigin, sessionCookie, tooMany } from "../lib/http.mjs";

const MEDIA = /^\/api\/media\/trip-[a-f0-9]+\.(?:jpg|webp)$/;
const text = (value, max) => (typeof value === "string" ? value.trim().slice(0, max) : "");
const rows = (value, max, limits) => (Array.isArray(value) ? value : []).slice(0, max).map((row) => limits.map((limit, i) => text(row?.[i], limit)));
const pair = (value, max) => rows(value, max, [160, 3000]).filter((row) => row[0] || row[1]);
const numbers = (value, a, b) => (Array.isArray(value) && value.length === 2 && value.every(Number.isFinite) && Math.abs(value[0]) <= a && Math.abs(value[1]) <= b ? value : undefined);

function instagram(value) {
  if (!text(value, 500)) return "";
  try {
    const url = new URL(text(value, 500)), post = url.pathname.match(/^\/(?:[\w.]+\/)?((?:p|reel|tv)\/[\w-]+)\/?$/);
    if (url.protocol === "https:" && /^(www\.)?instagram\.com$/.test(url.hostname) && post) return `https://www.instagram.com/${post[1]}/`;
  } catch {}
  throw fail(400, "Geçerli bir Instagram gönderi bağlantısı eklemelisin.");
}

function cleanGuide(guide = {}) {
  return {
    lead: text(guide.lead, 300), intro: [0, 1].map((i) => text(guide.intro?.[i], 3000)), facts: pair(guide.facts, 12),
    days: [0, 1, 2].map((i) => rows([guide.days?.[i]], 1, [160, 3000, 3000, 3000])[0]), stops: pair(guide.stops, 40), eat: pair(guide.eat, 20),
    extra: [text(guide.extra?.[0], 160), text(guide.extra?.[1], 5000)], know: pair(guide.know, 20), half: text(guide.half, 3000),
  };
}

// Either three complete days with eight places, or a short guide: one day with four places.
function planned(guide, tr) {
  const short = !tr.days[1][0] && !tr.days[2][0], days = short ? guide.days.slice(0, 1) : guide.days;
  return days.every((day) => day[0] && day[1]) && guide.stops.length >= (short ? 4 : 8);
}

// Builds a complete record from what the admin page sent; anything unknown is dropped.
function cleanPlace(body, current) {
  const g = { tr: cleanGuide(body.g?.tr), en: cleanGuide(body.g?.en) };
  const side = (language) => {
    const from = body[language] || {}, other = body.tr || {};
    return {
      city: text(from.city, 70) || text(other.city, 70), country: text(from.country, 60) || text(other.country, 60),
      title: text(from.title, 90), line: text(from.line, 150), story: text(from.story, 12000), lead: g[language].lead,
      days: g[language].days, stops: g[language].stops.map((stop) => stop[0]),
      ...(current?.[language]?.guide && { guide: current[language].guide }),
    };
  };
  const place = {
    slug: current?.slug, ...(current?.photo && { photo: current.photo }),
    ...(MEDIA.test(body.img) ? { img: body.img, ...(MEDIA.test(body.imgSmall) && { imgSmall: body.imgSmall }) } : current?.photo ? {} : { isNew: true }),
    more: (Array.isArray(body.more) ? body.more : []).filter((url) => MEDIA.test(url)).slice(0, 6), alt: text(body.alt, 160),
    color: /^#[0-9a-f]{6}$/.test(body.color) ? body.color : "#3b4852", side: "lrtb".includes(body.side || "-") ? body.side : "r",
    ll: numbers(body.ll, 90, 180), xy: numbers(body.xy, 1e5, 1e5), wxy: numbers(body.wxy, 1000, 504),
    date: /^\d{4}-(0[1-9]|1[0-2])$/.test(body.date) ? body.date : new Date().toISOString().slice(0, 7),
    region: ["Avrupa", "Asya", "Afrika", "Amerika", "Okyanusya"].includes(body.region) ? body.region : "Avrupa",
    updated: new Date().toISOString().slice(0, 10), insta: instagram(body.insta), hidden: body.hidden === true,
    tr: side("tr"), en: side("en"), g, sources: rows(body.sources, 20, [200, 200, 500]).filter((source) => /^https:\/\/\S+$/.test(source[2])), old: current?.old || [],
  };
  if (!place.tr.city) throw fail(400, "Önce şehir adını yaz.");
  if (!place.hidden) {
    // A city may be published with its photo and note alone, but a guide that was started has to be finished.
    const written = JSON.stringify(g).replace(/"\w+":|[^\p{L}\d]/gu, "");
    const noted = ["tr", "en"].every((l) => place[l].title && place[l].story);
    const full = !written || (place.sources.length >= 2 && ["tr", "en"].every((l) => g[l].lead && g[l].intro[0] && planned(g[l], g.tr)));
    if (!noted || !full || place.isNew || !place.ll || !place.wxy || !place.tr.country) throw fail(400, "Yayına almadan önce eksikleri tamamla ya da taslak olarak kaydet.");
  }
  return place;
}

async function saveImage(db, data) {
  const match = typeof data === "string" && data.match(/^data:image\/(jpeg|webp);base64,([A-Za-z0-9+/=]+)$/);
  if (!match) throw fail(400, "Fotoğraf biçimi desteklenmiyor.");
  const bytes = Buffer.from(match[2], "base64");
  if (!bytes.length || bytes.length > 4 * 1024 * 1024) throw fail(413, "Fotoğraf boyutu çok büyük.");
  const name = `trip-${randomBytes(16).toString("hex")}.${match[1] === "webp" ? "webp" : "jpg"}`;
  await db.set(name, bytes, { metadata: { contentType: `image/${match[1]}` } });
  return `/api/media/${name}`;
}

const readMessages = async (db) => (await db.get("messages/index", { type: "json" })) || [];

async function handle(request) {
  const { pathname } = new URL(request.url), { method } = request, db = store();

  if (method === "GET") {
    if (pathname === "/api/places") return response(200, publicList(await allPlaces(db)), cached());
    const one = pathname.match(/^\/api\/places\/([\w-]+)$/);
    if (one && (await placeSlugs(db)).includes(one[1])) {
      const place = withGuide(await db.get(`places/${one[1]}`, { type: "json" }));
      if (place && !place.hidden) { const { old, ...shown } = place; return response(200, shown, cached()); }
    }
    if (pathname === "/api/session") return response(200, { authenticated: isAdmin(request) });
    if (MEDIA.test(pathname)) {
      const image = await db.get(pathname.slice("/api/media/".length), { type: "arrayBuffer" });
      if (image) return new Response(image, { headers: { "Content-Type": pathname.endsWith(".webp") ? "image/webp" : "image/jpeg", "Cache-Control": "public, max-age=31536000, immutable", "Netlify-CDN-Cache-Control": "public, durable, s-maxage=31536000", "X-Content-Type-Options": "nosniff" } });
    }
  } else if (!sameOrigin(request)) throw fail(403, "İstek reddedildi.");

  if (method === "POST" && pathname === "/api/login") {
    const body = await readBody(request), user = process.env.ADMIN_USERNAME || "", password = process.env.ADMIN_PASSWORD || "";
    if (await tooMany(db, request, "login-", 10)) throw fail(429, "Çok fazla deneme yapıldı. On dakika sonra tekrar dene.");
    if (!user || !password || !equalText(text(body.username, 100), user) || !equalText(String(body.password || ""), password)) throw fail(401, "Kullanıcı adı veya şifre doğru değil.");
    return response(200, { authenticated: true }, { "Set-Cookie": sessionCookie(user, password) });
  }
  if (method === "POST" && pathname === "/api/logout") return response(200, { authenticated: false }, { "Set-Cookie": "tripora_session=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0" });

  if (method === "POST" && pathname === "/api/contact") {
    const body = await readBody(request);
    if (text(body.website, 200)) return response(200, { sent: true });
    const name = text(body.name, 80), email = text(body.email, 254), message = text(body.message, 2000);
    if (!name || !/^\S+@\S+\.\S+$/.test(email) || message.length < 5) throw fail(400, "Ad, geçerli bir e-posta ve mesaj gerekli.");
    if (await tooMany(db, request, "", 5)) throw fail(429, "Çok kısa sürede fazla mesaj gönderildi. Biraz sonra tekrar dene.");
    await db.setJSON("messages/index", [{ id: randomBytes(16).toString("hex"), name, email, message, createdAt: new Date().toISOString(), read: false }, ...(await readMessages(db))]);
    return response(201, { sent: true });
  }

  if (!/^\/api\/(admin|messages|media|places)(\/|$)/.test(pathname) || (method === "GET" && !/^\/api\/(admin|messages)/.test(pathname))) throw fail(404, "Bulunamadı.");
  if (!isAdmin(request)) throw fail(401, "Yönetici girişi gerekli.");

  if (method === "GET" && pathname === "/api/admin/places") return response(200, await allPlaces(db));
  if (method === "GET" && pathname === "/api/messages") return response(200, await readMessages(db));
  if (method === "POST" && pathname === "/api/media") return response(201, { url: await saveImage(db, (await readBody(request)).data) });

  const message = pathname.match(/^\/api\/messages\/([\w-]+)$/);
  if (message) {
    const messages = await readMessages(db), found = messages.find((item) => item.id === message[1]);
    if (!found) throw fail(404, "Mesaj bulunamadı.");
    if (method === "PATCH") { found.read = (await readBody(request)).read === true; await db.setJSON("messages/index", messages); return response(200, { updated: true }); }
    if (method === "DELETE") { await db.setJSON("messages/index", messages.filter((item) => item !== found)); return response(200, { deleted: true }); }
  }

  if (method === "POST" && pathname === "/api/places") {
    const slugs = await placeSlugs(db), place = cleanPlace(await readBody(request));
    place.slug = uniqueSlug(slugify(place.en.city) || slugify(place.tr.city) || "sehir", slugs);
    await db.setJSON(`places/${place.slug}`, place);
    await db.setJSON("places/index", [place.slug, ...slugs]);
    await refresh();
    return response(201, place);
  }
  const edit = pathname.match(/^\/api\/places\/([\w-]+)$/);
  if (edit) {
    const slugs = await placeSlugs(db), current = slugs.includes(edit[1]) && (await db.get(`places/${edit[1]}`, { type: "json" }));
    if (!current) throw fail(404, "Şehir bulunamadı.");
    if (method === "PUT") {
      const place = cleanPlace(await readBody(request), current);
      await db.setJSON(`places/${place.slug}`, place);
      await refresh();
      return response(200, place);
    }
    if (method === "DELETE") {
      // Kept under trash/ so that a mistaken delete can be undone by hand.
      await db.setJSON(`trash/${current.slug}-${Date.now()}`, current);
      await db.setJSON("places/index", slugs.filter((slug) => slug !== current.slug));
      await db.delete(`places/${current.slug}`);
      await refresh();
      return response(200, { deleted: true });
    }
  }
  throw fail(404, "Bulunamadı.");
}

export default async (request) => {
  try { return await handle(request); } catch (error) {
    if (!error.status) console.error(error);
    return response(error.status || 500, { error: error.status ? error.message : "Sunucuda bir sorun oluştu." });
  }
};

export const config = { path: "/api/*" };
