import { initialGoals, mealImages } from "../data";
import type { Goals, Meal } from "../data";
import { validReviewDraft } from "../nutrition";
import { validRecipe } from "../recipes";
import { defaultReminderTimes, normalizeReminderTimes } from "../reminders";
import type { ReminderTimes } from "../reminders";

export type OverviewPreferences = { week: boolean; energy: boolean; nutrients: boolean; hydration: boolean; latestMeal: boolean };
export const defaultOverview: OverviewPreferences = { week: true, energy: true, nutrients: true, hydration: true, latestMeal: false };
export type Preferences = { reminders: boolean; reminderTimes: ReminderTimes; overview: OverviewPreferences };

// Older settings only contain reminders. Fill absent display options without changing saved choices.
export function normalizePreferences(value: unknown): Preferences {
  if (!value || typeof value !== "object" || !("reminders" in value) || typeof value.reminders !== "boolean") throw new Error("Saved preferences could not be read.");
  const display = "overview" in value ? value.overview : undefined;
  if (display !== undefined && (!display || typeof display !== "object" || Array.isArray(display))) throw new Error("Saved overview preferences could not be read.");
  const overview = { ...defaultOverview };
  for (const key of Object.keys(overview) as (keyof OverviewPreferences)[]) {
    if (display && key in display) {
      const selected = (display as Record<string, unknown>)[key];
      if (typeof selected !== "boolean") throw new Error("Saved overview preferences could not be read.");
      overview[key] = selected;
    }
  }
  return { reminders: value.reminders, reminderTimes: normalizeReminderTimes("reminderTimes" in value ? value.reminderTimes : undefined), overview };
}
export type TrackerSnapshot = {
  meals: Meal[];
  goals: Goals;
  waterByDate: Record<string, number>;
  preferences: Preferences;
};

export type MealRecord = Omit<Meal, "image"> & { photoKey?: string };

export interface TrackerStore {
  load(): Promise<TrackerSnapshot>;
  saveMeal(meal: Meal): Promise<Meal>;
  deleteMeal(id: string): Promise<void>;
  saveGoals(goals: Goals): Promise<void>;
  saveWater(date: string, glasses: number): Promise<void>;
  savePreferences(preferences: Preferences): Promise<void>;
}

export function emptySnapshot(): TrackerSnapshot {
  return { meals: [], goals: { ...initialGoals }, waterByDate: {}, preferences: { reminders: false, reminderTimes: { ...defaultReminderTimes }, overview: { ...defaultOverview } } };
}

export function validateSnapshot(state: TrackerSnapshot): TrackerSnapshot {
  state.preferences = normalizePreferences(state.preferences);
  if (!state.goals || !Object.values(state.goals).every((value) => Number.isFinite(value) && value > 0) ||
      !["calories", "protein", "carbs", "fat"].every((key) => key in state.goals) ||
      !state.preferences || typeof state.preferences.reminders !== "boolean" ||
      !Object.entries(state.waterByDate).every(([date, glasses]) => /^\d{4}-\d{2}-\d{2}$/.test(date) && Number.isSafeInteger(glasses) && glasses >= 0)) {
    throw new Error("Saved settings could not be read.");
  }
  return state;
}

export function validateWater(date: string, glasses: number): void {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isSafeInteger(glasses) || glasses < 0) throw new Error("Water must be a nonnegative whole number of glasses.");
}

export function mealRecord(meal: Meal, photoKey?: string): MealRecord {
  const { image: _image, ...record } = meal;
  return { ...record, photoKey };
}

export function restoreMeal(record: MealRecord, photoUri?: string): Meal {
  if (!record.id || !/^\d{4}-\d{2}-\d{2}$/.test(record.localDate) ||
      !Number.isFinite(Date.parse(record.loggedAt)) ||
      ![record.calories, record.protein, record.carbs, record.fat, record.fiber]
        .every((value) => Number.isFinite(value) && value >= 0) ||
      (record.entryMethod !== undefined && !["photo", "manual"].includes(record.entryMethod)) ||
      (record.time24 !== undefined && !/^([01]\d|2[0-3]):[0-5]\d$/.test(record.time24)) ||
      (record.photoKey && !photoUri) ||
      (!record.sampleImage && !photoUri && record.entryMethod !== "manual")) {
    throw new Error("A saved meal could not be read.");
  }
  if (record.reviewDraft !== undefined && !validReviewDraft(record.reviewDraft)) throw new Error("A saved meal review could not be read.");
  if (record.items?.some(item => item.recipe !== undefined && !validRecipe(item.recipe))) throw new Error("A saved ingredient breakdown could not be read.");
  const { photoKey: _photoKey, ...meal } = record;
  const image = record.sampleImage ? mealImages[record.sampleImage] : photoUri ? { uri: photoUri } : undefined;
  if (record.sampleImage && !image) throw new Error("A saved meal image could not be read.");
  return { ...meal, image };
}
