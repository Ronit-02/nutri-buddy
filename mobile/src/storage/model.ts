import { initialGoals, mealImages } from "../data";
import type { Goals, Meal } from "../data";
import { validReviewDraft } from "../nutrition";
import { validRecipe } from "../recipes";
import { defaultReminderTimes, normalizeReminderTimes } from "../reminders";
import type { ReminderTimes } from "../reminders";
import { defaultGoalSettings, normalizeGoalSettings, type GoalSettings } from "../goals";
import { normalizeTrackerGoals, normalizeTrackerList, validateTrackerDay, withoutRetiredTrackers, type ExtraTracker, type TrackerDay, type TrackerGoals } from "../trackers";

export type OverviewPreferences = { week: boolean; energy: boolean; nutrients: boolean; hydration: boolean; latestMeal: boolean };
export const defaultOverview: OverviewPreferences = { week: true, energy: true, nutrients: true, hydration: true, latestMeal: false };
export { defaultNutrientModes } from "../goals";
export type { NutrientMode, NutrientModes } from "../goals";
// A saved meal is a copy of a logged meal's foods and nutrition, so editing or removing the
// diary entry it came from leaves it unchanged. Copies keep no photo: photos belong to diary entries.
export type SavedMeal = Omit<MealRecord, "photoKey"> & { sourceId: string };
// savedMealIds is the older form (pointers into the diary). Loading converts it; see migrateSavedMeals.
export type Preferences = { reminders: boolean; reminderTimes: ReminderTimes; overview: OverviewPreferences; welcomeDismissed?: boolean; waterFirst?: boolean; savedMeals?: SavedMeal[]; savedMealIds?: string[]; name?: string; avatar?: string; trackers?: ExtraTracker[]; trackerGoals?: TrackerGoals } & GoalSettings;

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
  for (const key of ['welcomeDismissed', 'waterFirst']) if (key in value && typeof (value as Record<string, unknown>)[key] !== 'boolean') throw new Error('Saved display settings could not be read.');
  // The profile name is optional; settings saved before Profile have none.
  const name = 'name' in value ? (value as Record<string, unknown>).name : undefined;
  if (name !== undefined && typeof name !== 'string') throw new Error('Saved profile could not be read.');
  const profileName = typeof name === 'string' ? name.trim().slice(0, 40) : '';
  // The profile photo is a small square JPEG kept inline (see PhotoEditor in Profile.tsx); anything else is dropped.
  const avatar = 'avatar' in value ? (value as Record<string, unknown>).avatar : undefined;
  const profilePhoto = typeof avatar === 'string' && /^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(avatar) && avatar.length <= 300000 ? avatar : undefined;
  // Trackers shown on Home besides water; absent in settings saved before trackers (all are then shown).
  const trackers = normalizeTrackerList((value as Record<string, unknown>).trackers);
  const trackerGoals = normalizeTrackerGoals((value as Record<string, unknown>).trackerGoals);
  // Older settings kept saved meals as meal ids; absent in settings older still.
  const saved = 'savedMealIds' in value ? (value as Record<string, unknown>).savedMealIds : undefined;
  if (saved !== undefined && (!Array.isArray(saved) || !saved.every(id => typeof id === 'string'))) throw new Error('Saved meals could not be read.');
  const copies = 'savedMeals' in value ? (value as Record<string, unknown>).savedMeals : undefined;
  if (copies !== undefined && (!Array.isArray(copies) || !copies.every(validSavedMeal))) throw new Error('Saved meals could not be read.');
  return { reminders: value.reminders, reminderTimes: normalizeReminderTimes("reminderTimes" in value ? value.reminderTimes : undefined), overview, welcomeDismissed: 'welcomeDismissed' in value ? Boolean(value.welcomeDismissed) : false, waterFirst: 'waterFirst' in value ? Boolean(value.waterFirst) : true, ...(copies ? { savedMeals: uniqueSavedMeals(copies as SavedMeal[]) } : {}), ...(saved ? { savedMealIds: [...new Set(saved as string[])] } : {}), ...(profileName ? { name: profileName } : {}), ...(profilePhoto ? { avatar: profilePhoto } : {}), ...(trackers ? { trackers } : {}), ...(trackerGoals ? { trackerGoals } : {}), ...normalizeGoalSettings(value as Record<string, unknown>) };
}

// Meals with the same name are the same saved meal (matches mealKey in mealtime.ts).
const savedKey = (meal: { name: string }) => meal.name.trim().toLowerCase();
function uniqueSavedMeals(copies: SavedMeal[]): SavedMeal[] {
  const seen = new Set<string>();
  return copies.filter(copy => !seen.has(savedKey(copy)) && Boolean(seen.add(savedKey(copy))));
}
function validSavedMeal(value: unknown): boolean {
  if (!value || typeof value !== "object" || typeof (value as SavedMeal).sourceId !== "string" || typeof (value as SavedMeal).name !== "string" || "photoKey" in value) return false;
  try { restoreMeal(value as MealRecord); return true; } catch { return false; }
}

