import { emptySnapshot, mealRecord, normalizePreferences, restoreMeal, validateSnapshot, validateWater } from "./model";
import { validateTrackerDay, type TrackerDay } from "../trackers";
import type { MealRecord, TrackerStore } from "./model";

let opening: Promise<TrackerStore> | undefined;
const photoUrls = new Map<string, string>();

function request<T>(operation: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    operation.onsuccess = () => resolve(operation.result);
    operation.onerror = () => reject(operation.error);
  });
}

function committed(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onabort = () => reject(transaction.error ?? new Error("Local storage could not save the change."));
    transaction.onerror = () => reject(transaction.error);
  });
}

function photoUrl(id: string, photo: Blob) {
  const previous = photoUrls.get(id);
  if (previous) URL.revokeObjectURL(previous);
  const url = URL.createObjectURL(photo);
  photoUrls.set(id, url);
  return url;
}

export function openTrackerStore(): Promise<TrackerStore> {
  if (!opening) {
    opening = (async () => {
      // Version 2 adds the trackers store; existing stores are kept as they are.
      const operation = indexedDB.open("nutribuddy-v2", 2);
      operation.onupgradeneeded = () => {
        const db = operation.result, has = (name: string) => db.objectStoreNames.contains(name);
        if (!has("meals")) db.createObjectStore("meals", { keyPath: "id" });
        if (!has("photos")) db.createObjectStore("photos");
        if (!has("settings")) db.createObjectStore("settings");
        if (!has("hydration")) db.createObjectStore("hydration");
        if (!has("trackers")) db.createObjectStore("trackers");
      };
      const db = await request(operation);
      db.onversionchange = () => { db.close(); opening = undefined; };
      const write = async (store: string, key: string, value: unknown) => {
        const transaction = db.transaction(store, "readwrite");
        const done = committed(transaction);
        transaction.objectStore(store).put(value, key);
        await done;
      };
      const store: TrackerStore = {
        async load() {
          const state = emptySnapshot();
          const transaction = db.transaction(["meals", "photos", "settings", "hydration", "trackers"], "readonly");
          const done = committed(transaction);
          const [records, photos, photoKeys, goals, preferences, water, waterKeys, trackers, trackerKeys] = await Promise.all([
            request(transaction.objectStore("meals").getAll()) as Promise<MealRecord[]>,
            request(transaction.objectStore("photos").getAll()) as Promise<Blob[]>,
            request(transaction.objectStore("photos").getAllKeys()),
            request(transaction.objectStore("settings").get("goals")),
            request(transaction.objectStore("settings").get("preferences")),
            request(transaction.objectStore("hydration").getAll()) as Promise<number[]>,
            request(transaction.objectStore("hydration").getAllKeys()),
            request(transaction.objectStore("trackers").getAll()) as Promise<TrackerDay[]>,
            request(transaction.objectStore("trackers").getAllKeys()),
          ]);
          await done;
          const photoMap = new Map(photoKeys.map((key, index) => [String(key), photos[index]]));
          state.meals = records.map((record) => {
            const photo = record.photoKey ? photoMap.get(record.photoKey) : undefined;
            return restoreMeal(record, photo ? photoUrl(record.id, photo) : undefined);
          }).sort((a, b) => a.loggedAt.localeCompare(b.loggedAt));
          state.goals = goals ?? state.goals;
          state.preferences = preferences ?? state.preferences;
          state.waterByDate = Object.fromEntries(waterKeys.map((key, index) => [String(key), water[index]]));
          state.trackersByDate = Object.fromEntries(trackerKeys.map((key, index) => [String(key), trackers[index]]));
          return validateSnapshot(state);
        },
        async saveMeal(meal) {
          let photo: Blob | undefined;
          const image = meal.image;
          const uri = image && typeof image === "object" && "uri" in image ? image.uri : undefined;
          restoreMeal(mealRecord(meal), uri);
          if (!meal.sampleImage && uri) {
            const response = await fetch(uri);
            if (!response.ok) throw new Error("The meal photo could not be read.");
            photo = await response.blob();
          }
          const record = mealRecord(meal, photo ? meal.id : undefined);
          const transaction = db.transaction(["meals", "photos"], "readwrite");
          const done = committed(transaction);
          transaction.objectStore("meals").put(record);
          if (photo) transaction.objectStore("photos").put(photo, meal.id);
          else transaction.objectStore("photos").delete(meal.id);
          await done;
          if (!photo) {
            const oldUrl = photoUrls.get(meal.id);
            if (oldUrl) URL.revokeObjectURL(oldUrl);
            photoUrls.delete(meal.id);
          }
          return restoreMeal(record, photo ? photoUrl(meal.id, photo) : undefined);
        },
        async deleteMeal(id) {
          const transaction = db.transaction(["meals", "photos"], "readwrite");
          const done = committed(transaction);
          transaction.objectStore("meals").delete(id);
          transaction.objectStore("photos").delete(id);
          await done;
          const url = photoUrls.get(id);
          if (url) URL.revokeObjectURL(url);
          photoUrls.delete(id);
        },
        saveGoals: (goals) => write("settings", "goals", goals),
        async saveConfiguration(goals, preferences) {
          validateSnapshot({ ...emptySnapshot(), goals, preferences });
          const tx = db.transaction('settings', 'readwrite'), done = committed(tx);
          tx.objectStore('settings').put(goals, 'goals');
          tx.objectStore('settings').put(normalizePreferences(preferences), 'preferences');
          await done;
        },
        saveWater: async (date, glasses) => { validateWater(date, glasses); await write("hydration", date, glasses); },
        saveTrackerDay: async (date, day) => {
          validateTrackerDay(date, day);
          if (Object.keys(day).length) { await write("trackers", date, day); return; }
          const transaction = db.transaction("trackers", "readwrite"), done = committed(transaction);
          transaction.objectStore("trackers").delete(date);
          await done;
        },
        savePreferences: async (preferences) => { await write("settings", "preferences", normalizePreferences(preferences)); },
      };
      return store;
    })().catch((error) => {
      opening = undefined;
      throw error;
    });
  }
  return opening;
}
