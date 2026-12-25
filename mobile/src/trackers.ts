import { shiftDate } from "./dates";

// Daily trackers shown under "Trackers" on Home: water (its own glasses store), weight and sleep.
// Values are saved per local date; weight carries forward from the latest entry until a new one is logged.
export const extraTrackers = ["weight", "sleep"] as const;
export type ExtraTracker = typeof extraTrackers[number];
export type TrackerDay = Partial<Record<ExtraTracker, number>>;
export type TrackerSpec = { label: string; unit: string; step: number; min: number; max: number; digits: number; target?: number };
/** Goal per tracker, shown as a dotted line under it; people change it when logging. */
export type TrackerGoals = Partial<Record<ExtraTracker, number>>;
export const defaultTrackerGoals: Record<ExtraTracker, number> = { weight: 70, sleep: 8 };
/** Weight counts as on goal within half a kilo either way. */
export const weightGoalTolerance = 0.5;

export const trackerSpecs: Record<ExtraTracker, TrackerSpec> = {
  weight: { label: "Weight", unit: "kg", step: 0.1, min: 20, max: 400, digits: 1 },
  sleep: { label: "Sleep", unit: "h", step: 0.5, min: 0, max: 24, digits: 1, target: 8 },
};
/** Settings saved before trackers existed show all of them; people switch them off under Edit. */
export const defaultTrackers: ExtraTracker[] = [...extraTrackers];

/** One glass of water: a common Indian steel tumbler holds about 200 ml. The daily goal is 2 L, so 10 glasses. */
export const glassMl = 200;
export const waterGoalMl = 2000;
export const waterGoalGlasses = waterGoalMl / glassMl;

const datePattern = /^\d{4}-\d{2}-\d{2}$/;
const onStep = (value: number, step: number) => Math.abs(value / step - Math.round(value / step)) < 1e-6;

/** Rounds to the tracker's step (so 72.39999 stays 72.4) and keeps it inside its limits. */
export function trackerValue(id: ExtraTracker, value: number): number {
  const spec = trackerSpecs[id];
  return Math.min(spec.max, Math.max(spec.min, Math.round(Math.round(value / spec.step) * spec.step * 1e6) / 1e6));
}

export function validTrackerValue(id: ExtraTracker, value: unknown): value is number {
  const spec = trackerSpecs[id];
  return typeof value === "number" && Number.isFinite(value) && value >= spec.min && value <= spec.max && onStep(value, spec.step);
}

export function validateTrackerDay(date: string, day: unknown): asserts day is TrackerDay {
  if (!datePattern.test(date) || !day || typeof day !== "object" || Array.isArray(day)) throw new Error("Tracker entries could not be read.");
  for (const [key, value] of Object.entries(day)) {
    if (!(extraTrackers as readonly string[]).includes(key) || !validTrackerValue(key as ExtraTracker, value)) throw new Error("Tracker entries could not be read.");
  }
}

/** Fruit & veg and coffee & tea were trackers briefly (Dec 2026); entries saved for them are dropped when loading. */
const retiredTrackers = ["fruit", "coffee"];
export function withoutRetiredTrackers(day: unknown): unknown {
  if (!day || typeof day !== "object" || Array.isArray(day)) return day;
  return Object.fromEntries(Object.entries(day).filter(([key]) => !retiredTrackers.includes(key)));
}

/** Saved goals: valid values only; anything else falls back to the default. */
export function normalizeTrackerGoals(value: unknown): TrackerGoals | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  const goals: TrackerGoals = {};
  for (const id of extraTrackers) { const v = (value as Record<string, unknown>)[id]; if (validTrackerValue(id, v) && v > 0) goals[id] = v; }
  return Object.keys(goals).length ? goals : undefined;
}
export const trackerGoal = (goals: TrackerGoals | undefined, id: ExtraTracker) => goals?.[id] ?? defaultTrackerGoals[id];

/** The enabled trackers from saved settings: known names only, each once, in the standard order. */
export function normalizeTrackerList(value: unknown): ExtraTracker[] | undefined {
  if (value === undefined) return undefined;
  if (!Array.isArray(value) || !value.every(item => typeof item === "string")) throw new Error("Saved trackers could not be read.");
  return extraTrackers.filter(id => value.includes(id));
}

/** The latest weight logged on or before `date`. */
export function latestWeight(byDate: Record<string, TrackerDay>, date: string): { value: number; date: string } | null {
  let best: { value: number; date: string } | null = null;
  for (const [day, entry] of Object.entries(byDate)) if (day <= date && entry.weight !== undefined && (!best || day > best.date)) best = { value: entry.weight, date: day };
  return best;
}

/** Change against the latest weight from at least a week earlier, when there is one. */
export function weeklyWeightChange(byDate: Record<string, TrackerDay>, date: string): number | null {
  const now = latestWeight(byDate, date), before = latestWeight(byDate, shiftDate(date, -7));
  return now && before && now.date !== before.date ? Math.round((now.value - before.value) * 10) / 10 : null;
}
