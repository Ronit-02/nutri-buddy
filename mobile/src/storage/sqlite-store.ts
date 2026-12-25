import type { Goals } from "../data";
import { emptySnapshot, mealRecord, normalizePreferences, restoreMeal, validateSnapshot, validateWater } from "./model";
import { validateTrackerDay } from "../trackers";
import type { MealRecord, Preferences, TrackerStore } from "./model";

// Kept independent of native modules so the SQL can also be tested against SQLite on disk.
export interface Database {
  execAsync(sql: string): Promise<void>;
  runAsync(sql: string, ...params: (string | number | null)[]): Promise<unknown>;
  getAllAsync<T>(sql: string, ...params: (string | number | null)[]): Promise<T[]>;
  getFirstAsync<T>(sql: string, ...params: (string | number | null)[]): Promise<T | null>;
}

export interface PhotoStorage {
  save(id: string, uri: string): Promise<string>;
  uri(key: string): string;
  remove(key: string): Promise<void>;
  cleanup(used: Set<string>): Promise<void>;
}

export async function createSqliteStore(db: Database, photos: PhotoStorage): Promise<TrackerStore> {
  await db.execAsync("PRAGMA journal_mode = WAL;");
  const version = (await db.getFirstAsync<{ user_version: number }>("PRAGMA user_version"))!.user_version;
  if (version > 3) throw new Error("This database needs a newer version of Nutri Buddy.");
  if (version < 1) {
    try {
      await db.execAsync(`BEGIN IMMEDIATE;
        CREATE TABLE meals (id TEXT PRIMARY KEY NOT NULL, local_date TEXT NOT NULL, logged_at TEXT NOT NULL, record TEXT NOT NULL);
        CREATE INDEX meals_by_date ON meals(local_date, logged_at);
        CREATE TABLE settings (key TEXT PRIMARY KEY NOT NULL, value TEXT NOT NULL);
        CREATE TABLE hydration (local_date TEXT PRIMARY KEY NOT NULL, glasses INTEGER NOT NULL CHECK(glasses >= 0));
        CREATE TABLE trackers (local_date TEXT PRIMARY KEY NOT NULL, data TEXT NOT NULL);
        PRAGMA user_version = 3;
        COMMIT;`);
    } catch (error) {
      await db.execAsync("ROLLBACK;").catch(() => undefined);
      throw error;
    }
  }
  if (version === 1) {
    try {
      await db.execAsync(`BEGIN IMMEDIATE;
        CREATE TABLE hydration_v2 (local_date TEXT PRIMARY KEY NOT NULL, glasses INTEGER NOT NULL CHECK(glasses >= 0));
        INSERT INTO hydration_v2(local_date, glasses) SELECT local_date, glasses FROM hydration;
        DROP TABLE hydration;
        ALTER TABLE hydration_v2 RENAME TO hydration;
        PRAGMA user_version = 2;
        COMMIT;`);
    } catch (error) {
      await db.execAsync("ROLLBACK;").catch(() => undefined);
      throw error;
    }
  }
  // Version 3 adds daily trackers (weight, fruit & veg, coffee & tea, sleep) as one JSON row per date.
  if (version === 1 || version === 2) {
    try {
      await db.execAsync(`BEGIN IMMEDIATE;
        CREATE TABLE IF NOT EXISTS trackers (local_date TEXT PRIMARY KEY NOT NULL, data TEXT NOT NULL);
        PRAGMA user_version = 3;
        COMMIT;`);
    } catch (error) {
      await db.execAsync("ROLLBACK;").catch(() => undefined);
      throw error;
    }
  }
  const setting = async (key: string, value: unknown) => {
    await db.runAsync("INSERT INTO settings(key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value", key, JSON.stringify(value));
  };
  return {
    async load() {
      const state = emptySnapshot();
      const rows = await db.getAllAsync<{ record: string }>("SELECT record FROM meals ORDER BY logged_at");
      const records = rows.map((row) => JSON.parse(row.record) as MealRecord);
      state.meals = records.map((record) => restoreMeal(record, record.photoKey ? photos.uri(record.photoKey) : undefined));
      const settings = await db.getAllAsync<{ key: string; value: string }>("SELECT key, value FROM settings");
      for (const row of settings) {
        if (row.key === "goals") state.goals = JSON.parse(row.value);
        if (row.key === "preferences") state.preferences = JSON.parse(row.value);
      }
      const water = await db.getAllAsync<{ local_date: string; glasses: number }>("SELECT local_date, glasses FROM hydration");
      state.waterByDate = Object.fromEntries(water.map((row) => [row.local_date, row.glasses]));
      const trackers = await db.getAllAsync<{ local_date: string; data: string }>("SELECT local_date, data FROM trackers");
      state.trackersByDate = Object.fromEntries(trackers.map((row) => [row.local_date, JSON.parse(row.data)]));
      validateSnapshot(state);
      // Retries at startup also remove photos left behind by an interrupted save/delete.
      await photos.cleanup(new Set(records.flatMap((record) => record.photoKey ? [record.photoKey] : []))).catch(() => undefined);
      return state;
    },
    async saveMeal(meal) {
      const image = meal.image;
      const uri = image && typeof image === "object" && "uri" in image ? image.uri : undefined;
      restoreMeal(mealRecord(meal), uri);
      const previous = await db.getFirstAsync<{ record: string }>("SELECT record FROM meals WHERE id = ?", meal.id);
      const previousPhoto = previous ? (JSON.parse(previous.record) as MealRecord).photoKey : undefined;
      let key: string | undefined;
      if (!meal.sampleImage && uri) {
        key = await photos.save(meal.id, uri);
      }
      const record = mealRecord(meal, key);
      try {
        await db.runAsync("INSERT INTO meals(id, local_date, logged_at, record) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET local_date = excluded.local_date, logged_at = excluded.logged_at, record = excluded.record",
          meal.id, meal.localDate, meal.loggedAt, JSON.stringify(record));
      } catch (error) {
        if (key) await photos.remove(key).catch(() => undefined);
        throw error;
      }
      if (previousPhoto && previousPhoto !== key) await photos.remove(previousPhoto).catch(() => undefined);
      return restoreMeal(record, key ? photos.uri(key) : undefined);
    },
    async deleteMeal(id) {
      const row = await db.getFirstAsync<{ record: string }>("SELECT record FROM meals WHERE id = ?", id);
      const record: MealRecord | undefined = row ? JSON.parse(row.record) : undefined;
      await db.runAsync("DELETE FROM meals WHERE id = ?", id);
      if (record?.photoKey) await photos.remove(record.photoKey).catch(() => undefined);
    },
    saveGoals: (goals: Goals) => setting("goals", goals),
    async saveConfiguration(goals, preferences) {
      validateSnapshot({ ...emptySnapshot(), goals, preferences });
      await db.execAsync('BEGIN IMMEDIATE;');
      try { await setting('goals', goals); await setting('preferences', normalizePreferences(preferences)); await db.execAsync('COMMIT;'); }
      catch (error) { await db.execAsync('ROLLBACK;').catch(() => undefined); throw error; }
    },
    async saveTrackerDay(date, day) {
      validateTrackerDay(date, day);
      if (Object.keys(day).length) await db.runAsync("INSERT INTO trackers(local_date, data) VALUES (?, ?) ON CONFLICT(local_date) DO UPDATE SET data = excluded.data", date, JSON.stringify(day));
      else await db.runAsync("DELETE FROM trackers WHERE local_date = ?", date);
    },
    async saveWater(date, glasses) {
      validateWater(date, glasses);
      await db.runAsync("INSERT INTO hydration(local_date, glasses) VALUES (?, ?) ON CONFLICT(local_date) DO UPDATE SET glasses = excluded.glasses", date, glasses);
    },
    savePreferences: async (preferences: Preferences) => { await setting("preferences", normalizePreferences(preferences)); },
  };
}
