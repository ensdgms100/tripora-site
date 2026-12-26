import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { purgeCache } from "@netlify/cache";

const MAX_BODY = 6 * 1024 * 1024;
export const fail = (status, message) => Object.assign(new Error(message), { status });

export function response(status, data, headers = {}) {
  return new Response(JSON.stringify(data), { status, headers: {
    "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "same-origin", "X-Frame-Options": "DENY", ...headers,
  } });
}

// Public pages stay in Netlify's cache until something is saved in the admin page (see refresh).
export const cached = (vary = "query=lang") => ({
  "Cache-Control": "public, max-age=0, must-revalidate",
  "Netlify-CDN-Cache-Control": "public, durable, s-maxage=600, stale-while-revalidate=86400",
  "Netlify-Cache-Tag": "places", "Netlify-Vary": vary,
});
export async function refresh() {
  if (globalThis.TRIPIVA_STORE) return;
  try { await purgeCache({ tags: ["places"] }); } catch (error) { console.error("Cache could not be cleared; pages refresh by themselves within ten minutes.", error); }
}

export async function readBody(request) {
  const text = await request.text();
  if (Buffer.byteLength(text, "utf8") > MAX_BODY) throw fail(413, "İstek çok büyük.");
  try { return JSON.parse(text || "{}"); } catch { throw fail(400, "Geçersiz veri."); }
}

export function sameOrigin(request) {
  const origin = request.headers.get("origin");
  if (!origin) return true;
  try { return new URL(origin).host === new URL(request.url).host; } catch { return false; }
}

const hash = (value) => createHash("sha256").update(value).digest();
export const equalText = (left, right) => timingSafeEqual(hash(left), hash(right));

// The password signs the session, so changing it in Netlify also ends every open session.
export function sessionCookie(user, password) {
  const encoded = Buffer.from(JSON.stringify({ user, expires: Date.now() + 12 * 60 * 60 * 1000, nonce: randomBytes(16).toString("hex") })).toString("base64url");
  const signature = createHmac("sha256", password).update(encoded).digest("base64url");
  return `tripora_session=${encoded}.${signature}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=43200`;
}

export function isAdmin(request) {
  const username = process.env.ADMIN_USERNAME, password = process.env.ADMIN_PASSWORD;
  if (!username || !password) return false;
  const token = (request.headers.get("cookie") || "").match(/(?:^|;\s*)tripora_session=([\w-]+)\.([\w-]+)/);
  if (!token) return false;
  const expected = createHmac("sha256", password).update(token[1]).digest(), actual = Buffer.from(token[2], "base64url");
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return false;
  try {
    const session = JSON.parse(Buffer.from(token[1], "base64url").toString("utf8"));
    return session.user === username && session.expires > Date.now();
  } catch { return false; }
}

// Counts attempts per visitor in ten-minute windows. Only a one-way hash of the address is kept.
export async function tooMany(db, request, kind, limit) {
  const ip = request.headers.get("x-nf-client-connection-ip") || "unknown";
  const key = `rate/${kind}${hash(ip).toString("hex")}`, now = Date.now();
  const attempts = ((await db.get(key, { type: "json" })) || []).filter((time) => now - time < 10 * 60 * 1000);
  if (attempts.length >= limit) return true;
  await db.setJSON(key, [...attempts, now]);
  return false;
}
