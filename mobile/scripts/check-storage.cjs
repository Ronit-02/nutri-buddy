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
const { defaultOverview, restoreMeal, mealRecord, normalizePreferences } = require("../src/storage/model.ts");
const { latestWeight, weeklyWeightChange, trackerValue, validTrackerValue } = require("../src/trackers.ts");
const { initialMeals, initialGoals, totalNutrients } = require("../src/data.ts");
const { defaultGoalSettings, normalizeGoalSettings, dayGoalAchieved, targetMet } = require("../src/goals.ts");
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

test('configuration commits goals and display choices together and rolls both back on failure', async t => {
  const f = fixture(t); let {store, db} = await f.connect();
  const before = await store.load();
  const goals = {...before.goals, protein: 123};
  const preferences = {...before.preferences, welcomeDismissed: true, waterFirst: false, nutrientModes: {...before.preferences.nutrientModes, fiber: 'track'}};
  await db.execAsync("CREATE TRIGGER reject_preferences BEFORE INSERT ON settings WHEN NEW.key = 'preferences' BEGIN SELECT RAISE(ABORT, 'injected settings failure'); END;");
  await assert.rejects(store.saveConfiguration(goals, preferences), /injected/);
  assert.deepEqual(await store.load(), before);
  await db.execAsync('DROP TRIGGER reject_preferences;');
  await store.saveConfiguration(goals, preferences); f.close(); ({store} = await f.connect());
  const after = await store.load();
  assert.equal(after.goals.protein, 123); assert.equal(after.preferences.nutrientModes.fiber, 'track');
  assert.equal(after.preferences.welcomeDismissed, true); assert.equal(after.preferences.waterFirst, false);
  await assert.rejects(store.saveConfiguration({...goals, protein: -1}, preferences));
  assert.deepEqual(await store.load(), after);
});

test('Progress averages use recorded days, distinguish explicit zero from gaps, and exclude drafts and samples', () => {
  const {progressData} = require('../src/progress.ts');
  const logged = (id, date, protein, extra = {}) => ({...sample(id), sampleImage: undefined, image: undefined, nutritionStatus: 'manual', localDate: date, protein, fiber: 0, fiberCoverage: 'unavailable', ...extra});
  const meals = [logged('one', '2027-01-02', 19), logged('zero', '2027-01-01', 0, {fiberCoverage:'complete'}), logged('pending', '2027-01-02', 999, {nutritionStatus:'pending'}), logged('sample','2027-01-02',999,{nutritionStatus:'sample'})];
  // Calendar week Mon 28 Dec – Sun 3 Jan; on Saturday 2 Jan six days have passed.
  const data = progressData(meals, '2027-01-02', 'week');
  assert.equal(data.days.size,2); assert.equal(data.count,6); assert.equal(data.series.length,7); assert.equal(data.pending,1); assert.equal(data.title,'This week');
  assert.equal(data.average(data.entries,'protein'),9.5); assert.equal(data.average(data.entries,'fiber'),0);
  assert.equal(data.average(data.series[0].entries,'protein'),null);
  assert.equal(data.average(data.series[4].entries,'protein'),0); assert.equal(data.average(data.series[5].entries,'protein'),19);
  assert.match(data.range,/Dec 2026/); assert.match(data.range,/Jan 2027/);
  const empty = progressData(meals,'2027-01-02','week',-1); assert.equal(empty.average(empty.entries,'protein'),null); assert.equal(empty.title,'Last week'); assert.equal(empty.count,7);
  assert.equal(progressData(meals,'2027-01-02','week',-2).title,'14 – 20 Dec'); assert.equal(progressData(meals,'2027-01-02','month',-1).title,'December');
  const month = progressData(meals,'2027-01-02','month'); assert.equal(month.count,2); assert.equal(month.average(month.series[0].entries,'protein'),9.5);
});

test("SQLite restores meals, portions, settings, and dated water after closing the database", async (t) => {
  const f = fixture(t);
  let { store, db } = await f.connect();
  assert.equal((await store.load()).meals.length, 0);
  assert.equal((await db.getFirstAsync("PRAGMA user_version")).user_version, 3);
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
  await db.execAsync("PRAGMA user_version = 4;");
  f.close();
  await assert.rejects(f.connect(), /newer version/);
});

