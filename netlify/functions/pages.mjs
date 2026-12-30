// Sends every page complete, so that search engines and visitors without JavaScript can read it.
import "../../site/render.js";
import "../../site/pages.js";
import { SEED_PLACES, SHELL } from "../lib/generated.mjs";
import { store } from "../lib/store.mjs";
import { allPlaces, publicList } from "../lib/places.mjs";
import { cached } from "../lib/http.mjs";

const { TRIPIVA, PAGES } = globalThis, { guided, esc, href, url: placeUrl, view, localize } = TRIPIVA;
const TEXTS = ["about", "contact", "privacy", "terms", "editorial"];
const ADS = '<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-1589289252083977" crossorigin="anonymous"></script>';
// The one public address. The same files also answer on a netlify.app address, which must not look like a second site.
const HOME = "https://tripiva.online";
const ADS_ACCOUNT = '<meta name="google-adsense-account" content="ca-pub-1589289252083977">';
const json = (data) => `<script type="application/ld+json">${JSON.stringify(data).replace(/</g, "\\u003c")}</script>`;

function head({ title, text, origin, path, lang, image, robots, extra = "" }) {
  const link = (l) => esc(origin + href(path, l));
  return `<title>${esc(title)}</title>
<meta name="description" content="${esc(text)}">
${robots ? `<meta name="robots" content="${robots}">` : `<meta name="robots" content="index,follow,max-image-preview:large">
<link rel="canonical" href="${link(lang)}">
<link rel="alternate" hreflang="tr" href="${link("tr")}"><link rel="alternate" hreflang="en" href="${link("en")}"><link rel="alternate" hreflang="x-default" href="${link("en")}">
<meta property="og:type" content="${path.startsWith("/journeys/") ? "article" : "website"}"><meta property="og:site_name" content="Tripiva"><meta property="og:locale" content="${lang === "tr" ? "tr_TR" : "en_GB"}"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(text)}"><meta property="og:url" content="${link(lang)}">${image ? `<meta property="og:image" content="${esc(new URL(image, origin).href)}"><meta name="twitter:card" content="summary_large_image">` : ""}${ADS_ACCOUNT}`}
${extra}`;
}

// The home page opens with one complete plan, the same one the browser shows first.
function firstPlan(V, places, page) {
  const place = !page && (places.find((item) => item.slug === "rome" && guided(item)) || places.find(guided));
  return place ? { planlead: esc(V.loc(place).lead), plandays: V.days(place) } : {};
}

function render({ lang, page = "", places, color, admin, ...meta }) {
  const V = view(lang);
  const fill = {
    head: head({ lang, ...meta }) + (color ? `<style>:root{--place:${color}}</style>` : ""),
    page, intro: esc(V.intro(places)), grid: page ? "" : V.cards(places), ...firstPlan(V, places, page), admin: admin ? '<script src="/admin.js"></script>' : "",
  };
  let html = SHELL.replace(/<!--(head|page|intro|grid|admin|planlead|plandays)-->/g, (_, key) => fill[key] ?? "").replace('<html lang="tr">', `<html lang="${lang}">`);
  if (page) html = html.replace('<div id="home-view">', '<template id="home-template"><div id="home-view" hidden>').replace('<div id="page-view" hidden>', '</template><div id="page-view">');
  html = html.replace(/(<(\w+)[^>]*\sdata-t="(\w+)"[^>]*>)[^<]*(?=<\/\2>)/g, (all, tag, _, key) => (typeof V.t(key) === "string" ? tag + esc(V.t(key)) : all));
  return localize(html, lang);
}

const photo = (place) => place.img || `/uploads/${place.photo}.jpg`;

function sitemap(places, origin) {
  const item = (path, date) => {
    const links = ["tr", "en"].map((l) => `<xhtml:link rel="alternate" hreflang="${l}" href="${esc(origin + href(path, l))}"/>`).join("");
    return ["tr", "en"].map((l) => `<url><loc>${esc(origin + href(path, l))}</loc>${date ? `<lastmod>${date}</lastmod>` : ""}${links}</url>`).join("");
  };
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">${item("/")}${places.map((place) => item(`/journeys/${place.slug}`, place.updated)).join("")}${TEXTS.map((key) => item(`/${key}.html`)).join("")}</urlset>`;
}

