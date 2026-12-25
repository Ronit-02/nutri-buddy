import { useEffect, useState } from "react";
import type { Meal } from "./data";
import { foodFromHistory } from "./nutrition";
import { reminderMeals, type ReminderTimes } from "./reminders";
import { shiftDate } from "./dates";

export type MealType = "Breakfast" | "Lunch" | "Dinner" | "Snack";
export const mealOrder: MealType[] = ["Breakfast", "Lunch", "Dinner", "Snack"];
const label = { breakfast: "Breakfast", lunch: "Lunch", dinner: "Dinner" } as const;

// A meal window runs from 1 hour before to 3 hours after its reminder time.
const BEFORE = 60, AFTER = 180;
const minutes = (time: string) => { const [h, m] = time.split(":").map(Number); return h * 60 + m; };

/** The meal whose window contains `now`, or null outside every window. Snacks have no window. */
export function mealWindow(now: Date, times: ReminderTimes): MealType | null {
  const at = now.getHours() * 60 + now.getMinutes();
  const match = reminderMeals.find(meal => { const t = minutes(times[meal]); return at >= t - BEFORE && at < t + AFTER; });
  return match ? label[match] : null;
}

/** Best meal type for a new entry: the current window; before the breakfast window, breakfast; otherwise a snack. */
export function mealForNow(now: Date, times: ReminderTimes): MealType {
  const at = now.getHours() * 60 + now.getMinutes();
  return mealWindow(now, times) ?? (at < minutes(times.breakfast) - BEFORE ? "Breakfast" : "Snack");
}

export function greeting(now: Date): string {
  const hour = now.getHours();
  return hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
}

/** Re-renders every minute so time-of-day copy stays current. */
export function useNow(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => { const timer = setInterval(() => setNow(new Date()), 60000); return () => clearInterval(timer); }, []);
  return now;
}

const loggable = (meal: Meal) => meal.nutritionStatus !== "sample" && !meal.sampleImage;
export const reusable = (meal: Meal) => loggable(meal) && meal.nutritionStatus !== "pending" && Boolean(meal.items?.length) && meal.items!.every((_, index) => foodFromHistory(meal, index));

/** Meals with the same name count as the same meal (Frequent, Recent and Saved all group by this). */
export const mealKey = (meal: Pick<Meal, "name">) => meal.name.trim().toLowerCase();

/** The newest copy of each meal logged up to today, most recently logged first. */
export function recentMeals(meals: Meal[], today: string, limit = 4) {
  const seen = new Set<string>(), recent: Meal[] = [];
  for (const meal of meals.filter(meal => meal.localDate <= today && reusable(meal)).sort((a, b) => b.loggedAt.localeCompare(a.loggedAt))) {
    if (seen.has(mealKey(meal))) continue;
    seen.add(mealKey(meal)); recent.push(meal);
    if (recent.length === limit) break;
  }
  return recent;
}

/** Meals of this type logged at least twice in the last 30 days, most frequent first; the newest copy of each. */
export function usualMeals(meals: Meal[], type: MealType, today: string, limit = 2) {
  const since = shiftDate(today, -30), groups = new Map<string, { meal: Meal; count: number }>();
  for (const meal of meals) {
    if (meal.category !== type || meal.localDate < since || meal.localDate > today || !reusable(meal)) continue;
    const key = mealKey(meal), found = groups.get(key);
    if (!found) groups.set(key, { meal, count: 1 });
    else { found.count += 1; if (meal.loggedAt > found.meal.loggedAt) found.meal = meal; }
  }
  return [...groups.values()].filter(group => group.count >= 2).sort((a, b) => b.count - a.count || b.meal.loggedAt.localeCompare(a.meal.loggedAt)).slice(0, limit);
}
