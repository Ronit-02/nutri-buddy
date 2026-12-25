// Development-only sample diary for testing on localhost. Meals are built from the bundled
// food catalog through the same nutrition calculation real meals use, so they can be
// edited, logged again and saved. Every id starts with "demo-" so they can be removed.
import type { Meal } from "../data";
import { shiftDate } from "../dates";
import { reviewedNutrition, type ReviewedFood } from "../nutrition";
import { offlineFoodCatalog } from "../services/analysis";
import type { MealType } from "../mealtime";

export const samplePrefix = "demo-";
type Recipe = { name: string; time: string; foods: [string, number][] };

const menu: Record<MealType, Recipe[]> = {
  Breakfast: [
    { name: "Yogurt, banana & oats", time: "08:10", foods: [["plain_whole_milk_yogurt", 200], ["raw_banana", 120], ["cooked_oats", 150]] },
    { name: "Eggs on toast", time: "08:25", foods: [["hard_boiled_egg", 100], ["whole_wheat_bread", 60], ["raw_tomato", 80]] },
  ],
  Lunch: [
    { name: "Chicken rice bowl", time: "13:05", foods: [["roasted_chicken_breast", 150], ["cooked_white_rice", 200], ["boiled_broccoli", 80]] },
    { name: "Rajma chawal", time: "13:20", foods: [["boiled_kidney_beans", 180], ["cooked_white_rice", 180], ["raw_onion", 30]] },
    { name: "Dal, rice & salad", time: "13:40", foods: [["plain_boiled_lentils", 200], ["cooked_white_rice", 160], ["raw_cucumber", 80]] },
  ],
  Dinner: [
    { name: "Salmon, sweet potato & spinach", time: "20:10", foods: [["cooked_salmon", 150], ["boiled_sweet_potato", 180], ["boiled_spinach", 100]] },
    { name: "Tofu stir-fry with brown rice", time: "19:50", foods: [["firm_tofu", 180], ["cooked_brown_rice", 180], ["boiled_broccoli", 100], ["olive_oil", 10]] },
    { name: "Chapati & chickpea curry", time: "20:30", foods: [["whole_wheat_chapati", 80], ["boiled_chickpeas", 180], ["raw_tomato", 80], ["ghee_reference", 5]] },
  ],
  Snack: [
    { name: "Apple & peanut butter", time: "16:30", foods: [["raw_apple", 180], ["peanut_butter", 32]] },
    { name: "Almonds", time: "17:00", foods: [["almonds", 30]] },
  ],
};

// Which recipe each meal uses, by days ago. Dinner repeats so "Usual at dinner" has history.
const plan: Record<MealType, number[]> = {
  Breakfast: [0, 1, 0, 0, 1, 0, 1, 0, 0, 1, 0, 1, 0, 0],
  Lunch: [0, 1, 2, 0, 1, 0, 2, 0, 1, 0, 2, 0, 1, 0],
  Dinner: [0, 0, 1, 0, 2, 0, 1, 0, 0, 2, 0, 1, 0, 1],
  Snack: [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1],
};
const skip = new Set(["Dinner-0", "Lunch-5", "Dinner-5", "Snack-5", "Snack-9"]);

function buildMeal(recipe: Recipe, type: MealType, date: string): Meal {
  const rows: ReviewedFood[] = recipe.foods.map(([id, grams]) => {
    const food = offlineFoodCatalog.find(entry => entry.id === id);
    if (!food) throw new Error("Sample food missing from catalog: " + id);
    return { name: food.name, foodId: food.id, grams: String(grams), notes: "", origin: "manual", mode: "catalog", nutritionBasis: food };
  });
  const nutrition = reviewedNutrition(rows, offlineFoodCatalog), at = new Date(`${date}T${recipe.time}:00`);
  return {
    ...nutrition.totals, id: `${samplePrefix}${date}-${type.toLowerCase()}`, name: recipe.name, category: type,
    time: at.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }), time24: recipe.time,
    loggedAt: at.toISOString(), localDate: date, entryMethod: "manual", nutritionStatus: "estimated",
    items: nutrition.items, fiberCoverage: nutrition.fiberCoverage, description: "Sample meal for local testing.",
  };
}

/** Two weeks of meals ending today; today's meals stop at the current time. */
export function sampleMeals(today: string, now = new Date()): Meal[] {
  const clock = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
  return (Object.keys(plan) as MealType[]).flatMap(type => plan[type].flatMap((choice, daysAgo) => {
    const recipe = menu[type][choice];
    if (skip.has(`${type}-${daysAgo}`) || (daysAgo === 0 && recipe.time > clock)) return [];
    return [buildMeal(recipe, type, shiftDate(today, -daysAgo))];
  }));
}

/** Sample meals to star as saved: the newest of three different recipes. */
export function sampleSavedIds(meals: Meal[]): string[] {
  return ["Eggs on toast", "Rajma chawal", "Tofu stir-fry with brown rice"].flatMap(name => {
    const newest = meals.filter(meal => meal.name === name).sort((a, b) => b.loggedAt.localeCompare(a.loggedAt))[0];
    return newest ? [newest.id] : [];
  });
}