/** A photo-free copy of a logged meal, independent of the diary entry. */
export function savedMealCopy(meal: Meal): SavedMeal {
  const { image: _image, reviewDraft: _draft, sampleImage: _sample, ...rest } = meal;
  return JSON.parse(JSON.stringify({ ...rest, id: "saved-" + meal.id, sourceId: meal.id, entryMethod: "manual" })) as SavedMeal;
}

/** Saved meals as meals that the Add a meal sheet can log again. */
export function savedMealsOf(preferences: Preferences): Meal[] {
  return (preferences.savedMeals ?? []).map(({ sourceId: _sourceId, ...record }) => restoreMeal(record));
}

export const isSavedMeal = (preferences: Preferences, meal: Meal) => (preferences.savedMeals ?? []).some(copy => savedKey(copy) === savedKey(meal));

/** Adds a copy of the meal, or removes every saved meal with its name. */
export function toggleSavedMeal(preferences: Preferences, meal: Meal): Preferences {
  const copies = preferences.savedMeals ?? [];
  return { ...preferences, savedMeals: isSavedMeal(preferences, meal) ? copies.filter(copy => savedKey(copy) !== savedKey(meal)) : [...copies, savedMealCopy(meal)] };
}

/** Converts older saved-meal ids into copies. `changed` means the converted preferences should be written back. */
export function migrateSavedMeals(state: TrackerSnapshot): { state: TrackerSnapshot; changed: boolean } {
  const { savedMealIds: ids, ...preferences } = state.preferences;
  if (!ids) return { state, changed: false };
  const copies = [...(preferences.savedMeals ?? [])];
  for (const id of ids) {
    const meal = state.meals.find(entry => entry.id === id);
    if (meal && !copies.some(copy => savedKey(copy) === savedKey(meal))) copies.push(savedMealCopy(meal));
  }
  return { state: { ...state, preferences: { ...preferences, savedMeals: copies } }, changed: true };
}
export type TrackerSnapshot = {
  meals: Meal[];
  goals: Goals;
  waterByDate: Record<string, number>;
  /** Weight, fruit & veg, coffee & tea and sleep, by local date. */
  trackersByDate: Record<string, TrackerDay>;
  preferences: Preferences;
};

export type MealRecord = Omit<Meal, "image"> & { photoKey?: string };

export interface TrackerStore {
  load(): Promise<TrackerSnapshot>;
  saveMeal(meal: Meal): Promise<Meal>;
  deleteMeal(id: string): Promise<void>;
  saveGoals(goals: Goals): Promise<void>;
  saveWater(date: string, glasses: number): Promise<void>;
  /** Saves one day's tracker values; an empty day removes the entry. */
  saveTrackerDay(date: string, day: TrackerDay): Promise<void>;
  savePreferences(preferences: Preferences): Promise<void>;
  saveConfiguration(goals: Goals, preferences: Preferences): Promise<void>;
}

export function emptySnapshot(): TrackerSnapshot {
  return { meals: [], goals: { ...initialGoals }, waterByDate: {}, trackersByDate: {}, preferences: { reminders: false, reminderTimes: { ...defaultReminderTimes }, overview: { ...defaultOverview }, ...normalizeGoalSettings(defaultGoalSettings as unknown as Record<string, unknown>) } };
}

export function validateSnapshot(state: TrackerSnapshot): TrackerSnapshot {
  state.preferences = normalizePreferences(state.preferences);
  if (!state.goals || !Object.values(state.goals).every((value) => Number.isFinite(value) && value > 0) ||
      !["calories", "protein", "carbs", "fat"].every((key) => key in state.goals) ||
      !state.preferences || typeof state.preferences.reminders !== "boolean" ||
      !Object.entries(state.waterByDate).every(([date, glasses]) => /^\d{4}-\d{2}-\d{2}$/.test(date) && Number.isSafeInteger(glasses) && glasses >= 0)) {
    throw new Error("Saved settings could not be read.");
  }
  const trackers: Record<string, TrackerDay> = {};
  for (const [date, saved] of Object.entries(state.trackersByDate ?? {})) {
    const day = withoutRetiredTrackers(saved);
    validateTrackerDay(date, day);
    if (Object.keys(day).length) trackers[date] = day;
  }
  state.trackersByDate = trackers;
  if (!("fiber" in state.goals)) state.goals = Object.assign({ fiber: initialGoals.fiber }, state.goals);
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
