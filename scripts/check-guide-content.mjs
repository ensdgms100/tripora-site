import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const entries = JSON.parse(await readFile(path.join(root, "data", "entries.json"), "utf8"));
const guides = entries.filter((entry) => entry.guide && !entry.hideFromPublic);
const failures = [];
const normalizedStories = new Map();
const isHeadingOrItem = (line) => /^(?:\d{1,2}\.\s+|Day\s+[1-3]\b|[1-3]\.\s*Gün\b|Before you go\b|Yola çıkmadan önce\b|How to spread\b|Bu 10\b|Planning notes\b|Planlama notları\b)/i.test(line);

if (!guides.length) failures.push("No public city guides were found.");
for (const guide of guides) {
  const label = guide.city || guide.id;
  for (const [field, language] of [["title", "TR"], ["excerpt", "TR"], ["story", "TR"], ["titleEn", "EN"], ["excerptEn", "EN"], ["storyEn", "EN"]]) {
    if (typeof guide[field] !== "string" || !guide[field].trim()) failures.push(`${label}: missing ${language} ${field}.`);
  }
  for (const [field, language] of [["story", "TR"], ["storyEn", "EN"]]) {
    const story = String(guide[field] || "").trim();
    if (story.length < 1000) failures.push(`${label}: ${language} story is shorter than 1,000 characters.`);
    const lines = story.split(/\n+/).map((line) => line.trim()).filter(Boolean);
    const recommendations = lines.filter((line) => /^\d{1,2}\.\s+/.test(line));
    const days = lines.filter((line) => (field === "story" ? /^[1-3]\.\s*Gün\b/i : /^Day\s+[1-3]\b/i).test(line));
    if (recommendations.length < 8) failures.push(`${label}: ${language} guide needs at least 8 numbered places or activities.`);
    if (days.length < 3) failures.push(`${label}: ${language} guide needs a 3-day itinerary.`);
    if (/\b(?:lorem ipsum|TODO|PLACEHOLDER|draft city guide|add 10 sights)\b/i.test(story)) failures.push(`${label}: ${language} story contains a placeholder.`);
    const body = lines.filter(isHeadingOrItem).join("\n").toLocaleLowerCase("en-US");
    if (body) {
      const previous = normalizedStories.get(body);
      if (previous && previous !== `${guide.id}:${language}`) failures.push(`${label}: ${language} story repeats ${previous}.`);
      normalizedStories.set(body, `${guide.id}:${language}`);
    }
  }
  const sourceCount = Array.isArray(guide.guideSources) ? guide.guideSources.filter((source) => {
    try { return new URL(source.url).protocol === "https:"; } catch { return false; }
  }).length : 0;
  if (sourceCount < 2) failures.push(`${label}: add at least two HTTPS sources.`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(guide.guideUpdatedAt || "") || Number.isNaN(Date.parse(`${guide.guideUpdatedAt}T00:00:00Z`))) failures.push(`${label}: add a valid last-updated date.`);
  if (!guide.guideEditorialVersion) failures.push(`${label}: add an editorial version.`);
}

if (failures.length) {
  console.error(`Guide content check failed (${failures.length} issue${failures.length === 1 ? "" : "s"}):\n- ${failures.join("\n- ")}`);
  process.exitCode = 1;
} else {
  console.log(`Guide structure check passed for ${guides.length} public city guides (bilingual copy, itinerary structure, citations and editorial dates).`);
}
