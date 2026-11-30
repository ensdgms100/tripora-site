const escapeXml = (value = "") => String(value).replace(/[<>&'\"]/g, (character) => ({
  "<": "&lt;", ">": "&gt;", "&": "&amp;", "'": "&apos;", '"': "&quot;",
})[character]);

function storySlug(entry) {
  const source = [entry.cityEn || entry.city, entry.countryEn || entry.country, entry.titleEn || entry.title].filter(Boolean).join(" ") || entry.id;
  let hash = 2166136261;
  for (const char of String(entry.id || "")) { hash ^= char.charCodeAt(0); hash = Math.imul(hash, 16777619); }
  const suffix = (hash >>> 0).toString(36).padStart(7, "0").slice(-7);
  return `${String(source).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 96) || "travel-story"}-${suffix}`;
}

export default async (request) => {
  if (request.method !== "GET" && request.method !== "HEAD") return new Response("Method not allowed", { status: 405 });
  try {
    const origin = new URL(request.url).origin;
    const response = await fetch(new URL("/api/entries", request.url), { headers: { accept: "application/json" } });
    if (!response.ok) throw new Error("entries unavailable");
    const entries = await response.json();
    if (!Array.isArray(entries)) throw new Error("entries unavailable");

    const urls = [`<url><loc>${escapeXml(`${origin}/`)}</loc></url>`, `<url><loc>${escapeXml(`${origin}/privacy.html`)}</loc></url>`];
    for (const entry of entries) {
      if (!entry?.id || entry.hideFromPublic || !entry.guide) continue;
      const english = `${origin}/journeys/${storySlug(entry)}`;
      const hasEnglish = Boolean(entry.titleEn && entry.storyEn);
      const hasTurkish = Boolean(entry.title && entry.story);
      if (hasEnglish && hasTurkish) {
        const turkish = `${english}?lang=tr`;
        const alternates = `<xhtml:link rel="alternate" hreflang="en" href="${escapeXml(english)}"/><xhtml:link rel="alternate" hreflang="tr" href="${escapeXml(turkish)}"/><xhtml:link rel="alternate" hreflang="x-default" href="${escapeXml(english)}"/>`;
        urls.push(`<url><loc>${escapeXml(english)}</loc>${alternates}</url>`, `<url><loc>${escapeXml(turkish)}</loc>${alternates}</url>`);
      } else if (hasEnglish) {
        urls.push(`<url><loc>${escapeXml(english)}</loc></url>`);
      } else if (hasTurkish) {
        urls.push(`<url><loc>${escapeXml(`${english}?lang=tr`)}</loc></url>`);
      }
    }
    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">${urls.join("")}</urlset>`;
    return new Response(request.method === "HEAD" ? null : xml, { status: 200, headers: {
      "content-type": "application/xml; charset=utf-8", "cache-control": "public, max-age=300", "x-content-type-options": "nosniff",
    }});
  } catch {
    return new Response("Sitemap is temporarily unavailable.", { status: 503, headers: { "content-type": "text/plain; charset=utf-8", "retry-after": "60" } });
  }
};

export const config = { path: "/sitemap.xml" };
