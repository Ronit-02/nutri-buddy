# Phone testing for reminders and the expanded diary

Use a compatible Expo Go version for this SDK 58 project and start the app with `npm start` on the same Wi-Fi. [Expo's SDK 58 documentation](https://docs.expo.dev/versions/v58.0.0/sdk/notifications/) supports local notifications in Expo Go. Repeat notification checks in an installed development build before release. An existing development build created before `expo-notifications` was added needs rebuilding to include the native module and config plugin. No push token, FCM/APNs key or backend is used for these local reminders.

## Reminders

1. Open Profile. On a new install reminders should be off. Opening the app or Profile must not trigger a permission prompt.
2. Choose **Edit reminder times**. Defaults are Breakfast 08:00, Lunch 13:00, Dinner 20:00. Test cancellation, invalid input such as 25:00, and duplicate times. Save three different times.
3. Turn on **Meal reminders** and allow notifications when asked. Confirm the status says daily reminders are scheduled. Deny permission on a fresh install/device as a separate check: the app should explain that permission is blocked and offer phone settings.
4. Tap **Send test reminder**, then return to the home screen. A silent test should arrive after about five seconds. Tap it and confirm the diary opens. Also test tapping after closing the app normally. A force-stopped Android app may not receive notifications until reopened.
5. Set one daily time a few minutes ahead, save it and leave the app. Verify one reminder arrives. Reopen repeatedly and verify it does not create duplicate reminders. Change the time and verify the former time no longer delivers.
6. Turn reminders off and verify future daily notifications stop. Denying/revoking notification permission must not prevent turning reminders off.
7. Close/reopen the app: times and enabled preference should persist. Revoke notification permission in system settings and return to the app: the status should show it is blocked without another unsolicited prompt. Allow it in settings, return and verify scheduling recovers.
8. Check one reminder across a device reboot and one after changing timezone. Daily times use the phone's local clock. Reopen after changing device settings and check the displayed status.

Android uses best-effort delivery. Battery saving, manufacturer settings, notification-channel controls, Focus/Do Not Disturb and system permissions can delay or hide alerts. The app does not request exact-alarm privileges. Test on the devices you intend to support. The browser only saves preferences and displays that delivery happens in the phone app.

## Food and diary checks

- With the computer/backend disconnected, use **Add a meal → Log manually → Add food → Search foods**. Search `rajma`, `besan`, `phulka`, `dahi` and `moong`. Check the raw/cooked/commercial notes before selecting. Save a portion and reopen it offline; source information should remain.
- Log a manual meal without a photo. Leave fiber empty and verify saved details say Unavailable. Enter an explicit zero in a different meal and verify it remains a real zero.
- Save an incomplete manual draft, close the app normally and resume it. Missing fields should remain blank and the draft should stay out of calorie totals.
- Edit a completed meal and then cancel. Reopen it to confirm its original values remain. Save another edit that changes both portion and date; the same entry should move to that date without a duplicate, with affected totals and streaks updated.
- Use **Log meal again**, change its portion and save. The original meal and its photo should remain unchanged. Repeat with an AI-origin meal and check that it retains its AI label.
- Take a real photo and test allowing, denying and permanently denying camera access. Save, close/reopen and inspect the photo. Delete the meal and verify it stays deleted after reopening.

Record device model, Android/iOS version, Expo Go/development-build version, permission choice, battery/Focus settings, intended notification time, actual delivery time and any unexpected behavior. These checks verify phone behavior; nutrition benchmarking is documented separately in [NUTRITION_EVALUATION.md](NUTRITION_EVALUATION.md).
