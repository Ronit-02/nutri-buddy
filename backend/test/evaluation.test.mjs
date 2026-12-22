import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { csvRows } from "../src/csv.mjs";
import { summarizeEvaluation } from "../src/evaluation.mjs";

test("nutrition evaluation discloses failure coverage and handles zero references without infinity", () => {
  const report = summarizeEvaluation([
    { success: true, reference: { calories: 100, protein: 0, carbs: 10, fat: 2, grams: 50 }, prediction: { calories: 150, protein: 3, carbs: 15, fat: 3, grams: 75 } },
    { success: true, reference: { calories: 300, protein: 20, carbs: 20, fat: 10, grams: 100 }, prediction: { calories: 250, protein: 10, carbs: 10, fat: 5, grams: 100 } },
    { success: false, code: "PROVIDER_BUSY" },
  ]);
  assert.equal(report.attempted, 3); assert.equal(report.completed, 2); assert.equal(report.failed, 1);
  assert.equal(report.metrics.calories.meanAbsoluteError, 50);
  assert.equal(report.metrics.calories.weightedAbsolutePercentageError, 25);
  assert.equal(report.metrics.calories.meanSignedError, 0);
  assert.equal(report.metrics.protein.percentageSamples, 1);
  assert.equal(report.metrics.protein.meanAbsolutePercentageError, 50);
  assert.equal(summarizeEvaluation([]).completionPercent, null);
  assert.equal(summarizeEvaluation([{ success: false }]).metrics.calories.meanAbsoluteError, null);
});
test("official CSV parsing preserves quoted commas, quotes, empty values and multiline fields", () => {
  assert.deepEqual([...csvRows('a,"b,c","d""e"\r\n1,"two\nlines",\n')], [['a', 'b,c', 'd"e'], ['1', 'two\nlines', '']]);
  assert.throws(() => [...csvRows('a,"unfinished')], /Unclosed/);
});
test("expanded catalogue has matching offline snapshots and traced preparation-specific USDA records", () => {
  const text = readFileSync(new URL("../data/foods.json", import.meta.url), "utf8");
  const catalog = JSON.parse(text);
  assert.equal(text, readFileSync(new URL("../../mobile/src/data/food-catalog.json", import.meta.url), "utf8"));
  assert.equal(catalog.foods.length, 56); assert.equal(new Set(catalog.foods.map(food => food.id)).size, 56);
  assert.equal(catalog.provenance.nutrientBasisGrams, 100);
  for (const food of catalog.foods) {
    assert.equal(food.source.name, "USDA FoodData Central"); assert.ok(food.source.description);
    assert.ok(food.source.url.endsWith(`/${food.source.fdcId}/nutrients`));
    assert.ok(["calories", "protein", "carbs", "fat", "fiber"].every(key => Number.isFinite(food.per100g[key]) && food.per100g[key] >= 0));
  }
  const byId = Object.fromEntries(catalog.foods.map(food => [food.id, food]));
  assert.equal(byId.cooked_white_rice.per100g.calories, 130);
  assert.equal(byId.raw_oats.source.fdcId, 173904); assert.equal(byId.raw_oats.per100g.calories, 379);
  assert.equal(byId.cooked_oats.source.fdcId, 173905); assert.equal(byId.cooked_oats.per100g.calories, 71);
  assert.ok(byId.boiled_kidney_beans.aliases.includes("rajma plain"));
  assert.match(byId.plain_chapati.notes, /commercial/i);
});
