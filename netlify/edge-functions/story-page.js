const escapeHtml = (value = "") => String(value).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const storySlug = (entry) => {
  const source = [entry.cityEn || entry.city, entry.countryEn || entry.country, entry.titleEn || entry.title].filter(Boolean).join(" ") || "travel story";
  let hash = 2166136261;
  for (const char of String(entry.id || "")) { hash ^= char.charCodeAt(0); hash = Math.imul(hash, 16777619); }
  const suffix = (hash >>> 0).toString(36).padStart(7, "0").slice(-7);
  return `${String(source).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 96) || "travel-story"}-${suffix}`;
};
const translated = (entry, key, language) => language === "en" && entry[`${key}En`] ? entry[`${key}En`] : (entry[key] || "");
const countryEnglish = { "Türkiye": "Turkey", "İtalya": "Italy", "Yunanistan": "Greece", "Endonezya": "Indonesia", "Japonya": "Japan", "Fas": "Morocco" };
const cityEnglish = { "Marakeş": "Marrakech", "Kapadokya": "Cappadocia" };
const paragraphMarkup = (text) => String(text || "").split(/\n+/).map((p) => p.trim()).filter(Boolean).map((p) => /^(?:\d{1,2}\.\s+|Day\s+[1-3](?:\s+[—-]|:)|[1-3]\.\s*Gün(?:\s+[—-]|:)|Before you go:|Yola çıkmadan önce:|How to spread these .* across three days\??|Bu 10 .{1,24} üç güne .*|A few planning notes|Küçük planlama notları)/i.test(p) ? `<h2>${escapeHtml(p)}</h2>` : `<p>${escapeHtml(p)}</p>`).join("");

