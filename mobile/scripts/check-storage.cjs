const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { DatabaseSync } = require("node:sqlite");
const { test } = require("node:test");
const ts = require("typescript");

require.extensions[".ts"] = (module, filename) => module._compile(ts.transpileModule(
  fs.readFileSync(filename, "utf8"),
  { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } },
).outputText, filename);
require.extensions[".jpg"] = (module, filename) => { module.exports = path.basename(filename); };
const { createSqliteStore } = require("../src/storage/sqlite-store.ts");
const { defaultOverview, restoreMeal, mealRecord } = require("../src/storage/model.ts");
const { initialMeals, totalNutrients } = require("../src/data.ts");
const { localDate, shiftDate, loggingStats, mealDateTime, savedMealTime } = require("../src/dates.ts");
const { emptyManualNutrition, reviewedNutrition, foodFromHistory, foodForEditing, foodPortionValues } = require("../src/nutrition.ts");
const { foods: foodCatalog } = require("../../backend/data/foods.json");
const { recipeNutrition, scaleRecipe } = require("../src/recipes.ts");
const { validAnalysisResponse } = require("../src/nutrition.ts");
const recipeFixture = require("../../backend/test/fixtures/ingredient-meal.json");

function fixture(t) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "nutribuddy-storage-"));
  const filename = path.join(directory, "nutribuddy.db");
  const photoDirectory = path.join(directory, "photos");
  fs.mkdirSync(photoDirectory);
  let connection;
  let photoSequence = 0;
  const connect = async () => {
    connection = new DatabaseSync(filename);
    const db = {
      execAsync: async (sql) => { connection.exec(sql); },
      runAsync: async (sql, ...params) => connection.prepare(sql).run(...params),
      getAllAsync: async (sql, ...params) => connection.prepare(sql).all(...params),
      getFirstAsync: async (sql, ...params) => connection.prepare(sql).get(...params) ?? null,
    };
    const photos = {
      async save(id, uri) {
        const key = `${id}-${++photoSequence}.jpg`;
        fs.copyFileSync(uri, path.join(photoDirectory, key));
        return key;
      },
      uri: (key) => path.join(photoDirectory, key),
      async remove(key) { fs.rmSync(path.join(photoDirectory, key), { force: true }); },
      async cleanup(used) {
        for (const key of fs.readdirSync(photoDirectory)) if (!used.has(key)) await photos.remove(key);
      },
    };
    return { store: await createSqliteStore(db, photos), db };
  };
  t.after(() => {
    if (connection?.isOpen) connection.close();
    assert.equal(path.dirname(path.resolve(directory)), path.resolve(os.tmpdir()));
    assert.ok(path.basename(directory).startsWith("nutribuddy-storage-"));
    fs.rmSync(directory, { recursive: true, force: true });
  });
  return { connect, close: () => connection.close(), photoDirectory };
}

function sample(id = "meal-test") {
  return { ...initialMeals[1], id, name: "O'Brien's lunch; DROP TABLE meals; --", nutritionStatus: "sample",
    loggedAt: "2026-12-17T06:30:00.000Z", localDate: "2026-12-17" };
}

test("SQLite restores meals, portions, settings, and dated water after closing the database", async (t) => {
  const f = fixture(t);
  let { store, db } = await f.connect();
  assert.equal((await store.load()).meals.length, 0);
  assert.equal((await db.getFirstAsync("PRAGMA user_version")).user_version, 2);
  const meal = { ...sample(), items: [{ name: "Roti", unit: "piece", quantity: 3, calories: 120, protein: 4, carbs: 23, fat: 2, fiber: 3 }] };
  await store.saveMeal(meal);
  await store.saveMeal(meal);
  await store.saveGoals({ calories: 2500, protein: 150, carbs: 300, fat: 75 });
  await store.savePreferences({ reminders: true });
  await store.saveWater("2026-12-17", 6);
  await store.saveWater("2026-12-18", 1);
  f.close();
  ({ store, db } = await f.connect());
  const restored = await store.load();
  assert.equal(restored.meals.length, 1);
  assert.equal(restored.meals[0].name, meal.name);
  assert.equal(restored.meals[0].image, initialMeals[1].image);
  assert.equal(restored.meals[0].items[0].quantity, 3);
  assert.equal(restored.meals[0].localDate, "2026-12-17");
  assert.equal(restored.goals.calories, 2500);
  assert.equal(restored.preferences.reminders, true);
  assert.deepEqual(restored.waterByDate, { "2026-12-17": 6, "2026-12-18": 1 });
  await store.deleteMeal(meal.id);
  f.close();
  ({ store } = await f.connect());
  assert.equal((await store.load()).meals.length, 0, "Deleted meals must not be seeded again");
});

