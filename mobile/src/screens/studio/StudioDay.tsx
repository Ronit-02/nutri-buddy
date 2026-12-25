// Meal log in the Studio theme: the day's energy as the day block, protein / carbs / fat as the grid,
// then the day's meals on the time line (missing meals at their usual time, "Now" on today).
import React from "react";
import { Text, View } from "react-native";
import type { Goals, Meal, Nutrients } from "../../data";
import { StudioBlock, StudioGrid, StudioTimeline, studio } from "./studioParts";
import { fmt } from "./shared";
import { useTracker } from "../../context/TrackerContext";

export function StudioDay({ meals, totals, goals, date, today, onMeal }: { meals: Meal[]; totals: Nutrients; goals: Goals; date: string; today: string; onMeal: (meal: Meal) => void }) {
  const modes = useTracker().preferences.nutrientModes;
  const logged = meals.filter(m => m.nutritionStatus !== "pending").length, pending = meals.length - logged;
  return <View style={{ gap: 12 }} testID="diary-summary">
    <StudioBlock label={`Energy logged · ${pending ? `${logged} logged, ${pending} pending` : `${meals.length} ${meals.length === 1 ? "meal" : "meals"}`}`} value={totals.calories} target={goals.calories} unit="kcal"
      met={totals.calories >= goals.calories} accessibilityLabel={`Energy logged: ${fmt(totals.calories)} of ${fmt(goals.calories)} kcal`} />
    <StudioGrid items={(["protein", "carbs", "fat"] as const).map(k => ({ key: k, label: k === "protein" ? "Protein" : k === "carbs" ? "Carbs" : "Fat", value: totals[k], goal: modes[k] === "goal" ? goals[k] : null, unit: "g" }))} />
    <Text style={[studio.section, { marginTop: 10 }]}>{date === today ? "Today" : "Meals"}</Text>
    <View testID="meal-list"><StudioTimeline meals={meals} date={date} today={today} onMeal={onMeal} /></View>
  </View>;
}
