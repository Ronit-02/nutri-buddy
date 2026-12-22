import { existsSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { createHash } from "node:crypto";
import { loadEnvFile } from "node:process";
import { fileURLToPath } from "node:url";
import { AnalysisError, createGeminiAnalyzer, promptVersion, validateImage } from "../src/analysis.mjs";
import { summarizeEvaluation, evaluationKeys } from "../src/evaluation.mjs";

const args = process.argv.slice(2);
const option = (name, fallback) => args.includes(name) ? args[args.indexOf(name) + 1] : fallback;
if (!args.includes("--live")) throw new Error("Use --live for an explicit, bounded provider evaluation. Automated tests never make real calls.");
const manifestPath = resolve(option("--manifest", fileURLToPath(new URL("../evaluation/nutrition5k/manifest.json", import.meta.url))));
const limit = Number(option("--limit", "8"));
if (!Number.isSafeInteger(limit) || limit < 1 || limit > 16) throw new Error("Set --limit between 1 and 16; each sample makes one request with no retries.");
const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
if (manifest.schemaVersion !== 1 || !Array.isArray(manifest.samples)) throw new Error("Unsupported evaluation manifest.");
const samples = manifest.samples.slice(0, limit);
// Validate every reference and photo before consuming any provider quota.
const prepared = samples.map(sample => {
  if (!sample.id || !sample.image || !sample.reference || !evaluationKeys.every(key => Number.isFinite(sample.reference[key]) && sample.reference[key] >= 0) || sample.reference.grams <= 0) throw new Error("Invalid evaluation reference.");
  const bytes = readFileSync(resolve(dirname(manifestPath), sample.image));
  if (sample.jpegSha256 && createHash("sha256").update(bytes).digest("hex") !== sample.jpegSha256) throw new Error("Evaluation image hash mismatch.");
  return { sample, image: validateImage({ mimeType: "image/jpeg", imageBase64: bytes.toString("base64") }) };
});
loadEnvFile(new URL("../.env", import.meta.url));
const model = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
const analyze = createGeminiAnalyzer({ apiKey: process.env.GEMINI_API_KEY?.trim(), model });
const outputPath = resolve(option("--out", fileURLToPath(new URL(`../evaluation/results/run-${new Date().toISOString().replace(/[:.]/g, "-")}.json`, import.meta.url))));
if (existsSync(outputPath)) throw new Error("This output file already exists. Choose a new --out path to preserve the earlier evaluation.");
mkdirSync(dirname(outputPath), { recursive: true });
const startedAt = new Date().toISOString(), results = [];
for (const { sample, image } of prepared) {
  const started = Date.now();
  try {
    // Only the image enters the photo-analysis pipeline. Ground truth stays in this evaluation process.
    const prediction = await analyze(image);
    results.push({ id: sample.id, success: true, elapsedMs: Date.now() - started, reference: sample.reference,
      prediction: { ...prediction.nutrients, grams: prediction.items.reduce((sum, item) => sum + item.grams, 0) },
      foods: prediction.items.map(item => ({ name: item.name, grams: item.grams, ingredients: item.recipe.ingredients })), usage: prediction.usage });
  } catch (error) {
    results.push({ id: sample.id, success: false, elapsedMs: Date.now() - started, reference: sample.reference, code: error instanceof AnalysisError ? error.code : "EVALUATION_FAILED" });
  }
  const report = { schemaVersion: 1, dataset: manifest.dataset, source: manifest.source, attribution: manifest.attribution, selection: manifest.selection, manifest,
    manifestSha256: createHash("sha256").update(readFileSync(manifestPath)).digest("hex"), model, promptVersion, startedAt, updatedAt: new Date().toISOString(),
    limits: "Small single-run diagnostic pilot, not a release accuracy claim. No Indian home-cooking ground truth is included. Failures count against completion; percentage metrics exclude zero reference values and disclose sample counts. No automatic retries or model changes.",
    results, summary: summarizeEvaluation(results) };
  writeFileSync(outputPath, JSON.stringify(report, null, 2) + "\n");
  console.log(`${results.length}/${prepared.length}: ${sample.id} ${results.at(-1).success ? "completed" : results.at(-1).code}`);
}
console.log(JSON.stringify(summarizeEvaluation(results), null, 2));
