import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const publicDir = path.join(root, "public");
const files = ["index.html", "app.js", "styles.css", "favicon.svg", "ads.txt", "privacy.html", "robots.txt"];

await rm(publicDir, { recursive: true, force: true });
await mkdir(publicDir, { recursive: true });
for (const file of files) {
  await cp(path.join(root, file), path.join(publicDir, file));
}

const uploadSource = path.join(root, "data", "uploads");
const uploadTarget = path.join(publicDir, "uploads");
await mkdir(uploadTarget, { recursive: true });
try {
  await cp(uploadSource, uploadTarget, { recursive: true });
} catch (error) {
  if (error.code !== "ENOENT") throw error;
}

const entries = JSON.parse(await readFile(path.join(root, "data", "entries.json"), "utf8"));
const seedModule = `export const SEED_ENTRIES = ${JSON.stringify(entries, null, 2)};\n`;
await writeFile(path.join(root, "netlify", "functions", "seed-data.mjs"), seedModule, "utf8");