export default async (request) => {
  const { pathname, searchParams } = new URL(request.url), origin = HOME;
  const asked = searchParams.get("lang"), journey = pathname.startsWith("/journeys/");
  const lang = asked === "tr" || pathname === "/admin" ? "tr" : "en";
  const V = view(lang);
  let all, headers = cached();
  try { all = await allPlaces(store()); } catch (error) {
    // Storage trouble should not take the site down: show the cities that came with this version.
    console.error(error); all = SEED_PLACES; headers = { "Cache-Control": "no-store" };
  }
  const places = publicList(all), base = { lang, places, origin };
  const send = (html, status = 200, extra = {}) => new Response(html, { status, headers: { "Content-Type": "text/html; charset=utf-8", "X-Content-Type-Options": "nosniff", "Referrer-Policy": "strict-origin-when-cross-origin", ...headers, ...extra } });

  if (pathname === "/sitemap.xml") return new Response(sitemap(places.filter(guided), origin), { headers: { "Content-Type": "application/xml; charset=utf-8", ...headers } });
  if (pathname === "/index.html") return new Response(null, { status: 301, headers: { Location: "/" } });
  if (pathname === "/admin") return send(render({ ...base, admin: true, page: '<div class="wrap legal"><h1>Yönetim</h1></div>', path: "/admin", title: "Yönetim | Tripiva", text: "", robots: "noindex,nofollow" }), 200, { "X-Frame-Options": "DENY" });

  const text = TEXTS.find((key) => pathname === `/${key}.html` || pathname === `/${key}`);
  if (text) {
    const [title, html] = PAGES[text][lang];
    return send(render({ ...base, page: V.pageOf(PAGES, text), path: `/${text}.html`, title: V.title("text", title), text: html.match(/<p class="lead">([^<]*)/)?.[1] || title }));
  }

  if (journey) {
    let slug = pathname.split("/")[2];
    try { slug = decodeURIComponent(slug); } catch {}
    const place = all.find((item) => item.slug === slug && !item.hidden);
    if (place) {
      const title = V.title("place", place), l = V.loc(place), path = `/journeys/${place.slug}`;
      const { old, ...shown } = place;
      return send(render({ ...base, page: V.placePage(shown, places, place.g), color: place.color, path, title, text: l.lead || l.line, image: photo(place), robots: guided(place) ? "" : "noindex,follow", extra: (guided(place) ? ADS : "") + json({
        "@context": "https://schema.org", "@type": "BlogPosting", headline: title.replace(" | Tripiva", ""), description: l.lead || l.line, image: [new URL(photo(place), origin).href], dateModified: place.updated, inLanguage: lang,
        mainEntityOfPage: origin + placeUrl(place, lang), author: { "@type": "Person", name: "Enes", url: `${origin}/about.html`, sameAs: ["https://www.instagram.com/ensdgms/"] }, isPartOf: { "@type": "WebSite", name: "Tripiva", url: origin },
      }) }));
    }
    // Addresses of the previous site keep working. The redirect is remembered only briefly, in case that site is put back.
    const moved = all.find((item) => !item.hidden && item.old?.includes(slug));
    if (moved) return new Response(null, { status: 301, headers: { Location: placeUrl(moved, lang), ...headers, "Cache-Control": "public, max-age=3600" } });
  }
  if (pathname === "/") {
    return send(render({ ...base, color: places[0]?.color, path: "/", title: V.title("home"), text: V.t("homeText"), image: places[0] && photo(places[0]), extra: ADS + json({ "@context": "https://schema.org", "@type": "WebSite", name: "Tripiva", url: `${origin}/`, inLanguage: ["tr", "en"] }) }));
  }
  return send(render({ ...base, page: V.missing(), path: pathname, title: V.title("text", V.t("missing")), text: "", robots: "noindex" }), 404);
};

export const config = { path: ["/", "/index.html", "/journeys/*", "/about.html", "/contact.html", "/privacy.html", "/terms.html", "/editorial.html", "/admin", "/sitemap.xml"] };