test("overview preferences upgrade old settings, persist hidden sections and reject invalid writes", async (t) => {
  const f = fixture(t);
  let { store, db } = await f.connect();
  await db.runAsync("INSERT INTO settings(key, value) VALUES (?, ?)", "preferences", JSON.stringify({ reminders: true }));
  const legacy = await store.load();
  assert.equal(legacy.preferences.reminders, true);
  assert.deepEqual(legacy.preferences.overview, defaultOverview);
  const chosen = { ...legacy.preferences, overview: { ...defaultOverview, energy: false, hydration: false, latestMeal: true } };
  await store.savePreferences(chosen);
  await assert.rejects(store.savePreferences({ ...chosen, overview: { hydration: "false" } }), /overview preferences/);
  f.close();
  ({ store, db } = await f.connect());
  assert.deepEqual((await store.load()).preferences, chosen);
  await db.runAsync("UPDATE settings SET value = ? WHERE key = ?", JSON.stringify({ reminders: false, overview: { week: false } }), "preferences");
  assert.deepEqual((await store.load()).preferences.overview, { ...defaultOverview, week: false });
  await db.runAsync("UPDATE settings SET value = ? WHERE key = ?", JSON.stringify({ reminders: true, overview: { nutrients: null } }), "preferences");
  await assert.rejects(store.load(), /overview preferences/);
});

test("saved photo bytes survive reopening; failed writes and deletions clean up photo files", async (t) => {
  const f = fixture(t);
  let { store, db } = await f.connect();
  const source = path.resolve(__dirname, "../assets/meals/breakfast.jpg");
  const photo = { ...sample("meal-photo"), sampleImage: undefined, image: { uri: source }, nutritionStatus: "pending" };
  const saved = await store.saveMeal(photo);
  assert.notEqual(saved.image.uri, source);
  assert.deepEqual(fs.readFileSync(saved.image.uri), fs.readFileSync(source));
  await db.execAsync("CREATE TRIGGER reject_meal BEFORE INSERT ON meals BEGIN SELECT RAISE(ABORT, 'disk write failed'); END;");
  await assert.rejects(store.saveMeal(photo), /disk write failed/);
  assert.equal(fs.readdirSync(f.photoDirectory).length, 1);
  assert.ok(fs.existsSync(saved.image.uri), "A failed replacement must retain the original photo");
  await db.execAsync("DROP TRIGGER reject_meal;");
  f.close();
  ({ store } = await f.connect());
  const restored = (await store.load()).meals[0];
  assert.deepEqual(fs.readFileSync(restored.image.uri), fs.readFileSync(source));
  await store.deleteMeal(photo.id);
  assert.equal(fs.readdirSync(f.photoDirectory).length, 0);
});

test("newer schema and unreadable saved records are rejected without deleting data", async (t) => {
  const f = fixture(t);
  let { store, db } = await f.connect();
  await store.saveMeal(sample());
  await db.runAsync("UPDATE meals SET record = ?", "broken-json");
  await assert.rejects(store.load());
  assert.equal((await db.getFirstAsync("SELECT COUNT(*) AS count FROM meals")).count, 1);
  await db.execAsync("PRAGMA user_version = 3;");
  f.close();
  await assert.rejects(f.connect(), /newer version/);
});

