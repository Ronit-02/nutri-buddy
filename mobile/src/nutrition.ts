import type { Meal, Nutrients } from "./data";
import { recipeNutrition, validRecipe } from "./recipes";
import type { FoodRecipe } from "./recipes";

export type FoodRecord = {
  id: string;
  name: string;
  notes: string;
  aliases?: string[];
  per100g: Nutrients;
  source: { name: string; fdcId: number; description: string; dataType: string; url: string; publicationDate: string };
};
export type AnalysisMetadata = {
  schemaVersion?: 2;
  promptVersion?: string;
  provider: "gemini";
  model: string;
  analyzedAt: string;
  catalogVersion: string;
  notes: string;
};
export type SuggestedFood = { name: string; foodId: string | null; grams: number; notes: string; recipe?: FoodRecipe; nutrients?: Partial<Nutrients> };
export type AnalysisResponse = {
  analysis: AnalysisMetadata & { mealName: string; items: SuggestedFood[] };
  catalog: FoodRecord[];
};
export type ManualNutrition = {
  basis: "per100g" | "serving";
  servingGrams: string;
  calories: string;
  protein: string;
  carbs: string;
  fat: string;
  fiber: string;
  sourceNote: string;
};
export type ReviewedFood = {
  name: string;
  foodId: string | null;
  grams: string;
  notes: string;
  origin?: "photo" | "manual";
  mode?: "catalog" | "manual" | "unresolved" | "recipe";
  manual?: ManualNutrition;
  nutritionBasis?: FoodRecord;
  recipe?: FoodRecipe;
  reusedFrom?: { mealId: string; mealName: string; loggedAt: string };
};

export function emptyManualNutrition(grams = ""): ManualNutrition {
  return { basis: "per100g", servingGrams: grams, calories: "", protein: "", carbs: "", fat: "", fiber: "", sourceNote: "" };
}

export function newManualFood(): ReviewedFood {
  return { name: "", grams: "100", foodId: null, notes: "", origin: "manual", mode: "manual", manual: emptyManualNutrition() };
}

const keys = ["calories", "protein", "carbs", "fat", "fiber"] as const;
const zero = (): Nutrients => ({ calories: 0, protein: 0, carbs: 0, fat: 0, fiber: 0 });

export function validFoodCatalog(value: unknown): value is FoodRecord[] {
  return Array.isArray(value) && value.length <= 100 && value.every((food) => food &&
    typeof food.id === "string" && typeof food.name === "string" && typeof food.notes === "string" &&
    (food.aliases === undefined || (Array.isArray(food.aliases) && food.aliases.length <= 24 && food.aliases.every((alias: unknown) => typeof alias === "string" && alias.length <= 80))) && food.source &&
    typeof food.source.name === "string" && typeof food.source.description === "string" && Number.isInteger(food.source.fdcId) &&
    food.per100g && keys.every((key) => Number.isFinite(food.per100g[key]) && food.per100g[key] >= 0));
}

export function validReviewDraft(value: unknown): value is { rows: ReviewedFood[]; catalog: FoodRecord[] } {
  if (!value || typeof value !== "object") return false;
  const draft = value as { rows: ReviewedFood[]; catalog: FoodRecord[] };
  return validFoodCatalog(draft.catalog) && Array.isArray(draft.rows) && draft.rows.length <= 16 && draft.rows.every((row) =>
    row && typeof row.name === "string" && typeof row.grams === "string" && typeof row.notes === "string" &&
    (row.foodId === null || typeof row.foodId === "string") &&
    (row.mode === undefined || ["catalog", "manual", "unresolved", "recipe"].includes(row.mode)) &&
    (row.recipe === undefined || validRecipe(row.recipe)) && (row.mode !== "recipe" || row.recipe !== undefined) &&
    (row.origin === undefined || ["photo", "manual"].includes(row.origin)) &&
    (row.nutritionBasis === undefined || validFoodCatalog([row.nutritionBasis])) &&
    (row.reusedFrom === undefined || (row.reusedFrom && typeof row.reusedFrom.mealId === "string" &&
      typeof row.reusedFrom.mealName === "string" && typeof row.reusedFrom.loggedAt === "string")) &&
    (row.manual === undefined || (row.manual && ["per100g", "serving"].includes(row.manual.basis) &&
      ["servingGrams", "calories", "protein", "carbs", "fat", "fiber", "sourceNote"].every((key) => typeof row.manual![key as keyof ManualNutrition] === "string"))));
}