test("calendar dates cross month/year boundaries and pending photos do not earn a streak", () => {
  assert.equal(shiftDate("2026-12-31", 1), "2027-01-01");
  assert.equal(shiftDate("2024-03-01", -1), "2024-02-29");
  assert.equal(localDate(new Date(2026, 11, 17, 0, 1)), "2026-12-17");
  const complete = { ...sample(), nutritionStatus: "manual", sampleImage: undefined, calories: 2400, protein: initialGoals.protein };
  const meals = [complete, { ...complete, id: "yesterday", localDate: "2026-12-16" },
    { ...sample("photo"), localDate: "2026-12-18", nutritionStatus: "pending" }];
  const stats = loggingStats(meals, "2026-12-18");
  assert.equal(stats.current, 2);
  assert.equal(stats.longest, 2);
  assert.equal(stats.dates.has("2026-12-18"), false);
  // A pending photo is not a logged day either.
  assert.equal(stats.logged.current, 2);
  assert.equal(stats.logged.dates.has("2026-12-18"), false);
});

test("daily sums keep decimal nutrient values readable and exclude unresolved photos", () => {
  const meals = [
    { ...sample("first"), calories: 100, protein: 0.1, carbs: 0.2, fat: 0.3, fiber: 0.1 },
    { ...sample("second"), calories: 200, protein: 0.2, carbs: 0.3, fat: 0.6, fiber: 0.2 },
    { ...sample("unresolved"), nutritionStatus: "pending" },
  ];
  assert.deepEqual(totalNutrients(meals), { calories: 300, protein: 0.3, carbs: 0.5, fat: 0.9, fiber: 0.3 });
});

test("goal streaks use selected metrics, daily totals, completion rules and complete nutrition", () => {
  const settings = normalizeGoalSettings({ ...defaultGoalSettings, primaryGoal: "protein" });
  const meal = { ...sample("real"), sampleImage: undefined, nutritionStatus: "manual", calories: 200, protein: 70, fiber: 15, fiberCoverage: "complete" };
  assert.equal(dayGoalAchieved([meal], initialGoals, settings), false);
  assert.equal(dayGoalAchieved([meal, { ...meal, id: "second" }], initialGoals, settings), true);
  assert.equal(dayGoalAchieved([{ ...meal, protein: 160 }], initialGoals, settings), true);
  assert.equal(dayGoalAchieved([{ ...meal, nutritionStatus: "pending", protein: 200 }], initialGoals, settings), false);
  assert.equal(dayGoalAchieved([sample()], initialGoals, settings), false);
  assert.equal(dayGoalAchieved([{ ...meal, protein: 160 }], initialGoals, { ...settings, streakScope: "all" }), false);
  const proteinOnly = { ...settings, nutrientModes: { calories: "track", protein: "goal", carbs: "hidden", fat: "track", fiber: "track" }, streakScope: "all" };
  assert.equal(dayGoalAchieved([{ ...meal, protein: 160 }], initialGoals, proteinOnly), true);
  const fiberOnly = { ...settings, primaryGoal: "fiber", nutrientModes: { ...settings.nutrientModes, fiber: "goal" } };
  assert.equal(dayGoalAchieved([{ ...meal, fiber: 35, fiberCoverage: "partial" }], initialGoals, fiberOnly), false);
  assert.equal(dayGoalAchieved([{ ...meal, fiber: 35 }], initialGoals, fiberOnly), true);
  assert.equal(dayGoalAchieved([], initialGoals, { ...settings, goalRules: { ...settings.goalRules, protein: { kind: "atMost", tolerance: 10 } } }), false);
  assert.equal(dayGoalAchieved([meal], initialGoals, { ...proteinOnly, primaryGoal: null, nutrientModes: { ...proteinOnly.nutrientModes, protein: "track" } }), false);
  assert.equal(targetMet(140, 140, { kind: "atLeast", tolerance: 10 }), true);
  assert.equal(targetMet(150, 140, { kind: "atMost", tolerance: 10 }), false);
  for (const value of [126, 154]) assert.equal(targetMet(value, 140, { kind: "range", tolerance: 10 }), true);
  for (const value of [125.9, 154.1]) assert.equal(targetMet(value, 140, { kind: "range", tolerance: 10 }), false);
  const history = [0, 1, 3, 4, 5].map(offset => ({ ...meal, id: `history-${offset}`, protein: offset === 0 ? 100 : 160, localDate: shiftDate("2026-12-18", -offset) }));
  history.push({ ...meal, id: "future", protein: 160, localDate: "2026-12-19" });
  const stats = loggingStats(history, "2026-12-18", initialGoals, settings);
  assert.equal(stats.current, 1); assert.equal(stats.longest, 3);
  assert.equal(stats.dates.has("2026-12-18"), false); assert.equal(stats.dates.has("2026-12-19"), false);
  // Logging counts every finished day, whether or not the goal was met; on-target counts goal days in the last seven.
  assert.equal(stats.logged.current, 2); assert.equal(stats.logged.longest, 3);
  assert.equal(stats.logged.dates.has("2026-12-19"), false);
  assert.equal(stats.onTarget, 4);
  const edited = history.filter(entry => entry.id !== "history-1");
  assert.equal(loggingStats(edited, "2026-12-18", initialGoals, settings).current, 0);
});