test("calendar dates cross month/year boundaries and pending photos do not earn a streak", () => {
  assert.equal(shiftDate("2026-12-31", 1), "2027-01-01");
  assert.equal(shiftDate("2024-03-01", -1), "2024-02-29");
  assert.equal(localDate(new Date(2026, 11, 17, 0, 1)), "2026-12-17");
  const meals = [sample(), { ...sample("yesterday"), localDate: "2026-12-16" },
    { ...sample("photo"), localDate: "2026-12-18", nutritionStatus: "pending" }];
  const stats = loggingStats(meals, "2026-12-18");
  assert.equal(stats.current, 2);
  assert.equal(stats.longest, 2);
  assert.equal(stats.dates.has("2026-12-18"), false);
});

test("daily sums keep decimal nutrient values readable and exclude unresolved photos", () => {
  const meals = [
    { ...sample("first"), calories: 100, protein: 0.1, carbs: 0.2, fat: 0.3, fiber: 0.1 },
    { ...sample("second"), calories: 200, protein: 0.2, carbs: 0.3, fat: 0.6, fiber: 0.2 },
    { ...sample("unresolved"), nutritionStatus: "pending" },
  ];
  assert.deepEqual(totalNutrients(meals), { calories: 300, protein: 0.3, carbs: 0.5, fat: 0.9, fiber: 0.3 });
});

test("manual label values scale with portions, combine with source records and keep unknown fiber distinct", () => {
  const manual = { ...emptyManualNutrition("150"), calories: "240", protein: "12", carbs: "40", fat: "8", sourceNote: "Package label" };
  const rows = [
    { name: "Rice", grams: "150", foodId: "cooked_white_rice", notes: "", origin: "photo" },
    { name: "Sandwich", grams: "150", foodId: null, notes: "", origin: "manual", mode: "manual", manual },
  ];
  const result = reviewedNutrition(rows, foodCatalog);
  assert.equal(result.complete, true);
  assert.equal(result.readyCount, 2);
  assert.equal(result.manualCount, 1);
  assert.equal(result.totals.calories, 555);
  assert.equal(result.totals.protein, 22);
  assert.equal(result.fiberCoverage, "partial");
  assert.equal("fiber" in result.items[1], false, "Missing fiber must not become a known zero");
  assert.equal(result.items[1].manualNutrition.sourceNote, "Package label");
  const serving = { ...rows[1], grams: "75", manual: { ...manual, basis: "serving", servingGrams: "150", calories: "300", protein: "10", carbs: "40", fat: "8" } };
  assert.equal(reviewedNutrition([serving], []).totals.calories, 150);
  assert.equal(reviewedNutrition([{ ...serving, grams: "150" }], []).totals.calories, 300);
  assert.equal(reviewedNutrition([serving], []).fiberCoverage, "unavailable");
  assert.equal(reviewedNutrition([{ ...serving, manual: { ...serving.manual, protein: "" } }], []).complete, false);
  assert.equal(reviewedNutrition([{ ...serving, manual: { ...serving.manual, calories: "-1" } }], []).complete, false);
});

test("unfinished manual review and its provenance survive closing SQLite", async (t) => {
  const f = fixture(t);
  let { store } = await f.connect();
  const row = { name: "Peanut butter sandwich", grams: "150", foodId: null, notes: "", origin: "photo", mode: "manual", manual: { ...emptyManualNutrition("150"), calories: "250" } };
  const pending = { ...sample("draft"), nutritionStatus: "pending", reviewDraft: { rows: [row], catalog: foodCatalog } };
  await store.saveMeal(pending);
  f.close();
  ({ store } = await f.connect());
  const restored = (await store.load()).meals[0];
  assert.equal(restored.reviewDraft.rows[0].manual.calories, "250");
  assert.equal(restored.reviewDraft.rows[0].manual.protein, "");
  assert.equal(restored.reviewDraft.rows[0].origin, "photo");
  assert.equal(restored.nutritionStatus, "pending");
});

