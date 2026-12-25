// Builds src/data/food-portions.json: household portions (1 medium, 1 cup, 1 piece…) with their
// gram weights for every food in the offline catalog, taken from USDA FoodData Central SR Legacy
// food_portion.csv. No weights are invented here: each one is a USDA measurement.
//
// Usage: node scripts/build-food-portions.mjs <extracted SR Legacy CSV directory>
// (the same FoodData_Central_sr_legacy_food_csv_2018-04 download the food catalog is built from).
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { csvRows } from "../../backend/src/csv.mjs";

const directory = process.argv[2];
if (!directory) throw new Error("Pass the extracted USDA SR Legacy CSV directory (with food_portion.csv).");
const catalog = JSON.parse(readFileSync(new URL("../src/data/food-catalog.json", import.meta.url), "utf8"));
const text = readFileSync(join(directory, "food_portion.csv"), "utf8");
const byFdc = new Map(catalog.foods.map(food => [String(food.source.fdcId), food]));
const rows = new Map();
let header = true;
for (const row of csvRows(text)) {
  if (header) { header = false; continue; }
  // id, fdc_id, seq_num, amount, measure_unit_id, portion_description, modifier, gram_weight, …
  const [, fdcId, seq, amount, , , modifier, grams] = row;
  if (!byFdc.has(fdcId)) continue;
  (rows.get(fdcId) ?? rows.set(fdcId, []).get(fdcId)).push({ seq: Number(seq), amount: Number(amount), modifier: modifier.trim(), grams: Number(grams) });
}

// Units people do not use day to day, or that describe packaging rather than a portion.
const skip = /nlea|yield|package|quart|pint|liter|crust not eaten|pureed|mashed|ground|crumbs|cubes|serving|unit \(/i;
const tidy = modifier => modifier.replace(/\s*\(.*?\)\s*/g, " ").replace(/\d+"\s*/g, "").replace(/\btablespoon\b/i, "tbsp").replace(/,.*$/, "")
  .replace(/\s+/g, " ").trim().replace(/\s+whole$/i, "").toLowerCase();
const fraction = amount => ({ 0.25: "\u00bc", 0.33: "\u2153", 0.5: "\u00bd", 0.75: "\u00be" })[amount] ?? String(amount);
// Measures scale linearly, so they are stored per one unit (½ cup 78 g becomes cup 156 g).
// Counted items keep USDA's amount (½ fillet, ¼ block, 10 grapes): their size is not a fixed unit.
const measure = label => /^(cup|tbsp|tsp|oz|fl oz)\b/.test(label);
const kind = label => /^cup\b/.test(label) ? "cup" : /^(tbsp|tsp)\b/.test(label) ? "spoon" : /^(oz|fl oz)$/.test(label) ? "ounce" : "item";

const portions = {};
for (const [fdcId, food] of byFdc) {
  const options = (rows.get(fdcId) ?? [])
    .filter(row => row.amount > 0 && row.grams > 0 && row.modifier && !skip.test(row.modifier))
    .map(row => {
      const unit = tidy(row.modifier), linear = measure(unit) || row.amount === 1;
      return { seq: row.seq, medium: /medium/i.test(row.modifier), label: linear ? unit : fraction(row.amount) + " " + unit, grams: Math.round((linear ? row.grams / row.amount : row.grams) * 10) / 10 };
    })
    .filter(row => row.label && row.label.length <= 16)
    // Among sizes of one item, medium first; otherwise USDA's order.
    .sort((a, b) => Number(b.medium) - Number(a.medium) || a.seq - b.seq);
  const first = type => options.find(row => kind(row.label) === type && !chosen.some(item => item.label === row.label));
  const chosen = [];
  // One whole item, one cup, one spoon; fill any gap with further items; ounces only when nothing else exists.
  for (const type of ["item", "cup", "spoon", "item", "item"]) { const row = first(type); if (row && chosen.length < 3) chosen.push(row); }
  if (!chosen.length) { const row = first("ounce"); if (row) chosen.push(row); }
  if (chosen.length) portions[food.id] = chosen.map(row => ({ label: row.label, grams: row.grams }));
}
const output = {
  attribution: "U.S. Department of Agriculture, Agricultural Research Service, FoodData Central. SR Legacy. Public domain.",
  source: "FoodData_Central_sr_legacy_food_csv_2018-04/food_portion.csv",
  foodPortionCsvSha256: createHash("sha256").update(text).digest("hex"),
  catalogVersion: catalog.version,
  // Grams for one of each unit, keyed by catalog food id.
  portions,
};
writeFileSync(new URL("../src/data/food-portions.json", import.meta.url), JSON.stringify(output, null, 2) + "\n");
console.log(`Portions for ${Object.keys(portions).length} of ${catalog.foods.length} foods.`);
for (const [id, list] of Object.entries(portions)) console.log(id.padEnd(26), list.map(item => `${item.label} ${item.grams} g`).join(" · "));