test("custom goal settings migrate and persist without losing legacy choices", async (t) => {
  const f = fixture(t);
  let { store } = await f.connect();
  await store.saveGoals({ calories: 2400, protein: 140, carbs: 300, fat: 70 });
  const initial = await store.load();
  assert.equal(initial.goals.fiber, 30);
  const custom = { ...initial.preferences, primaryGoal: "fiber", streakScope: "all", nutrientModes: { ...initial.preferences.nutrientModes, calories: "track", protein: "hidden", fiber: "goal" }, goalRules: { ...initial.preferences.goalRules, fiber: { kind: "range", tolerance: 15 } } };
  await store.savePreferences(custom);
  f.close(); ({ store } = await f.connect());
  assert.deepEqual((await store.load()).preferences, custom);
  for (const invalid of [{ ...custom, primaryGoal: "protein" }, { ...custom, streakScope: "any" }, { ...custom, goalRules: { fiber: { kind: "range", tolerance: -1 } } }, { ...custom, nutrientModes: { fiber: "anything" } }]) await assert.rejects(store.savePreferences(invalid));
  assert.deepEqual((await store.load()).preferences, custom);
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
  assert.equal((await db.getFirstAsync("PRAGMA user_version")).user_version, 3);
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
  assert.equal(loggingStats(restored.meals, "2026-12-17").current, 0);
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

test("meal windows follow reminder times and usual meals need two reusable entries", () => {
  const { mealWindow, mealForNow, usualMeals } = require("../src/mealtime.ts");
  const times = { breakfast: "08:00", lunch: "13:00", dinner: "20:00" };
  const at = (clock) => new Date(`2026-12-24T${clock}:00`);
  assert.equal(mealWindow(at("06:59"), times), null);
  assert.equal(mealWindow(at("07:00"), times), "Breakfast");
  assert.equal(mealWindow(at("10:59"), times), "Breakfast");
  assert.equal(mealWindow(at("12:30"), times), "Lunch");
  assert.equal(mealWindow(at("19:40"), times), "Dinner");
  assert.equal(mealWindow(at("23:30"), times), null);
  assert.equal(mealForNow(at("05:00"), times), "Breakfast");
  assert.equal(mealForNow(at("23:30"), times), "Snack");
  const food = foodCatalog.find(entry => entry.id === "cooked_salmon");
  const { items, totals } = reviewedNutrition([{ name: food.name, foodId: food.id, grams: "150", notes: "", mode: "catalog", nutritionBasis: food }], foodCatalog);
  const dinner = (id, date, name = "Salmon") => ({ ...totals, id, name, category: "Dinner", time: "20:00", time24: "20:00", description: "", loggedAt: `${date}T20:00:00.000Z`, localDate: date, nutritionStatus: "estimated", items });
  const meals = [dinner("a", "2026-12-20"), dinner("b", "2026-12-22", "salmon "), dinner("c", "2026-12-23", "Pasta"),
    dinner("old", "2026-11-01"), { ...dinner("pending", "2026-12-21"), nutritionStatus: "pending" }];
  const usual = usualMeals(meals, "Dinner", "2026-12-24");
  assert.equal(usual.length, 1, "Pasta once and entries older than 30 days or pending do not count");
  assert.equal(usual[0].count, 2); assert.equal(usual[0].meal.id, "b", "the newest copy is reused");
  assert.equal(usualMeals(meals, "Lunch", "2026-12-24").length, 0);
});

test("saved meal ids persist in preferences and reject bad values", () => {
  const { normalizePreferences } = require("../src/storage/model.ts");
  const base = { reminders: false };
  assert.equal("savedMealIds" in normalizePreferences(base), false, "older settings stay unchanged");
  assert.deepEqual(normalizePreferences({ ...base, savedMealIds: ["a", "b", "a"] }).savedMealIds, ["a", "b"]);
  assert.throws(() => normalizePreferences({ ...base, savedMealIds: "a" }));
  assert.throws(() => normalizePreferences({ ...base, savedMealIds: [1] }));
});

function reusableMeal(id, date, name, category = "Lunch") {
  const food = foodCatalog.find(entry => entry.id === "cooked_salmon");
  const { items, totals } = reviewedNutrition([{ name: food.name, foodId: food.id, grams: "150", notes: "", mode: "catalog", nutritionBasis: food }], foodCatalog);
  return { ...totals, id, name, category, time: "13:00", time24: "13:00", description: "", entryMethod: "manual", loggedAt: `${date}T13:00:00.000Z`, localDate: date, nutritionStatus: "estimated", items };
}

test("Recent lists the newest copy of each meal, most recently logged first", () => {
  const { recentMeals } = require("../src/mealtime.ts");
  // A staple logged long ago and again today must lead, not fall off the end (regression).
  const meals = [reusableMeal("staple-old", "2026-12-10", "Chicken rice bowl"), reusableMeal("a", "2026-12-20", "Chapati"),
    reusableMeal("b", "2026-12-22", "Dal, rice & salad"), reusableMeal("c", "2026-12-23", "Eggs on toast"),
    reusableMeal("d", "2026-12-21", "Salmon"), reusableMeal("staple-new", "2026-12-24", "chicken rice bowl "),
    reusableMeal("future", "2026-12-25", "Tomorrow"), { ...reusableMeal("pending", "2026-12-24", "Unfinished"), nutritionStatus: "pending" }];
  const recent = recentMeals(meals, "2026-12-24", 4);
  assert.deepEqual(recent.map(meal => meal.id), ["staple-new", "c", "b", "d"], "newest first; the staple logged today leads as its newest copy");
  assert.deepEqual(recentMeals(meals, "2026-12-24", 10).map(meal => meal.id), ["staple-new", "c", "b", "d", "a"], "no duplicates, future days or pending meals");
});

test("saved meals are copies that outlive the diary entry they came from", () => {
  const { normalizePreferences, savedMealCopy, savedMealsOf, isSavedMeal, toggleSavedMeal, migrateSavedMeals, emptySnapshot } = require("../src/storage/model.ts");
  const meal = { ...reusableMeal("m1", "2026-12-20", "Rajma chawal"), entryMethod: "photo", image: { uri: "file:///photo.jpg" } };
  let preferences = toggleSavedMeal(normalizePreferences({ reminders: false }), meal);
  assert.equal(preferences.savedMeals.length, 1);
  const copy = preferences.savedMeals[0];
  assert.equal(copy.sourceId, "m1"); assert.notEqual(copy.id, "m1");
  assert.equal("image" in copy, false, "copies keep no photo"); assert.equal(copy.entryMethod, "manual");
  // Editing or removing the logged meal does not change the copy.
  meal.items[0].quantity = 999; meal.name = "Edited";
  const restored = savedMealsOf(normalizePreferences(JSON.parse(JSON.stringify(preferences))));
  assert.equal(restored[0].name, "Rajma chawal"); assert.notEqual(restored[0].items[0].quantity, 999);
  assert.ok(foodFromHistory(restored[0], 0), "a copy can be logged again");
  // A later copy of the same meal (same name) shows as saved and can unsave it.
  const again = reusableMeal("m2", "2026-12-24", " rajma CHAWAL");
  assert.equal(isSavedMeal(preferences, again), true);
  preferences = toggleSavedMeal(preferences, again);
  assert.equal(preferences.savedMeals.length, 0);
  // Duplicate names collapse; malformed copies are rejected.
  const one = savedMealCopy(reusableMeal("x", "2026-12-20", "Poha"));
  assert.equal(normalizePreferences({ reminders: false, savedMeals: [one, { ...one, id: "saved-y", sourceId: "y" }] }).savedMeals.length, 1);
  assert.throws(() => normalizePreferences({ reminders: false, savedMeals: [{ ...one, sourceId: 1 }] }));
  assert.throws(() => normalizePreferences({ reminders: false, savedMeals: [{ ...one, photoKey: "p" }] }));
  assert.throws(() => normalizePreferences({ reminders: false, savedMeals: [{ ...one, calories: -1 }] }));
  assert.throws(() => normalizePreferences({ reminders: false, savedMeals: "x" }));
  // Older saved ids become copies; ids whose meal is already gone are dropped.
  const state = { ...emptySnapshot(), meals: [reusableMeal("old1", "2026-12-01", "Eggs on toast")] };
  state.preferences = normalizePreferences({ reminders: false, savedMealIds: ["old1", "missing", "old1"] });
  const { state: migrated, changed } = migrateSavedMeals(state);
  assert.equal(changed, true); assert.equal("savedMealIds" in migrated.preferences, false);
  assert.deepEqual(migrated.preferences.savedMeals.map(entry => entry.sourceId), ["old1"]);
  assert.equal(migrateSavedMeals(migrated).changed, false, "converted settings are left alone");
});

test("saved meal copies persist through SQLite", async (t) => {
  const { savedMealCopy } = require("../src/storage/model.ts");
  const f = fixture(t); let { store } = await f.connect();
  const { preferences } = await store.load();
  await store.savePreferences({ ...preferences, savedMeals: [savedMealCopy(reusableMeal("s1", "2026-12-20", "Idli sambar"))] });
  f.close(); ({ store } = await f.connect());
  const reloaded = await store.load(); f.close();
  assert.equal(reloaded.preferences.savedMeals[0].name, "Idli sambar");
});

test("household portions come from USDA for every catalog food and round-trip through the stepper", () => {
  require.extensions[".json"] = (module, filename) => { module.exports = JSON.parse(fs.readFileSync(filename, "utf8")); };
  const { foodPortions, matchPortion, formatQuantity } = require("../src/portions.ts");
  const catalog = require("../src/data/food-catalog.json");
  for (const food of catalog.foods) {
    const portions = foodPortions(food.id);
    assert.ok(portions.length >= 1 && portions.length <= 3, food.id + " has one to three portions");
    assert.ok(portions.every(item => item.label && item.grams > 0 && item.grams <= 2000), food.id + " portions are usable");
  }
  // USDA SR Legacy: one medium banana is 118 g; one whole-wheat chapati 43 g.
  assert.deepEqual(foodPortions("raw_banana")[0], { label: "medium", grams: 118 });
  assert.deepEqual(foodPortions("whole_wheat_chapati")[0], { label: "piece", grams: 43 });
  assert.deepEqual(foodPortions("unknown"), []); assert.deepEqual(foodPortions(null), []);
  const banana = foodPortions("raw_banana");
  assert.deepEqual(matchPortion(banana, 177), { index: 0, quantity: 1.5 });
  assert.equal(matchPortion(banana, 100), null, "an arbitrary weight stays in grams");
  assert.equal(formatQuantity(1), "1"); assert.equal(formatQuantity(1.5), "1\u00bd"); assert.equal(formatQuantity(0.5), "\u00bd");
});

test("clock times follow one format, and unreadable values pass through", () => {
  const { formatClock } = require("../src/format.ts");
  const expected = new Date(2000, 0, 1, 13, 5).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  assert.equal(formatClock("13:05"), expected);
  assert.equal(formatClock("1:05 PM"), "1:05 PM");
});

test("displayed amounts are whole with separators, keeping one decimal below 10", () => {
  const { formatAmount } = require("../src/format.ts");
  assert.equal(formatAmount(2400), "2,400");
  assert.equal(formatAmount(149.3), "149");
  assert.equal(formatAmount(73.6), "74");
  assert.equal(formatAmount(4.6), "4.6");
  assert.equal(formatAmount(0.3), "0.3");
  assert.equal(formatAmount(9.96), "10");
  assert.equal(formatAmount(0), "0");
  assert.equal(formatAmount(Number.NaN), "\u2014");
});

test("daily trackers persist through SQLite, clear when empty and reject impossible values", async (t) => {
  const f = fixture(t);
  let { store } = await f.connect();
  await store.saveTrackerDay("2026-12-24", { weight: 72.4, sleep: 7.5 });
  await store.saveTrackerDay("2026-12-17", { weight: 72.6 });
  await store.saveTrackerDay("2026-12-25", { sleep: 6 });
  await store.saveTrackerDay("2026-12-25", {});
  for (const bad of [{ weight: 5 }, { weight: 72.45 }, { fruit: 1 }, { coffee: 2 }, { sleep: 25 }, { sleep: 7.25 }, { steps: 100 }, { weight: Infinity }]) await assert.rejects(store.saveTrackerDay("2026-12-24", bad), /could not be read/);
  await assert.rejects(store.saveTrackerDay("24-12-2026", { sleep: 7 }), /could not be read/);
  f.close();
  ({ store } = await f.connect());
  const restored = await store.load();
  assert.deepEqual(restored.trackersByDate["2026-12-24"], { weight: 72.4, sleep: 7.5 });
  assert.equal("2026-12-25" in restored.trackersByDate, false);
  assert.deepEqual(latestWeight(restored.trackersByDate, "2026-12-25"), { value: 72.4, date: "2026-12-24" });
  assert.equal(weeklyWeightChange(restored.trackersByDate, "2026-12-24"), -0.2);
  assert.equal(weeklyWeightChange({ "2026-12-24": { weight: 70 } }, "2026-12-24"), null);
});

test("fruit & veg and coffee entries from the retired trackers are dropped on load, keeping weight and sleep", async (t) => {
  const f = fixture(t);
  let { store, db } = await f.connect();
  await db.runAsync("INSERT INTO trackers(local_date, data) VALUES (?, ?)", "2026-12-24", JSON.stringify({ weight: 72.4, fruit: 3, coffee: 2 }));
  await db.runAsync("INSERT INTO trackers(local_date, data) VALUES (?, ?)", "2026-12-23", JSON.stringify({ fruit: 2 }));
  f.close();
  ({ store } = await f.connect());
  const restored = await store.load();
  assert.deepEqual(restored.trackersByDate, { "2026-12-24": { weight: 72.4 } });
});

test("version 2 databases gain the trackers table without losing meals, water or settings", async (t) => {
  const f = fixture(t);
  let { store, db } = await f.connect();
  const meal = sample("before-trackers");
  await store.saveMeal(meal);
  await store.saveWater("2026-12-20", 6);
  await store.savePreferences({ reminders: true });
  await db.execAsync("BEGIN; DROP TABLE trackers; PRAGMA user_version = 2; COMMIT;");
  f.close();
  ({ store, db } = await f.connect());
  assert.equal((await db.getFirstAsync("PRAGMA user_version")).user_version, 3);
  let restored = await store.load();
  assert.equal(restored.meals[0].id, meal.id);
  assert.equal(restored.waterByDate["2026-12-20"], 6);
  assert.deepEqual(restored.trackersByDate, {});
  await store.saveTrackerDay("2026-12-20", { sleep: 8 });
  f.close();
  ({ store } = await f.connect());
  restored = await store.load();
  assert.deepEqual(restored.trackersByDate["2026-12-20"], { sleep: 8 });
});

test("tracker values round to their step and the chosen trackers persist in preferences", () => {
  assert.equal(trackerValue("weight", 72.39999999), 72.4);
  assert.equal(trackerValue("sleep", 7.3), 7.5);
  assert.equal(trackerValue("sleep", -1), 0);
  assert.equal(validTrackerValue("weight", 72.4), true);
  assert.equal(validTrackerValue("weight", 0), false);
  const base = { reminders: false };
  assert.equal(normalizePreferences(base).trackers, undefined);
  assert.deepEqual(normalizePreferences({ ...base, trackers: ["sleep", "weight", "unknown", "sleep"] }).trackers, ["weight", "sleep"]);
  assert.deepEqual(normalizePreferences({ ...base, trackers: [] }).trackers, []);
  assert.throws(() => normalizePreferences({ ...base, trackers: "weight" }), /trackers/);
  // Goals: valid values are kept; anything else falls back to the defaults (70 kg, 8 h).
  assert.deepEqual(normalizePreferences({ ...base, trackerGoals: { weight: 68.5, sleep: 7.5 } }).trackerGoals, { weight: 68.5, sleep: 7.5 });
  assert.deepEqual(normalizePreferences({ ...base, trackerGoals: { weight: 68.55, sleep: 30, fruit: 5 } }).trackerGoals, undefined);
  assert.equal(normalizePreferences(base).trackerGoals, undefined);
});