test("reused foods retain source snapshots offline and remain independent of the original meal", async (t) => {
  const f = fixture(t);
  let { store } = await f.connect();
  const originalRows = [{ name: "Rice", grams: "150", foodId: "cooked_white_rice", notes: "", origin: "photo" }];
  const nutrition = reviewedNutrition(originalRows, foodCatalog);
  const original = { ...sample("original"), nutritionStatus: "estimated", ...nutrition.totals, items: nutrition.items };
  await store.saveMeal(original);
  const reused = foodFromHistory(original, 0);
  assert.equal(reused.reusedFrom.mealId, original.id);
  const before = structuredClone(original);
  reused.grams = "75";
  assert.equal(reviewedNutrition([reused], []).totals.calories, 98, "Cached source values must work without a live catalogue");
  assert.deepEqual(original, before);
  await store.saveMeal({ ...sample("reused-draft"), nutritionStatus: "pending", reviewDraft: { rows: [reused], catalog: [] } });
  f.close();
  ({ store } = await f.connect());
  const restored = (await store.load()).meals.find(meal => meal.id === "reused-draft");
  assert.equal(restored.reviewDraft.rows[0].nutritionBasis.source.fdcId, 168878);
  assert.equal(reviewedNutrition(restored.reviewDraft.rows, []).totals.calories, 98);
  assert.equal(foodFromHistory({ ...original, nutritionStatus: "pending" }, 0), null);
  assert.equal(foodFromHistory({ ...original, nutritionStatus: "sample" }, 0), null);
});

test("partially entered nutrition exposes known fields without converting missing values to zero", () => {
  const row = { name: "Drink", grams: "200", foodId: null, notes: "", mode: "manual", manual: {
    ...emptyManualNutrition("200"), basis: "serving", calories: "100", protein: "0", carbs: "", fat: "0",
  } };
  assert.deepEqual(foodPortionValues(row, []), { calories: 100, protein: 0, fat: 0 });
  assert.equal(reviewedNutrition([row], []).complete, false);
  assert.equal(reviewedNutrition([row], []).totals.calories, 0);
});

test("ingredient arithmetic agrees with backend totals and preserves an explicit dish override", async () => {
  const { validateAnalysis } = await import("../../backend/src/analysis.mjs");
  const normalized = validateAnalysis(recipeFixture);
  const recipe = { ...normalized.items[0].recipe, model: "test-model", analyzedAt: "2026-12-17T10:00:00Z" };
  const row = { name: "Sandwich", grams: "180", foodId: null, notes: "", mode: "recipe", recipe };
  assert.deepEqual(recipeNutrition(recipe).totals, normalized.nutrients);
  assert.equal(reviewedNutrition([row], []).totals.calories, 722);
  assert.equal(reviewedNutrition([row], []).manualCount, 0);
  const changed = { ...recipe, edited: true, ingredients: recipe.ingredients.map((ingredient, i) => i === 1 ? { ...ingredient, grams: 40 } : ingredient) };
  assert.equal(recipeNutrition(changed).totals.calories, 486);
  assert.equal(recipeNutrition(changed).grams, 140);
  const override = { ...row, grams: "140", recipe: changed, mode: "manual", manual: { ...emptyManualNutrition("140"), basis: "serving", calories: "600", protein: "20", carbs: "53", fat: "24" } };
  assert.equal(reviewedNutrition([override], []).totals.calories, 600);
  assert.equal(reviewedNutrition([{ ...override, mode: "recipe" }], []).totals.calories, 486);
  assert.equal(recipeNutrition(scaleRecipe(changed, 70)).totals.calories, 243);
  const noFiber = { ...recipe, ingredients: recipe.ingredients.map(ingredient => ({ ...ingredient, perGram: { ...ingredient.perGram, fiber: undefined } })) };
  assert.equal("fiber" in recipeNutrition(noFiber).totals, false);
  const response = { analysis: { ...normalized, model: "test-model", provider: "gemini", analyzedAt: recipe.analyzedAt, catalogVersion: "test", items: [{ ...normalized.items[0], recipe }] }, catalog: [] };
  assert.equal(validAnalysisResponse(response), true);
  assert.equal(validAnalysisResponse({ ...response, analysis: { ...response.analysis, items: [{ ...response.analysis.items[0], recipe: undefined }] } }), false);
});