export function reviewedNutrition(rows: ReviewedFood[], catalog: FoodRecord[]) {
  let complete = rows.length > 0;
  let valid = true;
  const totals = zero();
  let readyCount = 0;
  let manualCount = 0;
  let fiberKnownCount = 0;
  const items: NonNullable<Meal["items"]> = rows.map((row) => {
    const grams = Number(row.grams);
    const goodInput = row.name.trim().length > 0 && Number.isFinite(grams) && grams > 0 && grams <= 2000;
    if (!goodInput) { valid = false; complete = false; }
    const manual = row.mode === "manual" ? row.manual : undefined;
    const recipe = row.mode === "recipe" ? row.recipe : undefined;
    const food = !manual && row.mode !== "manual" && !recipe ? row.nutritionBasis ?? catalog.find((entry) => entry.id === row.foodId) : undefined;
    let nutrients: Partial<Nutrients> = {};
    let manualNutrition: NonNullable<Meal["items"]>[number]["manualNutrition"];
    if (manual) {
      const basisGrams = manual.basis === "per100g" ? 100 : Number(manual.servingGrams);
      const required = ["calories", "protein", "carbs", "fat"] as const;
      const numberIsValid = (value: string, key: string) => value.trim() !== "" && Number.isFinite(Number(value)) && Number(value) >= 0 && Number(value) <= (key === "calories" ? 10000 : 2000);
      const manualReady = Number.isFinite(basisGrams) && basisGrams > 0 && basisGrams <= 2000 &&
        required.every((key) => numberIsValid(manual[key], key)) &&
        (manual.fiber.trim() === "" || numberIsValid(manual.fiber, "fiber"));
      if (manualReady && goodInput) {
        const values = Object.fromEntries(keys.flatMap((key) => manual[key].trim() === "" ? [] : [[key, Number(manual[key])]])) as Partial<Nutrients>;
        nutrients = Object.fromEntries(Object.entries(values).map(([key, value]) => [key, value / basisGrams]));
        manualNutrition = { basisGrams, values, sourceNote: manual.sourceNote.trim() };
        manualCount += 1;
      }
    } else if (recipe && goodInput) {
      const calculated = recipeNutrition(recipe);
      if (!calculated.valid) valid = false;
      if (calculated.complete) {
        nutrients = Object.fromEntries(Object.entries(calculated.totals).map(([key, value]) => [key, value / calculated.grams]));
        if (!recipe.model) manualCount += 1;
      }
    } else if (food && goodInput) {
      nutrients = Object.fromEntries(keys.map((key) => [key, food.per100g[key] / 100]));
    }
    const ready = goodInput && Object.keys(nutrients).length > 0;
    if (!ready) complete = false;
    else {
      readyCount += 1;
      if (nutrients.fiber !== undefined) fiberKnownCount += 1;
      for (const key of keys) totals[key] += (nutrients[key] ?? 0) * grams;
    }
    return { ...nutrients, name: row.name.trim(), quantity: goodInput ? grams : 0, unit: "g", foodId: food?.id ?? null,
      nutritionBasis: food, manualNutrition, entryOrigin: row.origin ?? "photo", reusedFrom: row.reusedFrom, recipe: row.recipe };
  });
  for (const key of keys) totals[key] = Math.round(totals[key] * (key === "calories" ? 1 : 10)) / (key === "calories" ? 1 : 10);
  const fiberCoverage = fiberKnownCount === 0 ? "unavailable" : fiberKnownCount === rows.length ? "complete" : "partial";
  return { complete, valid, totals, items, readyCount, manualCount, fiberCoverage } as const;
}

export const nutrientKeys = ["calories", "protein", "carbs", "fat", "fiber"] as const;
export type NutrientKey = typeof nutrientKeys[number];
export const nutritionText = (value: number) => String(Math.round(value * 1000000) / 1000000);

