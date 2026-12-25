// Data shared by the Studio theme's screens, worked out once. No styling decisions live here.
import { metricColors } from "../../theme";
import type { Goals, Meal, Nutrients } from "../../data";
import { dateLabel, dateObject, weekDates } from "../../dates";
import { metricLabels, metricUnit, targetMet, type GoalSettings } from "../../goals";
import { useTracker } from "../../context/TrackerContext";
import { formatAmount } from "../../format";

type Key = keyof typeof metricColors;
export type HomeProps = { meals: Meal[]; history: Meal[]; today: string; totals: Nutrients; goals: Goals; water: number; changeWater: (amount: number) => void; goalSettings: GoalSettings; onMeal: (meal: Meal) => void; onGoals: () => void; onDiary: () => void };

export const fmt = formatAmount;
export const clamp = (v: number) => Math.max(0, Math.min(1, v));

/** Everything Studio Home shows: the main goal, the week and the other nutrients. */
export function useDay(p: HomeProps) {
  const tracker = useTracker();
  const modes = p.goalSettings.nutrientModes;
  const hero: Key = p.goalSettings.primaryGoal ?? "calories";
  const value = p.totals[hero], target = Math.max(p.goals[hero], 1), unit = metricUnit(hero);
  const met = modes[hero] === "goal" && targetMet(value, target, p.goalSettings.goalRules[hero]);
  const loggedOn = new Set(p.history.filter(m => m.nutritionStatus !== "pending").map(m => m.localDate));
  const week = weekDates(p.today).map(date => ({ date, label: dateLabel(date), day: dateObject(date).getDate(), weekday: dateObject(date).toLocaleDateString("en-GB", { weekday: "short" }), today: date === p.today, future: date > p.today, logged: loggedOn.has(date) }));
  const supporting = (["calories", "protein", "carbs", "fat", "fiber"] as Key[]).filter(k => k !== hero && modes[k] !== "hidden").slice(0, 3)
    .map(k => ({ key: k, label: metricLabels[k], unit: metricUnit(k), value: p.totals[k], goal: modes[k] === "goal" ? p.goals[k] : null }));
  return {
    tracker, heroLabel: metricLabels[hero], value, target, unit, met, week, supporting,
    openDay: (date: string) => { tracker.setDiaryDate(date); tracker.navigate("Diary"); },
  };
}
