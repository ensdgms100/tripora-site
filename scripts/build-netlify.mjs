import { cp, mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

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

let optimizedImageCount = 0;
for (const item of await readdir(uploadSource, { withFileTypes: true }).catch((error) => {
  if (error.code === "ENOENT") return [];
  throw error;
})) {
  if (!item.isFile() || !/\.(?:jpe?g|png)$/i.test(item.name)) continue;
  const source = path.join(uploadSource, item.name);
  const stem = item.name.replace(/\.(?:jpe?g|png)$/i, "");
  for (const width of [640, 1280]) {
    await sharp(source).resize({ width, withoutEnlargement: true }).webp({ quality: 78, effort: 4 }).toFile(path.join(uploadTarget, `${stem}-${width}.webp`));
  }
  optimizedImageCount += 1;
}
console.log(`Generated responsive WebP variants for ${optimizedImageCount} uploaded photos.`);

const entries = JSON.parse(await readFile(path.join(root, "data", "entries.json"), "utf8"));
const seedModule = `export const SEED_ENTRIES = ${JSON.stringify(entries, null, 2)};\n`;
await writeFile(path.join(root, "netlify", "functions", "seed-data.mjs"), seedModule, "utf8");

