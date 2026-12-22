import { createContext, useContext } from "react";
import type { Goals, Meal, Nutrients, Tab } from "../data";
import type { Preferences } from "../storage/model";
import type { ReminderStatus } from "../reminders";

type TrackerState = {
  meals: Meal[];
  todayMeals: Meal[];
  today: string;
  totals: Nutrients;
  goals: Goals;
  setGoals: (goals: Goals) => Promise<void>;
  water: number;
  changeWater: (amount: number) => void;
  preferences: Preferences;
  reminderStatus: ReminderStatus;
  setPreferences: (preferences: Preferences) => Promise<void>;
  addMeal: (date?: string) => void;
  setDiaryDate: (date: string) => void;
  selectMeal: (meal: Meal) => void;
  navigate: (tab: Tab) => void;
  openGoals: () => void;
  editGoals: boolean;
  notify: (message: string) => void;
};

export const TrackerContext = createContext<TrackerState | null>(null);

export function useTracker() {
  const tracker = useContext(TrackerContext);
  if (!tracker) throw new Error("Tracker screens must render inside AppShell.");
  return tracker;
}
