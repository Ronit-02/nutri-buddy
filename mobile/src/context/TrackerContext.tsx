import { createContext, useContext } from "react";
import type { Goals, Meal, Nutrients, Tab } from "../data";
import type { Preferences } from "../storage/model";
import type { ReminderStatus } from "../reminders";
import type { MealType } from "../mealtime";
import type { ExtraTracker, TrackerDay } from "../trackers";

type TrackerState = {
  meals: Meal[];
  todayMeals: Meal[];
  today: string;
  totals: Nutrients;
  goals: Goals;
  setGoals: (goals: Goals) => Promise<void>;
  water: number;
  changeWater: (amount: number) => void;
  trackersByDate: Record<string, TrackerDay>;
  setTracker: (id: ExtraTracker, value: number | null) => Promise<void>;
  preferences: Preferences;
  reminderStatus: ReminderStatus;
  setPreferences: (preferences: Preferences) => Promise<void>;
  setConfiguration: (goals: Goals, preferences: Preferences) => Promise<void>;
  addMeal: (date?: string, category?: MealType) => void;
  setDiaryDate: (date: string) => void;
  diaryDate: string;
  progressPeriod: "week" | "month";
  setProgressPeriod: (period: "week" | "month") => void;
  selectMeal: (meal: Meal) => void;
  navigate: (tab: Tab) => void;
  /** Settings is a page inside Profile, not a tab. */
  openSettings: () => void;
  openGoals: () => void;
  openTargets: () => void;
  editGoals: boolean;
  notify: (message: string) => void;
  scrollToTop: () => void;
  // Development builds only: add or remove the sample diary.
  loadSampleData?: () => Promise<number>;
  clearSampleData?: () => Promise<number>;
};

export const TrackerContext = createContext<TrackerState | null>(null);

export function useTracker() {
  const tracker = useContext(TrackerContext);
  if (!tracker) throw new Error("Tracker screens must render inside AppShell.");
  return tracker;
}
