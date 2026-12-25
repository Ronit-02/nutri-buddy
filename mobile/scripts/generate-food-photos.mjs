// Generates missing food photos in the house style with a Gemini image model (needs a billed key: the free tier has no image quota).
//   node scripts/generate-food-photos.mjs <outFolder> [key ...]     no keys = every key without a photo
// The key is read from GEMINI_API_KEY or ../backend/.env. Set GEMINI_IMAGE_MODEL to change the model.
// Three existing photos are sent as style references. Check the results, then run:
//   node scripts/import-food-photos.mjs <outFolder>
import { Buffer } from "node:buffer";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const photos = path.join(root, "assets/foods/photos");
const envFile = path.join(root, "../backend/.env");
const apiKey = process.env.GEMINI_API_KEY || (fs.existsSync(envFile) && fs.readFileSync(envFile, "utf8").match(/^GEMINI_API_KEY=(.*)$/m)?.[1].trim());
const model = process.env.GEMINI_IMAGE_MODEL || "gemini-3.1-flash-image";
const [outDir, ...wanted] = process.argv.slice(2);
if (!outDir) { console.error("Usage: node scripts/generate-food-photos.mjs <outFolder> [key ...]"); process.exit(1); }
if (!apiKey) { console.error("No GEMINI_API_KEY found."); process.exit(1); }
fs.mkdirSync(outDir, { recursive: true });

const readme = fs.readFileSync(path.join(photos, "README.md"), "utf8");
const rows = [...readme.matchAll(/^\| `([a-z0-9_]+)` \| (.+?) \| *(yes)? *\|$/gm)].map(m => ({ key: m[1], shows: m[2] }));
const done = key => fs.existsSync(path.join(photos, key + ".jpg")) || fs.readdirSync(outDir).some(f => path.parse(f).name === key);
const targets = wanted.length ? rows.filter(r => wanted.includes(r.key)) : rows.filter(r => !done(r.key));

const references = ["cooked_white_rice", "raw_banana", "dish_bowl"].map(key => ({ inlineData: { mimeType: "image/jpeg", data: fs.readFileSync(path.join(photos, key + ".jpg")).toString("base64") } }));

// Clearer subjects for foods whose library name doesn't describe a picture.
const subjects = {
  drinking_water: "a clear glass of plain drinking water",
  whole_milk: "a clear glass of whole milk",
  reduced_fat_milk: "a clear glass of milk",
  ghee_reference: "a small white ceramic bowl of golden ghee",
  canola_oil: "a small clear glass cruet of pale golden canola oil",
  unsalted_butter: "a block of butter on a small white plate",
  granulated_sugar: "a small white ceramic bowl of white granulated sugar",
  cumin_seed: "a small white ceramic bowl of whole cumin seeds",
  turmeric_powder: "a small white ceramic bowl of ground turmeric",
  whole_wheat_flour: "a small white ceramic bowl of whole-wheat flour",
  chickpea_flour: "a small white ceramic bowl of pale yellow chickpea flour",
  raw_oats: "a small white ceramic bowl of dry rolled oats",
  raw_egg: "two whole raw brown eggs in their shells",
};
const subject = r => subjects[r.key] || r.shows.replace(/,? commercial/, "").replace(/, (3\.25|2)% fat/, "");

let stopped = false;
for (const r of targets) {
  if (stopped) break;
  const prompt = `Create one square food photograph in exactly the same house style as the three reference photos: natural food photography, soft daylight, three-quarter overhead view, a very pale warm ivory seamless tabletop filling the whole background, the food in a plain white ceramic bowl or plate (or on its own for whole produce, or in a plain clear glass for drinks), centred with generous space around it. Simple and minimal, visible textures, no props except a few pieces of the ingredient itself, no text, no hands, no logos, no cutlery. Subject: ${subject(r)}. Appetising and instantly recognisable at thumbnail size.`;
  const body = { contents: [{ parts: [...references, { text: prompt }] }], generationConfig: { responseModalities: ["IMAGE"], imageConfig: { aspectRatio: "1:1" } } };
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, { method: "POST", headers: { "content-type": "application/json", "x-goog-api-key": apiKey }, body: JSON.stringify(body) });
      const json = await response.json();
      if (json.error) throw Object.assign(new Error(json.error.status + ": " + json.error.message), { status: json.error.status });
      const part = json.candidates?.[0]?.content?.parts?.find(p => p.inlineData);
      if (!part) throw new Error("No image returned (" + (json.candidates?.[0]?.finishReason || "unknown") + ")");
      const ext = part.inlineData.mimeType.includes("png") ? "png" : "jpg";
      fs.writeFileSync(path.join(outDir, `${r.key}.${ext}`), Buffer.from(part.inlineData.data, "base64"));
      console.log("Generated " + r.key);
      break;
    } catch (error) {
      console.warn(`Failed ${r.key} (try ${attempt}): ${error.message.slice(0, 160)}`);
      if (error.status === "RESOURCE_EXHAUSTED" && /quota|billing/i.test(error.message)) { console.error("The key has no image quota. Enable billing for it, then run again."); process.exitCode = 2; stopped = true; break; }
      if (attempt < 3) await new Promise(resolve => setTimeout(resolve, 4000 * attempt));
    }
  }
}
if (!stopped) console.log(`Done: ${targets.length} requested. Review the images, then run node scripts/import-food-photos.mjs ${outDir}`);
