// A place is one city with its note, photos and guide, kept under places/<slug> in Netlify Blobs.
// The previous site kept notes and guides under entries/*. Those records are only read here,
// never changed, so the previous version of the site still works if it is ever put back.
import { SEED_PLACES, OLD_ENTRIES } from "./generated.mjs";

export function oldStorySlug(entry) {
  const source = [entry.cityEn || entry.city, entry.countryEn || entry.country, entry.titleEn || entry.title].filter(Boolean).join(" ") || entry.id;
  let hash = 2166136261;
  for (const char of String(entry.id || "")) { hash ^= char.charCodeAt(0); hash = Math.imul(hash, 16777619); }
  const suffix = (hash >>> 0).toString(36).padStart(7, "0").slice(-7);
  return `${String(source).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 96) || "travel-story"}-${suffix}`;
}

export const slugify = (text) => String(text).replace(/[ıİ]/g, "i").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);

const NOTE_FIELDS = [
  ["city", "tr", "city"], ["country", "tr", "country"], ["title", "tr", "title"], ["excerpt", "tr", "line"], ["story", "tr", "story"],
  ["cityEn", "en", "city"], ["countryEn", "en", "country"], ["titleEn", "en", "title"], ["excerptEn", "en", "line"], ["storyEn", "en", "story"],
];
const EXTRA_NOTES = [["fieldNotes", "Kendi gözlemim", "My own observation"], ["transportNotes", "Ulaşım notlarım", "Getting around"], ["foodNotes", "Yeme içme notlarım", "Food and drink"], ["practicalNotes", "Pratik notlar", "Practical notes"]];
const uploaded = (image) => /^\/api\/media\/trip-[a-f0-9]+\.(?:jpg|webp)$/.test(image || "");

// Carries over whatever was changed in the previous admin page since the entries were first written.
export function carryOver(seed, live, first) {
  const place = structuredClone(seed), { noteId, guideId } = seed;
  const note = live.get(noteId), guide = live.get(guideId), firstNote = first.get(noteId) || {};
  place.old = [...new Set([note, guide, first.get(noteId), first.get(guideId)].filter(Boolean).flatMap((entry) => [String(entry.id), oldStorySlug(entry)]))];
  delete place.noteId; delete place.guideId;
  if (!note) return place;
  for (const [from, language, to] of NOTE_FIELDS) if (note[from] && note[from] !== firstNote[from]) place[language][to] = note[from];
  if (note.date && note.date !== firstNote.date) place.date = note.date;
  if (note.instagramUrl) place.insta = note.instagramUrl.replace(/\?.*$/, "");
  if (note.hideFromPublic) place.hidden = true;
  if (uploaded(note.image) && !note.image.includes(seed.photo)) place.img = note.image;
  for (const [key, tr, en] of EXTRA_NOTES) {
    if (note[key]) place.tr.story += `\n${tr}: ${note[key]}`;
    if (note[`${key}En`]) place.en.story += `\n${en}: ${note[`${key}En`]}`;
  }
  return place;
}

async function readAll(db, keys) {
  return (await Promise.all(keys.map((key) => db.get(key, { type: "json" })))).filter(Boolean);
}

export async function placeSlugs(db) {
  const slugs = await db.get("places/index", { type: "json" });
  if (slugs) return slugs;
  const ids = (await db.get("entries/index", { type: "json" })) || [];
  const live = new Map((await readAll(db, ids.map((id) => `entries/${id}`))).map((entry) => [entry.id, entry]));
  const first = new Map(OLD_ENTRIES.map((entry) => [entry.id, entry]));
  const places = SEED_PLACES.map((seed) => carryOver(seed, live, first));
  // Cities added in the previous admin page have no structured guide yet. They wait as drafts.
  const known = new Set(SEED_PLACES.flatMap((seed) => [seed.noteId, seed.guideId]));
  for (const entry of live.values()) if (!known.has(entry.id) && !entry.guide) places.push(fromOldEntry(entry, places));
  await Promise.all(places.map((place) => db.setJSON(`places/${place.slug}`, place, { onlyIfNew: true })));
  await db.setJSON("places/index", places.map((place) => place.slug), { onlyIfNew: true });
  return db.get("places/index", { type: "json" });
}

export const emptyGuide = () => ({ lead: "", intro: ["", ""], facts: [], days: [0, 1, 2].map(() => ["", "", "", ""]), stops: [], eat: [], extra: ["", ""], know: [], half: "" });

function fromOldEntry(entry, places) {
  const side = (suffix) => ({ city: entry[`city${suffix}`] || entry.city, country: entry[`country${suffix}`] || entry.country, title: entry[`title${suffix}`] || entry.title, line: entry[`excerpt${suffix}`] || entry.excerpt || "", story: entry[`story${suffix}`] || entry.story || "", lead: "", days: [], stops: [] });
  return {
    slug: uniqueSlug(slugify(entry.cityEn || entry.city) || "city", places.map((place) => place.slug)),
    color: "#3b4852", date: entry.date || "2026-01", region: entry.continent, updated: new Date().toISOString().slice(0, 10), hidden: true,
    ...(uploaded(entry.image) ? { img: entry.image } : { isNew: true }), insta: entry.instagramUrl || "", tr: side(""), en: side("En"),
    g: { tr: emptyGuide(), en: emptyGuide() }, sources: [], old: [String(entry.id), oldStorySlug(entry)],
  };
}

export function uniqueSlug(base, taken) {
  let slug = base;
  for (let n = 2; taken.includes(slug) || slug === "index"; n += 1) slug = `${base}-${n}`;
  return slug;
}

// A city that was stored with a note alone gets its guide from the site's own files once one is written.
// Whatever the admin page has saved since then always wins.
export function withGuide(place) {
  const seed = place && !place.tr.days?.[0]?.[0] && SEED_PLACES.find((item) => item.slug === place.slug && item.tr.days.length);
  if (!seed) return place;
  const side = (language) => ({ ...place[language], lead: seed[language].lead, days: seed[language].days, stops: seed[language].stops });
  return { ...place, tr: side("tr"), en: side("en"), g: seed.g, sources: seed.sources, updated: seed.updated > place.updated ? seed.updated : place.updated };
}

export async function allPlaces(db) {
  const places = (await readAll(db, (await placeSlugs(db)).map((slug) => `places/${slug}`))).map(withGuide);
  return places.sort((a, b) => b.date.localeCompare(a.date));
}

// What visitors may see: no drafts, no internal fields, and guide texts only on request.
export const publicList = (places) => places.filter((place) => !place.hidden).map(({ g, old, ...place }) => place);
