import type { Nutrients } from "./data";

export const recipeKeys = ["calories", "protein", "carbs", "fat", "fiber"] as const;
export type RecipeKey = typeof recipeKeys[number];
export type RecipeIngredient = {
  name: string; grams: number; perGram: Partial<Nutrients>; inferred: boolean; assumption: string;
  quantityEdited?: boolean; nutritionEdited?: boolean;
};
export type FoodRecipe = {
  ingredients: RecipeIngredient[]; model?: string; analyzedAt?: string; promptVersion?: string; edited?: boolean;
  note?: string;
};
const finite = (value: unknown, maximum: number): value is number => typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= maximum;

export function validRecipe(value: unknown): value is FoodRecipe {
  if (!value || typeof value !== "object") return false;
  const recipe = value as FoodRecipe;
  return (recipe.model === undefined || typeof recipe.model === "string") &&
    (recipe.note === undefined || (typeof recipe.note === "string" && recipe.note.length <= 240)) &&
    (recipe.analyzedAt === undefined || Number.isFinite(Date.parse(recipe.analyzedAt))) &&
    (recipe.promptVersion === undefined || typeof recipe.promptVersion === "string") &&
    Array.isArray(recipe.ingredients) && recipe.ingredients.length > 0 && recipe.ingredients.length <= 12 &&
    recipe.ingredients.every(ingredient => ingredient && typeof ingredient.name === "string" && ingredient.name.trim().length > 0 && ingredient.name.length <= 100 &&
      finite(ingredient.grams, 2000) && ingredient.grams > 0 && typeof ingredient.inferred === "boolean" && typeof ingredient.assumption === "string" && ingredient.assumption.length <= 240 &&
      ingredient.perGram && recipeKeys.every(key => ingredient.perGram[key] === undefined || finite(ingredient.perGram[key], key === "calories" ? 10 : 1)) &&
      (ingredient.perGram.protein ?? 0) + (ingredient.perGram.carbs ?? 0) + (ingredient.perGram.fat ?? 0) <= 1.10000001) &&
    recipe.ingredients.reduce((sum, ingredient) => sum + ingredient.grams, 0) <= 2000.000001;
}

export function recipeNutrition(recipe: FoodRecipe) {
  const valid = validRecipe(recipe);
  const grams = recipe.ingredients.reduce((sum, ingredient) => sum + ingredient.grams, 0);
  const totals: Partial<Nutrients> = {};
  if (valid) for (const key of recipeKeys) {
    if (recipe.ingredients.every(ingredient => ingredient.perGram[key] !== undefined)) {
      totals[key] = recipe.ingredients.reduce((sum, ingredient) => sum + ingredient.grams * ingredient.perGram[key]!, 0);
    }
  }
  const complete = valid && recipeKeys.slice(0, 4).every(key => totals[key] !== undefined);
  return { valid, complete, grams, totals };
}

export function scaleRecipe(recipe: FoodRecipe, grams: number): FoodRecipe {
  const previous = recipeNutrition(recipe).grams;
  if (!Number.isFinite(grams) || grams <= 0 || !previous) return recipe;
  return { ...recipe, edited: true, ingredients: recipe.ingredients.map(ingredient => ({ ...ingredient,
    grams: Math.round(ingredient.grams * grams / previous * 1e8) / 1e8, quantityEdited: true,
  })) };
}

export function recipeLabel(recipe: FoodRecipe) {
  return recipe.model ? recipe.edited ? "AI + your edits" : "AI estimate" : "Entered by you";
}