test("AI ingredient snapshots, drafts and reuse retain their origin across SQLite reopen", async (t) => {
  const f = fixture(t);
  let { store } = await f.connect();
  const recipe = { ingredients: recipeFixture.items[0].ingredients, model: "recipe-test", analyzedAt: "2026-12-17T10:00:00Z", promptVersion: "ingredient-per-gram-v1" };
  const row = { name: "Sandwich", grams: "180", foodId: null, notes: "", origin: "photo", mode: "recipe", recipe };
  const calculated = reviewedNutrition([row], []);
  const original = { ...sample("ai-recipe"), ...calculated.totals, nutritionStatus: "estimated", items: calculated.items };
  await store.saveMeal(original);
  const partial = { ...row, recipe: { ...recipe, ingredients: recipe.ingredients.map((ingredient, i) => i ? { ...ingredient, perGram: { ...ingredient.perGram, protein: undefined } } : ingredient) } };
  await store.saveMeal({ ...sample("ai-draft"), nutritionStatus: "pending", reviewDraft: { rows: [partial], catalog: [] } });
  f.close();
  ({ store } = await f.connect());
  const saved = await store.load();
  const restored = saved.meals.find(meal => meal.id === original.id);
  assert.equal(restored.items[0].recipe.model, "recipe-test");
  const copied = foodFromHistory(restored, 0);
  assert.equal(copied.mode, "recipe");
  assert.equal(copied.manual, undefined);
  assert.equal(copied.recipe.ingredients[1].inferred, true);
  copied.grams = "90";
  assert.equal(reviewedNutrition([copied], []).totals.calories, 361);
  assert.equal(restored.items[0].quantity, 180);
  const pending = saved.meals.find(meal => meal.id === "ai-draft");
  assert.equal(reviewedNutrition(pending.reviewDraft.rows, []).complete, false);
  assert.equal("protein" in pending.reviewDraft.rows[0].recipe.ingredients[1].perGram, false);
});


test("v1 hydration migrates without losing records and persists above-goal water", async (t) => {
  const f = fixture(t);
  let { store, db } = await f.connect();
  const meal = sample("migration-meal");
  await store.saveMeal(meal);
  await store.saveGoals({ calories: 2600, protein: 150, carbs: 320, fat: 80 });
  await store.savePreferences({ reminders: true });
  await store.saveWater("2026-12-17", 8);
  // Reproduce the previously shipped table and version inside this temporary database.
  await db.execAsync(`BEGIN;
    ALTER TABLE hydration RENAME TO hydration_current;
    CREATE TABLE hydration (local_date TEXT PRIMARY KEY NOT NULL, glasses INTEGER NOT NULL CHECK(glasses BETWEEN 0 AND 8));
    INSERT INTO hydration SELECT * FROM hydration_current;
    DROP TABLE hydration_current;
    PRAGMA user_version = 1;
    COMMIT;`);
  f.close();
  ({ store, db } = await f.connect());
  let restored = await store.load();
  assert.equal((await db.getFirstAsync("PRAGMA user_version")).user_version, 2);
  assert.equal(restored.waterByDate["2026-12-17"], 8);
  assert.equal(restored.meals[0].id, meal.id);
  assert.equal(restored.goals.calories, 2600);
  assert.equal(restored.preferences.reminders, true);
  await store.saveWater("2026-12-17", 11);
  await assert.rejects(store.saveWater("2026-12-17", -1), /whole number/);
  await assert.rejects(store.saveWater("2026-12-17", 1.5), /whole number/);
  await assert.rejects(store.saveWater("2026-12-17", Infinity), /whole number/);
  f.close();
  ({ store } = await f.connect());
  restored = await store.load();
  assert.equal(restored.waterByDate["2026-12-17"], 11);
  assert.equal(restored.meals[0].id, meal.id);
});

