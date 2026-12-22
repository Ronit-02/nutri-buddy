import * as Notifications from "expo-notifications";
import { AndroidImportance, IosAuthorizationStatus } from "expo-notifications";
import { Platform } from "react-native";
import { reconcileReminders } from "../reminders";
import type { ReminderAdapter, ReminderSettings, ReminderStatus } from "../reminders";

const channelId = "meal-reminders";
Notifications.setNotificationHandler({ handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }) });
async function permission(request: boolean) {
  if (Platform.OS === "android") await Notifications.setNotificationChannelAsync(channelId, { name: "Meal reminders", importance: AndroidImportance.DEFAULT, sound: null });
  let status = await Notifications.getPermissionsAsync();
  const allowed = () => status.ios ? [IosAuthorizationStatus.AUTHORIZED, IosAuthorizationStatus.PROVISIONAL, IosAuthorizationStatus.EPHEMERAL].includes(status.ios.status) : status.granted;
  if (!allowed() && request && status.canAskAgain) status = await Notifications.requestPermissionsAsync({ ios: { allowAlert: true, allowSound: false, allowBadge: false } });
  return allowed();
}
const adapter: ReminderAdapter = {
  permission,
  list: async () => (await Notifications.getAllScheduledNotificationsAsync()).map(item => item.identifier),
  schedule: async request => {
    await Notifications.scheduleNotificationAsync({ identifier: request.id,
      content: { title: "Nutri Buddy", body: `A moment to log your ${request.meal}.`, sound: false, data: { kind: "meal-reminder", meal: request.meal } },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DAILY, hour: request.hour, minute: request.minute, channelId, delivery: "bestEffort" },
    });
  },
  cancel: id => Notifications.cancelScheduledNotificationAsync(id),
};
export const syncMealReminders = (settings: ReminderSettings, requestPermission = false): Promise<ReminderStatus> => reconcileReminders(adapter, settings, requestPermission, `${Intl.DateTimeFormat().resolvedOptions().timeZone ?? "local"}-${new Date().getTimezoneOffset()}`);
export async function sendTestReminder() {
  if (!await permission(true)) throw new Error("Notifications are blocked. Allow them in your phone’s Settings, then try again.");
  await Notifications.scheduleNotificationAsync({ identifier: "nutribuddy-test-reminder-v1",
    content: { title: "Nutri Buddy", body: "Your meal reminders are ready. Tap to open your diary.", sound: false, data: { kind: "meal-reminder" } },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds: 5, channelId },
  });
}
export function listenForReminderTaps(onTap: () => void) {
  let active = true;
  const handle = (response: Notifications.NotificationResponse | null) => {
    if (active && response?.notification.request.content.data?.kind === "meal-reminder") {
      onTap(); void Notifications.clearLastNotificationResponseAsync().catch(() => undefined);
    }
  };
  const subscription = Notifications.addNotificationResponseReceivedListener(handle);
  void Notifications.getLastNotificationResponseAsync().then(handle).catch(() => undefined);
  return () => { active = false; subscription.remove(); };
}