// Individual known fields are visible while the whole food remains incomplete.
export function foodPortionValues(row: ReviewedFood, catalog: FoodRecord[]): Partial<Nutrients> {
  const grams = Number(row.grams);
  if (!Number.isFinite(grams) || grams <= 0) return {};
  if (row.mode === "manual") {
    if (!row.manual) return {};
    const basis = row.manual.basis === "per100g" ? 100 : Number(row.manual.servingGrams);
    if (!Number.isFinite(basis) || basis <= 0) return {};
    return Object.fromEntries(nutrientKeys.flatMap(key => {
      const value = row.manual![key].trim();
      return value !== "" && Number.isFinite(Number(value)) && Number(value) >= 0 ? [[key, Number(value) * grams / basis]] : [];
    }));
  }
  if (row.mode === "recipe" && row.recipe) {
    const result = recipeNutrition(row.recipe);
    return Object.fromEntries(Object.entries(result.totals).map(([key, value]) => [key, value * grams / result.grams]));
  }
  const food = row.nutritionBasis ?? catalog.find(entry => entry.id === row.foodId);
  return food ? Object.fromEntries(nutrientKeys.map(key => [key, food.per100g[key] * grams / 100])) : {};
}

export function foodForEditing(meal: Meal, index: number): ReviewedFood | null {
  const item = meal.items?.[index];
  if (!item || meal.nutritionStatus === "pending" || meal.nutritionStatus === "sample" || item.unit !== "g" ||
    !Number.isFinite(item.quantity) || item.quantity <= 0 || item.quantity > 2000 ||
    !["calories", "protein", "carbs", "fat"].every(key => typeof item[key as keyof Nutrients] === "number" &&
      Number.isFinite(item[key as keyof Nutrients]) && Number(item[key as keyof Nutrients]) >= 0)) return null;
  const grams = nutritionText(item.quantity);
  const row: ReviewedFood = {
    name: item.name, grams, notes: "", foodId: item.nutritionBasis?.id ?? null, origin: item.entryOrigin ?? "photo",
    mode: item.manualNutrition ? "manual" : item.recipe ? "recipe" : item.nutritionBasis ? "catalog" : "manual", nutritionBasis: item.nutritionBasis, recipe: item.recipe,
    reusedFrom: item.reusedFrom,
    manual: item.nutritionBasis || (item.recipe && !item.manualNutrition) ? undefined : {
      ...emptyManualNutrition(nutritionText(item.manualNutrition?.basisGrams ?? item.quantity)), basis: "serving",
      ...Object.fromEntries(nutrientKeys.map(key => [key, item.manualNutrition ? item.manualNutrition.values[key] === undefined ? "" : nutritionText(item.manualNutrition.values[key]!) : item[key] === undefined ? "" : nutritionText(item[key]! * item.quantity)])),
      sourceNote: item.manualNutrition?.sourceNote ?? "Original saved nutrition",
    },
  };
  // Editors own their draft, including nested ingredient and source snapshots.
  return JSON.parse(JSON.stringify(row)) as ReviewedFood;
}

export function foodFromHistory(meal: Meal, index: number): ReviewedFood | null {
  const row = foodForEditing(meal, index);
  return row ? { ...row, origin: "manual", reusedFrom: { mealId: meal.id, mealName: meal.name, loggedAt: meal.loggedAt } } : null;
}

export function validAnalysisResponse(value: unknown): value is AnalysisResponse {
  if (!value || typeof value !== "object") return false;
  const result = value as AnalysisResponse;
  const analysis = result.analysis;
  return Boolean(analysis && analysis.provider === "gemini" && typeof analysis.mealName === "string" && analysis.mealName.length <= 70 &&
    (analysis.schemaVersion === undefined || analysis.schemaVersion === 2) &&
    typeof analysis.model === "string" && typeof analysis.catalogVersion === "string" && typeof analysis.notes === "string" &&
    Number.isFinite(Date.parse(analysis.analyzedAt)) && Array.isArray(analysis.items) && analysis.items.length <= 16 &&
    analysis.items.every((item) => typeof item.name === "string" && item.name.length <= 100 && typeof item.notes === "string" &&
      (item.foodId === null || typeof item.foodId === "string") && Number.isFinite(item.grams) && item.grams > 0 && item.grams <= 2000 &&
      (item.recipe === undefined || (validRecipe(item.recipe) && recipeNutrition(item.recipe).complete)) &&
      (analysis.schemaVersion !== 2 || (item.recipe && item.recipe.model === analysis.model && Math.abs(recipeNutrition(item.recipe).grams - item.grams) < 0.01))) &&
    validFoodCatalog(result.catalog));
}