export default async (request) => {
  if (request.method !== "GET" && request.method !== "HEAD") return new Response("Method not allowed", { status: 405 });
  const url = new URL(request.url);
  let requestedPath;
  try { requestedPath = url.pathname.split("/").filter(Boolean).slice(1).map(decodeURIComponent).join("/"); }
  catch { return new Response("Not found", { status: 404 }); }
  if (!requestedPath) return new Response("Not found", { status: 404 });

  try {
    const response = await fetch(new URL("/api/entries", url), { headers: { accept: "application/json" } });
    if (!response.ok) throw new Error("entries unavailable");
    const entries = await response.json();
    const entry = Array.isArray(entries) ? entries.find((item) => String(item.id) === requestedPath.split("/")[0] || storySlug(item) === requestedPath) : null;
    if (!entry || entry.hideFromPublic) return new Response("<!doctype html><html lang='en'><meta charset='utf-8'><title>Story not found · Tripiva</title><body><h1>Story not found</h1><a href='/'>Back to Tripiva</a></body></html>", { status: 404, headers: { "content-type": "text/html; charset=utf-8", "x-robots-tag": "noindex" } });

    const language = url.searchParams.get("lang") === "tr" ? "tr" : "en";
    const canonicalPath = `/journeys/${storySlug(entry)}`;
    if (requestedPath !== storySlug(entry)) {
      const destination = new URL(canonicalPath, url.origin);
      destination.search = url.search;
      return Response.redirect(destination.href, 301);
    }
    const city = translated(entry, "city", language) || (language === "en" ? cityEnglish[entry.city] : "") || entry.city || "";
    const country = translated(entry, "country", language) || (language === "en" ? countryEnglish[entry.country] : "") || entry.country || "";
    const title = translated(entry, "title", language) || city;
    const excerpt = translated(entry, "excerpt", language) || translated(entry, "story", language) || title;
    const story = translated(entry, "story", language) || translated(entry, "excerpt", language) || "";
    const noteLabels = language === "tr"
      ? { fieldNotes: "Kendi gözlemim", transportNotes: "Ulaşım notlarım", foodNotes: "Yeme içme notlarım", practicalNotes: "Pratik notlar" }
      : { fieldNotes: "My own observation", transportNotes: "Getting around", foodNotes: "Food and drink", practicalNotes: "Practical notes" };
    const personalNotes = Object.entries(noteLabels).map(([key, label]) => {
      const value = translated(entry, key, language);
      return value ? `<section class="story-note"><h3>${escapeHtml(label)}</h3>${paragraphMarkup(value)}</section>` : "";
    }).join("");
    const notesMarkup = personalNotes ? `<aside class="story-notes" aria-label="${language === "tr" ? "Ek gezi notları" : "Additional travel notes"}">${personalNotes}</aside>` : "";
    const guideSources = entry.guide && Array.isArray(entry.guideSources)
      ? entry.guideSources.slice(0, 8).map((source) => {
        let href = "";
        try { const parsed = new URL(source.url); if (parsed.protocol === "https:") href = parsed.href; } catch {}
        if (!href) return "";
        const label = language === "tr" ? (source.label || source.labelEn) : (source.labelEn || source.label);
        return `<li><a href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer">${escapeHtml(label || href)} ↗</a></li>`;
      }).filter(Boolean).join("")
      : "";
    const englishUrl = `${url.origin}${canonicalPath}`;
    const turkishUrl = `${englishUrl}?lang=tr`;
    const hasEnglishVersion = Boolean(entry.titleEn && entry.storyEn);
    const hasTurkishVersion = Boolean(entry.title && entry.story);
    const canonical = language === "tr" ? turkishUrl : englishUrl;
    const languageSwitch = hasEnglishVersion && hasTurkishVersion
      ? `<nav class="story-language" aria-label="${language === "tr" ? "Dil seçimi" : "Language"}">${language === "en" ? `<span aria-current="page">EN</span><a href="${escapeHtml(turkishUrl)}" lang="tr">TR</a>` : `<a href="${escapeHtml(englishUrl)}" lang="en">EN</a><span aria-current="page">TR</span>`}</nav>`
      : "";
    const image = String(entry.image || "");
    const imageBase = image.match(/^\/uploads\/.+\.(?:jpe?g|png)$/i) ? image.replace(/\.(?:jpe?g|png)$/i, "") : "";
    const responsiveImageSource = imageBase ? `<source type="image/webp" srcset="${escapeHtml(imageBase)}-640.webp 640w, ${escapeHtml(imageBase)}-1280.webp 1280w" sizes="(max-width: 860px) 100vw, 860px">` : "";
    const instagram = /^https:\/\/(www\.)?instagram\.com\/(p|reel|tv)\/[A-Za-z0-9_-]+\/?$/.test(entry.instagramUrl || "") ? entry.instagramUrl : "";
    const date = /^\d{4}-\d{2}$/.test(entry.date || "") ? entry.date : "";
    const updatedDate = entry.guide && /^\d{4}-\d{2}-\d{2}$/.test(entry.guideUpdatedAt || "")
      ? new Intl.DateTimeFormat(language === "tr" ? "tr-TR" : "en-GB", { dateStyle: "medium", timeZone: "UTC" }).format(new Date(`${entry.guideUpdatedAt}T00:00:00Z`))
      : "";
    const dateLabel = updatedDate
      ? `${language === "tr" ? "Son güncelleme" : "Last updated"}: ${updatedDate}`
      : (!entry.guide && date ? date : "");
    const backHref = entry.guide ? "/#guides" : "/#journeys";
    const html = `<!doctype html>
<html lang="${language}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)} — ${escapeHtml(city)}, ${escapeHtml(country)} | Tripiva</title>
${entry.guide ? `<meta name="description" content="${escapeHtml(excerpt)}"><meta name="robots" content="index,follow,max-image-preview:large">` : `<meta name="description" content="${escapeHtml(excerpt)}"><meta name="robots" content="noindex,follow">`}<link rel="canonical" href="${escapeHtml(canonical)}">
${hasEnglishVersion && hasTurkishVersion ? `<link rel="alternate" hreflang="en" href="${escapeHtml(englishUrl)}"><link rel="alternate" hreflang="tr" href="${escapeHtml(turkishUrl)}"><link rel="alternate" hreflang="x-default" href="${escapeHtml(englishUrl)}">` : ""}
<meta property="og:type" content="article"><meta property="og:site_name" content="Tripiva"><meta property="og:title" content="${escapeHtml(title)} — ${escapeHtml(city)}"><meta property="og:description" content="${escapeHtml(excerpt)}"><meta property="og:url" content="${escapeHtml(canonical)}"><meta property="og:image" content="${escapeHtml(image)}">
<meta name="twitter:card" content="summary_large_image"><link rel="icon" type="image/svg+xml" href="/favicon.svg"><link rel="stylesheet" href="/styles.css">
${entry.guide ? '<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-1589289252083977" crossorigin="anonymous"></script>' : ""}
<script type="application/ld+json">${JSON.stringify({ "@context":"https://schema.org", "@type":"BlogPosting", headline:title, description:excerpt, image:image ? [image] : [], inLanguage:language, mainEntityOfPage:canonical, isPartOf:{ "@type":"WebSite", name:"Tripiva", url:url.origin } }).replace(/</g,"\\u003c")}</script></head>
<body><div class="story-shell"><header class="site-header story-nav"><a class="brand" href="/"><span class="brand-type">tri<span>piva</span></span></a><div class="story-nav-actions"><a class="story-back" href="${backHref}">${entry.guide ? (language === "tr" ? "← Şehir rehberleri" : "← City guides") : (language === "tr" ? "← Tüm yolculuklar" : "← All journeys")}</a>${languageSwitch}</div></header>
<main class="story-page"><p class="eyebrow"><span class="eyebrow-dot"></span>${escapeHtml(country)}${dateLabel ? ` · ${escapeHtml(dateLabel)}` : ""}</p><h1>${escapeHtml(title)}</h1><p class="story-deck">${escapeHtml(excerpt)}</p>
${image ? `<figure class="story-hero"><picture>${responsiveImageSource}<img src="${escapeHtml(image)}" alt="${escapeHtml(city)}, ${escapeHtml(country)}" fetchpriority="high"></picture><figcaption>${escapeHtml(city)}, ${escapeHtml(country)}</figcaption></figure>` : ""}
<article class="story-content">${paragraphMarkup(story)}</article>${notesMarkup}${instagram ? `<p class="story-share-wrap"><a class="detail-instagram" href="${escapeHtml(instagram)}" target="_blank" rel="noopener noreferrer"><span aria-hidden="true">◎</span> ${language === "tr" ? "Instagram gönderisini aç" : "Open this Instagram post"} <span aria-hidden="true">↗</span></a></p>` : ""}
${guideSources ? `<aside class="story-sources"><h2>${language === "tr" ? "Resmî kaynaklar" : "Official sources"}</h2><p>${language === "tr" ? "Bu bağımsız rehber araştırmaya dayanır; kişisel ziyaret deneyimi iddiası taşımaz. Açılış, bilet ve ulaşım bilgilerini plan yaparken bu resmî kaynaklardan doğrula." : "This independent guide is based on research and does not claim first-hand experience. Confirm opening, ticket and transport details with these official sources while planning."}</p><ul>${guideSources}</ul></aside>` : ""}
<p class="story-location">${escapeHtml(city)} · ${escapeHtml(country)}</p><nav class="story-related" aria-label="${language === "tr" ? "Diğer yolculuklar" : "More journeys"}"><a href="${backHref}">${entry.guide ? (language === "tr" ? "← Şehir rehberlerine dön" : "← Back to city guides") : (language === "tr" ? "← Gezi günlüğüne dön" : "← Back to the travel journal")}</a></nav></main><footer class="site-footer story-footer"><span>Tripiva · ${language === "tr" ? "Her yolculuk bir hikâye" : "Every journey is a story"}</span><a href="/privacy.html">${language === "tr" ? "Gizlilik" : "Privacy"}</a><a href="https://www.instagram.com/ensdgms/" rel="noopener noreferrer">@ensdgms ↗</a></footer></div></div></body></html>`;
    return new Response(request.method === "HEAD" ? null : html, { status: 200, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff" } });
  } catch {
    return new Response("Tripiva story is temporarily unavailable.", { status: 503, headers: { "content-type": "text/plain; charset=utf-8", "retry-after": "60" } });
  }
};

export const config = { path: "/journeys/*" };






