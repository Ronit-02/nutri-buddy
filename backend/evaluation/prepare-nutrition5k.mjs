import { mkdirSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import { csvRows } from "../src/csv.mjs";

const root = new URL("./nutrition5k/", import.meta.url);
mkdirSync(new URL("images/", root), { recursive: true });
const base = "https://storage.googleapis.com/nutrition5k_dataset/nutrition5k_dataset/";
const hash = value => createHash("sha256").update(value).digest("hex");
async function download(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(30000) });
  if (!response.ok) throw new Error(`Dataset download failed with HTTP ${response.status}`);
  return Buffer.from(await response.arrayBuffer());
}
const [cafe1, cafe2, testIds] = await Promise.all(["metadata/dish_metadata_cafe1.csv", "metadata/dish_metadata_cafe2.csv", "dish_ids/splits/rgb_test_ids.txt"].map(path => download(base + path)));
const tests = new Set(testIds.toString().trim().split(/\s+/));
const available = new Set(); let token;
do {
  const url = new URL("https://storage.googleapis.com/storage/v1/b/nutrition5k_dataset/o");
  url.search = new URLSearchParams({ prefix: "nutrition5k_dataset/imagery/realsense_overhead/", delimiter: "/", maxResults: "1000", fields: "prefixes,nextPageToken", ...(token ? { pageToken: token } : {}) }).toString();
  const data = JSON.parse((await download(url)).toString());
  for (const prefix of data.prefixes ?? []) available.add(prefix.split("/").at(-2));
  token = data.nextPageToken;
} while (token);
const candidates = [...csvRows(cafe1.toString()), ...csvRows(cafe2.toString())].flatMap(row => {
  if (!tests.has(row[0]) || !available.has(row[0])) return [];
  const [id, calories, grams, fat, carbs, protein] = row;
  const start = row[6]?.startsWith("ingr_") ? 6 : 7;
  if ((row.length - start) % 7 !== 0) throw new Error(`Unexpected Nutrition5k columns for ${id}`);
  const ingredients = [];
  for (let index = start; index < row.length; index += 7) ingredients.push({ id: row[index], name: row[index + 1], grams: Number(row[index + 2]) });
  const reference = { calories: Number(calories), grams: Number(grams), fat: Number(fat), carbs: Number(carbs), protein: Number(protein) };
  if (!Object.values(reference).every(value => Number.isFinite(value) && value >= 0) || !reference.grams || !reference.calories) return [];
  return [{ id, reference, ingredients, rank: hash(`nutribuddy-pilot-v1:${id}`) }];
}).sort((a, b) => a.rank.localeCompare(b.rank));
const selected = [];
for (const [minimum, maximum, count] of [[1, 3, 3], [4, 7, 3], [8, Infinity, 2]]) {
  const matching = candidates.filter(item => item.ingredients.length >= minimum && item.ingredients.length <= maximum);
  let taken = 0;
  for (const item of matching) {
    if (selected.some(other => Math.abs(Number(other.id.slice(5)) - Number(item.id.slice(5))) < 600)) continue;
    selected.push(item); if (++taken === count) break;
  }
  if (taken !== count) throw new Error("Not enough independent test images for this pilot.");
}
console.log(`Selected ${selected.length} held-out dishes before making predictions.`);
const { chromium } = createRequire(new URL("../../mobile/package.json", import.meta.url))("@playwright/test");
const browser = await chromium.launch({ channel: "chrome", headless: true });
const samples = [];
try {
  const page = await browser.newPage();
  for (const item of selected) {
    const imageUrl = `${base}imagery/realsense_overhead/${item.id}/rgb.png`;
    const png = await download(imageUrl);
    const jpeg = await page.evaluate(async base64 => {
      const image = new Image(); image.src = `data:image/png;base64,${base64}`; await image.decode();
      const factor = Math.min(1, 1280 / image.width, 1280 / image.height);
      const canvas = document.createElement("canvas"); canvas.width = Math.round(image.width * factor); canvas.height = Math.round(image.height * factor);
      canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
      return canvas.toDataURL("image/jpeg", 0.75).split(",")[1];
    }, png.toString("base64"));
    const bytes = Buffer.from(jpeg, "base64"), image = `images/${item.id}.jpg`;
    writeFileSync(new URL(image, root), bytes);
    samples.push({ id: item.id, image, imageSourceUrl: imageUrl, originalPngSha256: hash(png), jpegSha256: hash(bytes), reference: item.reference, ingredients: item.ingredients });
    console.log(`Prepared ${item.id}: ${item.ingredients.length} reference ingredients.`);
  }
} finally { await browser.close(); }
const manifest = {
  schemaVersion: 1, dataset: "Nutrition5k", source: "https://github.com/google-research-datasets/Nutrition5k", license: "CC BY 4.0", attribution: "Thames et al., Nutrition5k, CVPR 2021. Images converted from PNG to JPEG at quality 0.75; no labels or reference values sent to the model.",
  selection: "Pilot v1: official RGB test split with overhead RGB; SHA-256 ranking using seed nutribuddy-pilot-v1; 3 dishes with 1–3 ingredients, 3 with 4–7, 2 with 8+; timestamps at least 600 seconds apart. Selection fixed before predictions. Not representative of Indian home cooking.",
  metadataSha256: { cafe1: hash(cafe1), cafe2: hash(cafe2), rgbTestIds: hash(testIds) }, preparedAt: new Date().toISOString(), samples,
};
writeFileSync(new URL("manifest.json", root), JSON.stringify(manifest, null, 2) + "\n");
console.log("Saved Nutrition5k pilot manifest with source attribution and image hashes.");
