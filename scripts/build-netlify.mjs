// Copies the site to public/ and turns the first content and the page shell into a module the functions can import.
import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (...file) => readFile(path.join(root, ...file), "utf8");
const publicDir = path.join(root, "public");

await rm(publicDir, { recursive: true, force: true });
await mkdir(publicDir, { recursive: true });
// index.html is a shell with gaps; pages.mjs fills it in
await cp(path.join(root, "site"), publicDir, { recursive: true, filter: (file) => path.basename(file) !== "index.html" });
await cp(path.join(root, "data", "uploads"), path.join(publicDir, "uploads"), { recursive: true });

const entries = JSON.parse(await read("data", "entries.json"));
const places = JSON.parse(await read("data", "places.json"));
for (const place of places) {
  const same = entries.filter((entry) => entry.image.includes(place.photo));
  place.noteId ||= same.find((entry) => !entry.guide)?.id;
  place.guideId = same.find((entry) => entry.guide)?.id;
  if (!place.noteId) throw new Error(`${place.slug}: the matching old note is missing.`);
  place.g = place.tr.days.length ? JSON.parse(await read("data", "guides", `${place.slug}.json`)) : { tr: {}, en: {} };
}
// only the fields needed to recognise later edits and old addresses
const old = entries.map(({ id, guide, date, country, city, title, excerpt, story, countryEn, cityEn, titleEn, excerptEn, storyEn }) => (guide ? { id, country, city, title, countryEn, cityEn, titleEn } : { id, date, country, city, title, excerpt, story, countryEn, cityEn, titleEn, excerptEn, storyEn }));
await writeFile(path.join(root, "netlify", "lib", "generated.mjs"), `// Written by scripts/build-netlify.mjs.\nexport const SHELL = ${JSON.stringify(await read("site", "index.html"))};\nexport const SEED_PLACES = ${JSON.stringify(places)};\nexport const OLD_ENTRIES = ${JSON.stringify(old)};\n`);
console.log(`Built ${places.length} cities.`);
