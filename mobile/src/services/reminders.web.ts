import type { ReminderSettings, ReminderStatus } from "../reminders";
export async function syncMealReminders(_settings: ReminderSettings, _requestPermission = false): Promise<ReminderStatus> { return "unsupported"; }
export async function sendTestReminder(): Promise<void> { throw new Error("Test reminders are available in the Android and iPhone app."); }
export function listenForReminderTaps(_onTap: () => void) { return () => {}; }
