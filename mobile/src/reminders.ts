export const reminderMeals = ["breakfast", "lunch", "dinner"] as const;
export type ReminderMeal = typeof reminderMeals[number];
export type ReminderTimes = Record<ReminderMeal, string>;
export const defaultReminderTimes: ReminderTimes = { breakfast: "08:00", lunch: "13:00", dinner: "20:00" };
export type ReminderStatus = "checking" | "off" | "scheduled" | "blocked" | "unsupported" | "error";
export const reminderPrefix = "nutribuddy-meal-v1-";
export type ReminderRequest = { id: string; meal: ReminderMeal; time: string; hour: number; minute: number };
export type ReminderSettings = { reminders: boolean; reminderTimes: ReminderTimes };

export function normalizeReminderTimes(value: unknown): ReminderTimes {
  if (value === undefined) return { ...defaultReminderTimes };
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Saved reminder times could not be read.");
  const times = value as ReminderTimes;
  if (!reminderMeals.every(meal => typeof times[meal] === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(times[meal])) || new Set(reminderMeals.map(meal => times[meal])).size !== 3) throw new Error("Use three different reminder times in HH:mm (24-hour) format.");
  return Object.fromEntries(reminderMeals.map(meal => [meal, times[meal]])) as ReminderTimes;
}

export function reminderRequests(settings: ReminderSettings, clockZone = ""): ReminderRequest[] {
  const times = normalizeReminderTimes(settings.reminderTimes);
  return settings.reminders ? reminderMeals.map(meal => {
    const [hour, minute] = times[meal].split(":").map(Number);
    return { id: `${reminderPrefix}${meal}-${times[meal].replace(":", "")}${clockZone ? `-${clockZone.replace(/[^a-zA-Z0-9_-]/g, "_")}` : ""}`, meal, time: times[meal], hour, minute };
  }) : [];
}

export interface ReminderAdapter {
  permission(request: boolean): Promise<boolean>;
  list(): Promise<string[]>;
  schedule(request: ReminderRequest): Promise<void>;
  cancel(id: string): Promise<void>;
}

// Only manages this app's meal reminders. A partial schedule is rolled back and retried on next reconciliation.
export async function reconcileReminders(adapter: ReminderAdapter, settings: ReminderSettings, requestPermission = false, clockZone = ""): Promise<ReminderStatus> {
  const desired = reminderRequests(settings, clockZone);
  const existing = (await adapter.list()).filter(id => id.startsWith(reminderPrefix));
  if (!settings.reminders) {
    await Promise.all(existing.map(id => adapter.cancel(id)));
    return "off";
  }
  if (!await adapter.permission(requestPermission)) {
    await Promise.all(existing.map(id => adapter.cancel(id)));
    return "blocked";
  }
  const added: string[] = [];
  try {
    for (const request of desired) if (!existing.includes(request.id)) {
      await adapter.schedule(request); added.push(request.id);
    }
    const wanted = new Set(desired.map(request => request.id));
    for (const id of existing) if (!wanted.has(id)) await adapter.cancel(id);
    return "scheduled";
  } catch (error) {
    await Promise.all(added.map(id => adapter.cancel(id).catch(() => undefined)));
    throw error;
  }
}
