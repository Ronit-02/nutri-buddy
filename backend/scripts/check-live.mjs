import { loadEnvFile } from "node:process";
import { readFileSync } from "node:fs";
import { createGeminiAnalyzer, validateImage } from "../src/analysis.mjs";

loadEnvFile(new URL("../.env", import.meta.url));
try {
  const started = Date.now();
  const analyze = createGeminiAnalyzer({ apiKey: process.env.GEMINI_API_KEY?.trim(), model: process.env.GEMINI_MODEL || "gemini-3.5-flash-lite" });
  // Only the bundled illustrative photo is used by this explicit live check.
  const image = validateImage({ mimeType: "image/jpeg", imageBase64: readFileSync(new URL("../../mobile/assets/meals/breakfast.jpg", import.meta.url)).toString("base64") });
  const result = await analyze(image);
  console.log(JSON.stringify({ success: true, model: result.model, schemaVersion: result.schemaVersion, promptVersion: result.promptVersion,
    elapsedMs: Date.now() - started, nutrients: result.nutrients,
    foods: result.items.map(({ name, grams, recipe }) => ({ name, grams, ingredientCount: recipe.ingredients.length })) }));
} catch (error) {
  console.error(JSON.stringify({ success: false, code: error.code || "CONNECTION_FAILED", message: error.code ? error.message : "Live analysis failed." }));
  process.exitCode = 1;
}
