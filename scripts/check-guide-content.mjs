// Every published city must come with a complete bilingual guide, sources and dates.
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const data = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "data");
const places = JSON.parse(await readFile(path.join(data, "places.json"), "utf8"));
let guides = 0;
const failures = [], seen = new Map();
const strings = (value) => (typeof value === "string" ? [value] : Array.isArray(value) ? value.flatMap(strings) : Object.values(value).flatMap(strings));

for (const place of places) {
  const bad = (text) => failures.push(`${place.slug}: ${text}`);
  if (!place.tr.days.length) { // published with a photo and a note only
    for (const language of ["tr", "en"]) for (const field of ["city", "country", "title", "line", "story"]) if (!place[language][field]?.trim()) bad(`${language} ${field} is missing.`);
    continue;
  }
  guides += 1;
  const guide = JSON.parse(await readFile(path.join(data, "guides", `${place.slug}.json`), "utf8"));
  for (const language of ["tr", "en"]) {
    const g = guide[language], note = place[language];
    for (const field of ["city", "country", "title", "line", "story", "lead"]) if (!note[field]?.trim()) bad(`${language} ${field} is missing.`);
    const all = strings(g);
    const short = guide.tr.days.filter((day) => day[0]).length === 1, least = short ? 1200 : 2500, days = short ? g.days.slice(0, 1) : g.days; // small places have a one-day guide
    if (all.join("").length < least) bad(`${language} guide is shorter than ${least} characters.`);
    if (g.days.length !== 3 || days.some((day) => !day[0] || !day[1])) bad(`${language} guide needs complete days.`);
    if (g.stops.filter((stop) => stop[0] && stop[1]).length < (short ? 4 : 8)) bad(`${language} guide needs more places.`);
    if (all.some((text) => /lorem ipsum|\bTODO\b|placeholder/i.test(text))) bad(`${language} guide contains a placeholder.`);
    for (const text of all.filter((item) => item.length > 80)) {
      if (seen.has(text) && seen.get(text) !== place.slug) bad(`repeats a paragraph from ${seen.get(text)}.`);
      seen.set(text, place.slug);
    }
  }
  if (place.sources.filter((source) => /^https:\/\/\S+$/.test(source[2])).length < 2) bad("needs at least two HTTPS sources.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(place.updated)) bad("needs a last-updated date.");
}
if (failures.length) {
  console.error(`Guide check failed:\n- ${failures.join("\n- ")}`);
  process.exitCode = 1;
} else console.log(`Guide check passed for ${guides} guides, ${places.length} cities.`);
