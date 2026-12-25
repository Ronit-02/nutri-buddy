import { loggedFiberCoverage, totalNutrients, type Goals, type Meal, type Nutrients } from "./data";
import { formatAmount } from "./format";

export const metrics = ["calories", "protein", "carbs", "fat", "fiber"] as const;
export type Metric = typeof metrics[number];
export type NutrientMode = "goal" | "track" | "hidden";
export type NutrientModes = Record<Metric, NutrientMode>;
export type GoalRule = { kind: "atLeast" | "atMost" | "range"; tolerance: number };
export type GoalSettings = {
  nutrientModes: NutrientModes;
  primaryGoal: Metric | null;
  streakScope: "primary" | "all";
  goalRules: Record<Metric, GoalRule>;
};
export const metricLabels: Record<Metric, string> = { calories: "Energy", protein: "Protein", carbs: "Carbs", fat: "Fat", fiber: "Fiber" };
export const metricUnit = (metric: Metric) => metric === "calories" ? "kcal" : "g";
export const defaultNutrientModes: NutrientModes = { calories: "goal", protein: "goal", carbs: "track", fat: "track", fiber: "hidden" };
export const defaultGoalSettings: GoalSettings = {
  nutrientModes: defaultNutrientModes, primaryGoal: "protein", streakScope: "primary",
  goalRules: Object.fromEntries(metrics.map(key => [key, { kind: "atLeast", tolerance: 10 }])) as GoalSettings["goalRules"],
};

export function normalizeGoalSettings(value: Record<string, unknown>): GoalSettings {
  const savedModes = value.nutrientModes;
  if (savedModes !== undefined && (!savedModes || typeof savedModes !== "object" || Array.isArray(savedModes))) throw new Error("Saved nutrient preferences could not be read.");
  const nutrientModes = { ...defaultNutrientModes };
  for (const key of metrics) {
    if (savedModes && key in savedModes) {
      const mode = (savedModes as Record<string, unknown>)[key];
      if (mode !== "goal" && mode !== "track" && mode !== "hidden") throw new Error("Saved nutrient preferences could not be read.");
      nutrientModes[key] = mode;
    }
  }
  // There is always one main goal. Older settings without one (null) take the first active goal, or Protein turned into a goal.
  let primaryGoal = value.primaryGoal === undefined ? "protein" : value.primaryGoal;
  if (primaryGoal === null) {
    primaryGoal = metrics.find(key => nutrientModes[key] === "goal") ?? "protein";
    nutrientModes[primaryGoal as Metric] = "goal";
  }
  if (!metrics.includes(primaryGoal as Metric) || nutrientModes[primaryGoal as Metric] !== "goal") throw new Error("Saved main goal could not be read.");
  const streakScope = value.streakScope === undefined ? "primary" : value.streakScope;
  if (streakScope !== "primary" && streakScope !== "all") throw new Error("Saved streak rule could not be read.");
  const savedRules = value.goalRules;
  if (savedRules !== undefined && (!savedRules || typeof savedRules !== "object" || Array.isArray(savedRules))) throw new Error("Saved goal rules could not be read.");
  const goalRules = {} as GoalSettings["goalRules"];
  for (const key of metrics) {
    const rule = savedRules && key in savedRules ? (savedRules as Record<string, unknown>)[key] : defaultGoalSettings.goalRules[key];
    if (!rule || typeof rule !== "object" || !("kind" in rule) || !["atLeast", "atMost", "range"].includes(String(rule.kind)) || !("tolerance" in rule) || typeof rule.tolerance !== "number" || !Number.isFinite(rule.tolerance) || rule.tolerance < 0 || rule.tolerance > 100) throw new Error("Saved goal rules could not be read.");
    goalRules[key] = { kind: rule.kind as GoalRule["kind"], tolerance: rule.tolerance };
  }
  return { nutrientModes, primaryGoal: primaryGoal as Metric, streakScope, goalRules };
}

export function targetMet(value: number, target: number, rule: GoalRule): boolean {
  if (!Number.isFinite(value) || !Number.isFinite(target) || target <= 0) return false;
  if (rule.kind === "atMost") return value <= target;
  if (rule.kind === "range") return value >= target * (1 - rule.tolerance / 100) - 1e-8 && value <= target * (1 + rule.tolerance / 100) + 1e-8;
  return value >= target;
}

export function goalDescription(metric: Metric, goals: Goals, settings: GoalSettings): string {
  const rule = settings.goalRules[metric], target = goals[metric];
  const amount = formatAmount;
  if (rule.kind === "range") return `${amount(target * (1 - rule.tolerance / 100))}–${amount(target * (1 + rule.tolerance / 100))} ${metricUnit(metric)}`;
  return `${rule.kind === "atMost" ? "At most" : "At least"} ${amount(target)} ${metricUnit(metric)}`;
}

export function countedGoals(settings: GoalSettings): Metric[] {
  if (settings.streakScope === "primary" && settings.primaryGoal && settings.nutrientModes[settings.primaryGoal] === "goal") return [settings.primaryGoal];
  return metrics.filter(key => settings.nutrientModes[key] === "goal");
}

export function dayGoalAchieved(meals: Meal[], goals: Goals, settings: GoalSettings): boolean {
  const logged = meals.filter(meal => meal.nutritionStatus !== "pending" && meal.nutritionStatus !== "sample" && !meal.sampleImage);
  if (!logged.length) return false;
  const keys = countedGoals(settings), totals: Nutrients = totalNutrients(logged);
  return keys.length > 0 && keys.every(key => {
    // Unknown fiber cannot establish completion, even when its known subtotal exceeds a target.
    if (key === "fiber" && loggedFiberCoverage(logged) !== "complete") return false;
    return targetMet(totals[key], goals[key], settings.goalRules[key]);
  });
}

export function streakDescription(settings: GoalSettings): string {
  const keys = countedGoals(settings);
  if (!keys.length) return "Set a goal to count on-target days.";
  return settings.streakScope === "primary" && settings.primaryGoal ? `A day is on target when your ${metricLabels[settings.primaryGoal].toLowerCase()} goal is met.` : `A day is on target when ${keys.length === 1 ? "your active goal is" : `all ${keys.length} goals are`} met.`;
}
