import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { resolve, join } from "node:path";
import { createHash } from "node:crypto";
import { csvRows } from "../src/csv.mjs";

const directory = process.argv[2];
if (!directory) throw new Error("Pass the extracted official USDA SR Legacy CSV directory.");
const selection = JSON.parse(readFileSync(new URL("../data/food-selection.json", import.meta.url), "utf8"));
const wanted = new Set(selection.map(([, id]) => String(id)));
const foods = new Map();
const foodText = readFileSync(join(directory, "food.csv"), "utf8");
for (const row of csvRows(foodText)) if (wanted.has(row[0])) foods.set(row[0], { description: row[2], publicationDate: row[4] });
const nutrientText = readFileSync(join(directory, "food_nutrient.csv"), "utf8");
const nutrientIds = { 1008: ["calories", "kcal"], 1003: ["protein", "g"], 1005: ["carbs", "g"], 1004: ["fat", "g"], 1079: ["fiber", "g"] };
const nutrientMetadata = new Map([...csvRows(readFileSync(join(directory, "nutrient.csv"), "utf8"))].slice(1).map(row => [row[0], { name: row[1], unit: row[2] }]));
const values = new Map();
for (const row of csvRows(nutrientText)) if (wanted.has(row[1]) && nutrientIds[row[2]]) {
  const [key, unit] = nutrientIds[row[2]];
  if (nutrientMetadata.get(row[2])?.unit.toLowerCase() !== unit.toLowerCase()) throw new Error(`Unexpected nutrient unit for ${row[2]}`);
  const amount = row[3].trim() === "" ? NaN : Number(row[3]);
  if (!Number.isFinite(amount) || amount < 0) throw new Error(`Missing nutrient ${row[2]} for ${row[1]}`);
  const record = values.get(row[1]) ?? {};
  record[key] = amount; values.set(row[1], record);
}
const hash = text => createHash("sha256").update(text).digest("hex");
const catalog = {
  version: "usda-sr-legacy-expanded-v1-2026-12-17", retrievedAt: new Date().toISOString(),
  attribution: "U.S. Department of Agriculture, Agricultural Research Service, FoodData Central. SR Legacy. Public domain.",
  provenance: { downloadUrl: "https://fdc.nal.usda.gov/fdc-datasets/FoodData_Central_sr_legacy_food_csv_2018-04.zip", foodCsvSha256: hash(foodText), nutrientCsvSha256: hash(nutrientText), nutrientIds, nutrientBasisGrams: 100 },
  foods: selection.map(([id, fdcId, name, notes, aliases]) => {
    const food = foods.get(String(fdcId)), per100g = values.get(String(fdcId));
    if (!food || !per100g || Object.keys(per100g).length !== 5) throw new Error(`Incomplete USDA record ${fdcId}`);
    return { id, name, notes, aliases, per100g, source: { name: "USDA FoodData Central", fdcId, description: food.description, dataType: "SR Legacy", url: `https://fdc.nal.usda.gov/food-details/${fdcId}/nutrients`, publicationDate: food.publicationDate } };
  }),
};
if (new Set(catalog.foods.map(food => food.id)).size !== catalog.foods.length) throw new Error("Duplicate catalogue IDs.");
const serialized = JSON.stringify(catalog, null, 2) + "\n";
writeFileSync(new URL("../data/foods.json", import.meta.url), serialized);
const mobileDirectory = new URL("../../mobile/src/data/", import.meta.url);
mkdirSync(mobileDirectory, { recursive: true });
writeFileSync(new URL("food-catalog.json", mobileDirectory), serialized);
console.log(`Built ${catalog.foods.length} sourced foods from ${resolve(directory)}; backend and offline app snapshots match.`);