test("photo-free meals and unfinished reviews survive SQLite reopen and backdated updates", async (t) => {
  const f = fixture(t);
  let { store, db } = await f.connect();
  const row = { name: "Milk", grams: "200", foodId: null, notes: "", origin: "manual", mode: "manual", manual: {
    ...emptyManualNutrition("200"), basis: "serving", calories: "100", protein: "8", carbs: "12", fat: "3",
  } };
  const computed = reviewedNutrition([row], []);
  const meal = { ...sample("no-photo"), ...computed.totals, sampleImage: undefined, image: undefined, entryMethod: "manual", time24: "12:30", nutritionStatus: "manual", items: computed.items, fiberCoverage: computed.fiberCoverage };
  await store.saveMeal(meal);
  await store.saveMeal({ ...meal, id: "unfinished", nutritionStatus: "pending", reviewDraft: { rows: [{ ...row, manual: { ...row.manual, protein: "" } }], catalog: [] } });
  assert.equal(fs.readdirSync(f.photoDirectory).length, 0);
  f.close();
  ({ store, db } = await f.connect());
  let restored = await store.load();
  assert.equal(restored.meals.find(item => item.id === meal.id).image, undefined);
  assert.equal(restored.meals.find(item => item.id === "unfinished").reviewDraft.rows[0].manual.protein, "");
  await db.execAsync("CREATE TRIGGER reject_update BEFORE UPDATE ON meals BEGIN SELECT RAISE(ABORT, 'disk full'); END;");
  await assert.rejects(store.saveMeal({ ...meal, localDate: "2026-12-16" }), /disk full/);
  assert.equal((await store.load()).meals.find(item => item.id === meal.id).localDate, "2026-12-17");
  await db.execAsync("DROP TRIGGER reject_update;");
  await store.saveMeal({ ...meal, localDate: "2026-12-16", loggedAt: "2026-12-16T07:00:00Z" });
  f.close();
  ({ store } = await f.connect());
  restored = await store.load();
  assert.equal(restored.meals.length, 2);
  assert.equal(restored.meals.find(item => item.id === meal.id).localDate, "2026-12-16");
  assert.equal(totalNutrients(restored.meals.filter(item => item.localDate === "2026-12-17")).calories, 0);
  assert.equal(loggingStats(restored.meals, "2026-12-17").current, 1);
  assert.throws(() => restoreMeal({ ...mealRecord(meal), photoKey: "missing.jpg" }), /could not be read/);
  await assert.rejects(store.saveMeal({ ...meal, entryMethod: "photo" }), /could not be read/);
});

test("editing restores source snapshots and overrides without changing their origin or original ingredients", () => {
  const recipe = { ingredients: recipeFixture.items[0].ingredients, model: "original-model", analyzedAt: "2026-12-17T10:00:00Z", promptVersion: "original-prompt" };
  const rows = [
    { name: "Rice", grams: "175", foodId: foodCatalog[0].id, notes: "", origin: "photo", mode: "catalog", nutritionBasis: foodCatalog[0] },
    { name: "Sandwich", grams: "180", foodId: null, notes: "", origin: "photo", mode: "manual", recipe, manual: { ...emptyManualNutrition("180"), basis: "serving", calories: "500", protein: "20", carbs: "40", fat: "25", sourceNote: "My correction" } },
  ];
  const computed = reviewedNutrition(rows, []);
  const original = { ...sample(), ...computed.totals, nutritionStatus: "estimated", items: computed.items };
  const before = structuredClone(original);
  const restored = original.items.map((_, index) => foodForEditing(original, index));
  assert.deepEqual(reviewedNutrition(restored, []).totals, computed.totals);
  assert.equal(restored[0].origin, "photo");
  assert.equal(restored[0].reusedFrom, undefined);
  assert.equal(restored[1].manual.sourceNote, "My correction");
  assert.equal(restored[1].recipe.model, "original-model");
  restored[1].recipe.ingredients[0].grams = 1;
  restored[0].nutritionBasis.per100g.calories = 1;
  assert.deepEqual(original, before, "An abandoned editor must not mutate saved snapshots");
});

test("meal dates and 24-hour times reject impossible inputs and preserve legacy display times", () => {
  assert.equal(mealDateTime("2026-02-29", "12:00"), null);
  assert.equal(mealDateTime("2024-02-29", "24:00"), null);
  assert.equal(mealDateTime("2026-12-17", "9:00"), null);
  assert.equal(localDate(mealDateTime("2024-02-29", "23:59")), "2024-02-29");
  assert.equal(savedMealTime({ ...sample(), time: "12:01 AM" }), "00:01");
  assert.equal(savedMealTime({ ...sample(), time: "1:30 PM" }), "13:30");
  assert.equal(savedMealTime({ ...sample(), time24: "08:15", time: "irrelevant" }), "08:15");
});
