function escapeHtml(value = "") {
  return String(value).replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[character]);
}

function storySlug(entry) {
  const source = [entry.cityEn || entry.city, entry.countryEn || entry.country, entry.titleEn || entry.title].filter(Boolean).join(" ") || entry.id;
  let hash = 2166136261;
  for (const char of String(entry.id || "")) { hash ^= char.charCodeAt(0); hash = Math.imul(hash, 16777619); }
  const suffix = (hash >>> 0).toString(36).padStart(7, "0").slice(-7);
  return `${String(source).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 96) || "travel-story"}-${suffix}`;
}

function uniqueValues(values) {
  return new Set(values.map((value) => String(value || "").trim()).filter(Boolean)).size;
}

function countryMarkup(entries, language) {
  const countries = new Map();
  for (const entry of entries) {
    const name = String(entry.country || "").trim();
    if (!name) continue;
    const key = name.toLocaleLowerCase("tr-TR");
    const current = countries.get(key) || { name, nameEn: "" };
    if (!current.nameEn && entry.countryEn) current.nameEn = String(entry.countryEn).trim();
    countries.set(key, current);
  }

  const places = [...countries.values()].sort((a, b) =>
    (a.nameEn || a.name).localeCompare(b.nameEn || b.name, language === "tr" ? "tr" : "en"),
  );
  const count = places.length;
  const countLabel = language === "tr" ? `${count} ülke` : `${count} ${count === 1 ? "country" : "countries"}`;
  const title = language === "tr" ? "Gezilen ülkeler" : "Countries visited";
  const names = places.map((place) => language === "tr" ? place.name : (place.nameEn || place.name));
  const intro = language === "tr"
    ? `Tripiva gezi günlüğünde ${count} ülkeden hikâyeler var: ${names.join(", ")}.`
    : `Tripiva features travel stories from ${count} ${count === 1 ? "country" : "countries"}: ${names.join(", ")}.`;
  const items = places.map((place) => {
    const primary = language === "tr" ? place.name : (place.nameEn || place.name);
    const secondary = language === "tr" ? place.nameEn : place.name;
    const otherName = secondary && secondary.toLocaleLowerCase("tr-TR") !== primary.toLocaleLowerCase("tr-TR")
      ? ` <span class="country-index-secondary">(${escapeHtml(secondary)})</span>` : "";
    return `<li><span>${escapeHtml(primary)}</span>${otherName}</li>`;
  }).join("");

  return {
    count,
    description: `Tripiva travel journal: stories and photographs from ${count} ${count === 1 ? "country" : "countries"} — ${places.map((place) => place.nameEn || place.name).join(", ")}.`,
    html: `<details class="country-directory"><summary><span>${title}</span><strong>${escapeHtml(countLabel)}</strong></summary><p>${escapeHtml(intro)}</p><ul>${items}</ul><details class="story-directory"><summary>${language === "tr" ? "Gezi hikâyelerini aç" : "Browse travel stories"}</summary><ul>${entries.map((entry) => { const storyTitle = language === "en" ? (entry.titleEn || entry.title || entry.cityEn || entry.city) : (entry.title || entry.city); return `<li><a href="/journeys/${storySlug(entry)}">${escapeHtml(storyTitle)}</a></li>`; }).join("")}</ul></details></details>`,
  };
}

export default async (request, context) => {
  if (request.method !== "GET" && request.method !== "HEAD") return;

  const response = await context.next();
  if (response.status !== 200 || !response.headers.get("content-type")?.includes("text/html")) return response;

  try {
    const apiResponse = await fetch(new URL("/api/entries", request.url), { headers: { accept: "application/json" } });
    if (!apiResponse.ok) return response;
    const entries = await apiResponse.json();
    if (!Array.isArray(entries)) return response;

    const journalEntries = entries.filter((entry) => !entry.guide && !entry.hideFromPublic);
    const language = new URL(request.url).searchParams.get("lang") === "tr" ? "tr" : "en";
    const directory = countryMarkup(journalEntries, language);
    const featured = journalEntries[0];
    const featuredCity = language === "tr" ? (featured?.city || featured?.cityEn || "") : (featured?.cityEn || featured?.city || "");
    const featuredCountry = language === "tr" ? (featured?.country || featured?.countryEn || "") : (featured?.countryEn || featured?.country || "");
    const featuredTitle = language === "tr" ? (featured?.title || featuredCity) : (featured?.titleEn || featured?.title || featuredCity);
    let featuredImage = "";
    try {
      const imageUrl = new URL(featured?.image || "", request.url);
      if (imageUrl.protocol === "https:" || imageUrl.origin === new URL(request.url).origin) featuredImage = imageUrl.href;
    } catch {}
    const html = await response.text();
    const transformed = html
      .replace(/(<strong id="country-count">)[^<]*(<\/strong>)/, `$1${String(directory.count).padStart(2, "0")}$2`)
      .replace(/(<strong id="memory-count">)[^<]*(<\/strong>)/, `$1${String(journalEntries.length).padStart(2, "0")}$2`)
      .replace(/(<strong id="continent-count">)[^<]*(<\/strong>)/, `$1${String(uniqueValues(journalEntries.map((entry) => entry.continent))).padStart(2, "0")}$2`)
      .replace(/(<span id="hero-total">)[^<]*(<\/span>)/, `$1${String(journalEntries.length).padStart(2, "0")}$2`)
      .replace(/(<span id="hero-current">)[^<]*(<\/span>)/, `$1${featured ? "01" : "00"}$2`)
      .replace(/(<span id="hero-caption">)[^<]*(<\/span>)/, `$1${escapeHtml(featuredTitle || (language === "tr" ? "Yeni bir sayfa seni bekliyor" : "A new page awaits"))}$2`)
      .replace('<img id="hero-image" alt="" fetchpriority="high">', `<img id="hero-image" src="${escapeHtml(featuredImage)}" alt="${escapeHtml([featuredCity, featuredCountry].filter(Boolean).join(", "))}" fetchpriority="high">`)
      .replace(/(<button class="hero-photo" id="hero-photo" type="button" data-action="hero-open" aria-label=")[^"]*(")/, `$1${language === "tr" ? "Öne çıkan gezi hikâyesini aç" : "Open featured travel story"}$2`)
      .replace('<div id="country-directory"></div>', `<div id="country-directory">${directory.html}</div>`)
      .replace(/<meta name="description" content="[^"]*">/i, `<meta name="description" content="${escapeHtml(directory.description)}">`);

    const headers = new Headers(response.headers);
    headers.delete("content-length");
    headers.delete("content-encoding");
    headers.delete("etag");
    headers.set("cache-control", "no-store");
    return new Response(transformed, { status: response.status, statusText: response.statusText, headers });
  } catch {
    return response;
  }
};

export const config = { path: "/" };



