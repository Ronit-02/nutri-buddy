import { useCallback, useEffect, useRef, useState } from "react";
import { AppState } from "react-native";
import type { Goals, Meal } from "../data";
import { localDate } from "../dates";
import { emptySnapshot, normalizePreferences } from "./model";
import { syncMealReminders } from "../services/reminders";
import type { ReminderStatus } from "../reminders";
import type { Preferences, TrackerSnapshot, TrackerStore } from "./model";
import { openTrackerStore } from "./tracker-store";

export function useTrackerStorage() {
  const [state, setState] = useState(emptySnapshot);
  const current = useRef(state);
  const [ready, setReady] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [today, setToday] = useState(localDate);
  const [reminderStatus, setReminderStatus] = useState<ReminderStatus>("checking");
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const acceptSnapshot = useCallback((snapshot: TrackerSnapshot) => {
    current.current = snapshot;
    setState(snapshot);
    setReady(true);
  }, []);
  useEffect(() => {
    let active = true;
    void openTrackerStore().then((store) => store.load()).then((snapshot) => {
      if (active) acceptSnapshot(snapshot);
    }).catch(() => { if (active) setLoadError(true); });
    return () => { active = false; };
  }, [acceptSnapshot]);
  useEffect(() => {
    const timer = setInterval(() => setToday(localDate()), 30000);
    return () => clearInterval(timer);
  }, []);

  function update(next: TrackerSnapshot) {
    current.current = next;
    setState(next);
  }
  const write = useCallback(function write<T>(task: (store: TrackerStore) => Promise<T>): Promise<T> {
    const result = queue.current.then(async () => task(await openTrackerStore()));
    queue.current = result.catch(() => undefined);
    return result;
  }, []);
  useEffect(() => {
    if (!ready) return;
    const refresh = () => { void write(async () => {
      try { setReminderStatus(await syncMealReminders(current.current.preferences)); }
      catch { setReminderStatus("error"); }
    }).catch(() => setReminderStatus("error")); };
    refresh();
    const subscription = AppState.addEventListener("change", state => { if (state === "active") refresh(); });
    return () => subscription.remove();
  }, [ready, write]);
  return {
    ...state, ready, loadError, reminderStatus,
    retryLoad: async () => {
      setLoadError(false);
      try { acceptSnapshot(await (await openTrackerStore()).load()); }
      catch { setLoadError(true); }
    }, today,
    saveMeal: (meal: Meal) => write(async (store) => {
      const saved = await store.saveMeal(meal);
      update({ ...current.current, meals: [...current.current.meals.filter((item) => item.id !== saved.id), saved] });
      return saved;
    }),
    deleteMeal: (id: string) => write(async (store) => {
      await store.deleteMeal(id);
      update({ ...current.current, meals: current.current.meals.filter((meal) => meal.id !== id) });
    }),
    saveGoals: (goals: Goals) => write(async (store) => {
      await store.saveGoals(goals);
      update({ ...current.current, goals });
    }),
    changeWater: (amount: number) => write(async (store) => {
      const date = localDate();
      const glasses = Math.max(0, (current.current.waterByDate[date] ?? 0) + amount);
      await store.saveWater(date, glasses);
      update({ ...current.current, waterByDate: { ...current.current.waterByDate, [date]: glasses } });
      setToday(date);
    }),
    savePreferences: (preferences: Preferences) => write(async (store) => {
      const next = normalizePreferences(preferences), previous = current.current.preferences;
      const changed = next.reminders !== previous.reminders || JSON.stringify(next.reminderTimes) !== JSON.stringify(previous.reminderTimes);
      let status = reminderStatus;
      if (changed) {
        try { status = await syncMealReminders(next, next.reminders && !previous.reminders); }
        catch {
          try { await syncMealReminders(previous); } catch { /* Startup/foreground reconciliation retries the saved settings. */ }
          setReminderStatus("error"); throw new Error("Reminders couldn’t be updated. Please try again.");
        }
        setReminderStatus(status);
        if (status === "blocked" && next.reminders) throw new Error("Allow notifications in your phone’s Settings, then enable reminders again.");
      }
      try { await store.savePreferences(next); }
      catch {
        if (changed) {
          try { setReminderStatus(await syncMealReminders(previous)); } catch { setReminderStatus("error"); }
        }
        throw new Error("Preferences couldn’t be saved. Please try again.");
      }
      update({ ...current.current, preferences: next });
    }),
  };
}
