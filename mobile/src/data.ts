import type { ImageSourcePropType } from "react-native";
import type { AnalysisMetadata, FoodRecord, ReviewedFood } from "./nutrition";
import type { FoodRecipe } from "./recipes";

export type Tab = "Today" | "Diary" | "Progress" | "Profile";
export type Nutrients = {
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber: number;
};
export type Meal = Nutrients & {
  id: string;
  name: string;
  category: string;
  time: string;
  description: string;
  image?: ImageSourcePropType;
  entryMethod?: "photo" | "manual";
  time24?: string;
  sampleImage?: "breakfast" | "lunch" | "snack";
  loggedAt: string;
  localDate: string;
  items?: (Partial<Nutrients> & {
    name: string; unit: string; quantity: number; foodId?: string | null; nutritionBasis?: FoodRecord;
    manualNutrition?: { basisGrams: number; values: Partial<Nutrients>; sourceNote: string };
    entryOrigin?: "photo" | "manual";
    reusedFrom?: ReviewedFood["reusedFrom"];
    recipe?: FoodRecipe;
  })[];
  analysis?: AnalysisMetadata;
  reviewDraft?: { rows: ReviewedFood[]; catalog: FoodRecord[] };
  fiberCoverage?: "complete" | "partial" | "unavailable";
  nutritionStatus?: "sample" | "pending" | "estimated" | "manual";
};
export type Goals = {
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber: number;
};

export const mealImages = {
  breakfast: require("../assets/meals/breakfast.jpg") as ImageSourcePropType,
  lunch: require("../assets/meals/lunch.jpg") as ImageSourcePropType,
  snack: require("../assets/meals/snack.jpg") as ImageSourcePropType,
};

// Illustrative design data, not a nutrition catalogue or a food-analysis result.
export const initialMeals: Omit<Meal, "loggedAt" | "localDate">[] = [
  {
    id: "breakfast",
    name: "Egg & avocado toast",
    category: "Breakfast",
    time: "9:15 AM",
    description: "Egg, avocado and whole wheat toast.",
    image: mealImages.breakfast,
    sampleImage: "breakfast",
    calories: 420,
    protein: 22,
    carbs: 38,
    fat: 20,
    fiber: 7,
  },
  {
    id: "lunch",
    name: "Everyday thali",
    category: "Lunch",
    time: "1:30 PM",
    description: "Roti, dal, mixed vegetables and curd.",
    image: mealImages.lunch,
    sampleImage: "lunch",
    calories: 735,
    protein: 34,
    carbs: 104,
    fat: 20,
    fiber: 12,
  },
  {
    id: "snack",
    name: "Yogurt & berry pot",
    category: "Snack",
    time: "4:00 PM",
    description: "Yogurt with mixed berries.",
    image: mealImages.snack,
    sampleImage: "snack",
    calories: 265,
    protein: 20,
    carbs: 35,
    fat: 5,
    fiber: 4,
  },
];

export const initialGoals: Goals = {
  calories: 2400,
  protein: 140,
  carbs: 300,
  fat: 70,
  fiber: 30,
};

export const totalNutrients = (meals: Meal[]): Nutrients => {
  const totals = meals
    .filter((meal) => meal.nutritionStatus !== "pending")
    .reduce<Nutrients>(
      (sum, meal) => ({
        calories: sum.calories + meal.calories,
        protein: sum.protein + meal.protein,
        carbs: sum.carbs + meal.carbs,
        fat: sum.fat + meal.fat,
        fiber: sum.fiber + meal.fiber,
      }),
      { calories: 0, protein: 0, carbs: 0, fat: 0, fiber: 0 },
    );
  // Reviewed portions introduce decimals; keep floating-point artifacts out of daily totals.
  return Object.fromEntries(Object.entries(totals).map(([key, value]) =>
    [key, Math.round(value * (key === "calories" ? 1 : 10)) / (key === "calories" ? 1 : 10)],
  )) as Nutrients;
};

export function loggedFiberCoverage(meals: Meal[]): "complete" | "partial" | "unavailable" {
  const logged = meals.filter((meal) => meal.nutritionStatus !== "pending");
  if (!logged.length || logged.every((meal) => meal.fiberCoverage === "unavailable")) return "unavailable";
  return logged.some((meal) => meal.fiberCoverage === "unavailable" || meal.fiberCoverage === "partial") ? "partial" : "complete";
}

