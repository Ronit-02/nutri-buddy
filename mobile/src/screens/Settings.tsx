import React, { useState } from "react";
import { Linking, Platform, StyleSheet, Text, View } from "react-native";
import { reloadAppAsync } from "expo";
import appConfig from "../../app.json";
import { card, colors as c, fonts as f, themeName, themes, type ThemeName } from "../theme";
import { saveThemePreference } from "../themePreference";
import { metricLabels, metricUnit } from "../goals";
import { MotionPressable as Pressable } from "../components/Motion";
import { DashboardEditor } from "../components/DashboardEditor";
import { ReminderEditor } from "../components/ReminderEditor";
import { useDialogs } from "../components/DialogHost";
import { AppIcon, type IconName } from "../components/AppIcon";
import { Toggle, d } from "../components/DesignSystem";
import { sendTestReminder } from "../services/reminders";
import { useTracker } from "../context/TrackerContext";
import { formatAmount, formatClock } from "../format";

/** Settings, opened from Profile: grouped cards of one-line rows, each with an icon tile and, at most, a short value. */
export function Settings() {
 const { goals, preferences, reminderStatus, setPreferences, notify, loadSampleData, clearSampleData } = useTracker();
 const [editor, setEditor] = useState(false), [saving, setSaving] = useState(false);
 const { showDialog, closeDialog } = useDialogs();
 // Styles are built at startup, so a new theme is saved on the device and the app restarts in it.
 const applyTheme = (name: ThemeName) => {
  closeDialog();
  if (name === themeName) return;
  try { saveThemePreference(name); } catch { notify("The theme could not be saved. Try again."); return; }
  void reloadAppAsync("Theme changed").catch(() => notify("Theme saved. Close and reopen the app to see it."));
 };
 const chooseTheme = () => showDialog({ title: "Theme", description: "The app restarts in the theme you choose.", initialFocusLabel: themes.find(theme => theme.name === themeName)?.title,
  content: <View accessibilityRole="radiogroup" accessibilityLabel="Theme" style={{ gap: 8 }}>{themes.map(theme => { const selected = theme.name === themeName; return <Pressable key={theme.name} accessibilityRole="radio" accessibilityLabel={theme.title} accessibilityHint={theme.description} accessibilityState={{ checked: selected }} onPress={() => applyTheme(theme.name)} style={[s.option, selected && s.optionSelected]}>
   <View style={s.text}><Text style={s.optionTitle}>{theme.title}</Text><Text style={s.note}>{theme.description}</Text></View>
   {selected && <AppIcon name="check" size={18} color={c.ink} />}
  </Pressable>; })}</View> });

 const saveReminders = async (reminders: boolean) => { if (saving) return; setSaving(true); try { await setPreferences({ ...preferences, reminders }); } catch (error) { notify(error instanceof Error ? error.message : "Preferences could not be saved. Try again."); } finally { setSaving(false); } };
 const editTimes = () => showDialog({ title: "Reminder times", description: "Set a daily time for each meal.", content: <ReminderEditor preferences={preferences} onSave={setPreferences} /> });
 const about = () => showDialog({ title: "About your meal log", content: <View style={{ gap: 16 }}><Text style={d.body}>Meals and photos stay on this device. Clearing app data or uninstalling can remove your diary. Cross-device sync and cloud backup are not enabled.</Text><Text style={d.body}>Photo analysis sends only the photo you choose to the configured analysis service and Google Gemini. Free-tier submissions may be used to improve Google products. Estimates remain editable before saving.</Text><Text style={d.body}>Manual entries and saved nutrition can be edited and reused without photo analysis.</Text><Text style={d.small}>Timezone: {Intl.DateTimeFormat().resolvedOptions().timeZone}</Text></View> });
 const reminderCopy = reminderStatus === "blocked" ? "Notifications are blocked in phone settings" : reminderStatus === "error" ? "Could not update reminders. Try again." : "Checking reminder settings\u2026";
 const showReminderNote = reminderStatus === "blocked" || reminderStatus === "error" || reminderStatus === "checking";
 const primary = preferences.primaryGoal;

 type Row = { icon: IconName; title: string; value?: string; onPress?: () => void; control?: React.ReactNode; note?: string };
 const group = (label: string, rows: (Row | false)[]) => { const shown = rows.filter((row): row is Row => Boolean(row)); return <View key={label}>
  <Text style={s.label}>{label}</Text>
  <View style={s.group}>{shown.map((row, index) => {
   const body = <><View style={s.tile}><AppIcon name={row.icon} size={18} color={c.ink} /></View>
    <View style={s.text}><Text style={s.title}>{row.title}</Text>{Boolean(row.note) && <Text style={s.note}>{row.note}</Text>}</View>
    {Boolean(row.value) && <Text numberOfLines={1} style={s.value}>{row.value}</Text>}
    {row.control ?? (row.onPress ? <AppIcon name="right" size={16} color={c.muted} /> : null)}</>;
   return <View key={row.title}>{index > 0 && <View style={s.divider} />}
    {row.onPress ? <Pressable accessibilityRole="button" accessibilityLabel={row.title} onPress={row.onPress} style={({ pressed }) => [s.row, pressed && { backgroundColor: c.subtle }]}>{body}</Pressable> : <View style={s.row}>{body}</View>}
   </View>;
  })}</View>
 </View>; };

 return <View>
  {group("Goals", [{ icon: "target", title: "Goals & Home", value: primary ? metricLabels[primary] + " " + formatAmount(goals[primary]) + " " + metricUnit(primary) : "", onPress: () => setEditor(true) }])}
  {group("Reminders", [
   { icon: "bell", title: "Meal reminders", note: showReminderNote ? reminderCopy : "", control: <Toggle label="Meal reminder preference" value={preferences.reminders} disabled={saving} onChange={value => { void saveReminders(value); }} /> },
   { icon: "clock", title: "Reminder times", value: [preferences.reminderTimes.breakfast, preferences.reminderTimes.lunch, preferences.reminderTimes.dinner].map(time => formatClock(time).replace(":00", "")).join(", "), onPress: editTimes },
   Platform.OS !== "web" && preferences.reminders && { icon: "bell", title: "Send test reminder", onPress: () => { if (saving) return; setSaving(true); void sendTestReminder().then(() => notify("Test reminder scheduled for five seconds from now.")).catch(error => notify(error instanceof Error ? error.message : "Could not schedule test reminder.")).finally(() => setSaving(false)); } },
   Platform.OS !== "web" && (reminderStatus === "blocked" || reminderStatus === "error") && { icon: "bell", title: "Open notification settings", onPress: () => { void Linking.openSettings().catch(() => notify("Open your phone settings to allow notifications.")); } },
  ])}
  {group("General", [{ icon: "layout", title: "Theme", value: themes.find(theme => theme.name === themeName)?.title, onPress: chooseTheme }, { icon: "ruler", title: "Units", value: "g, ml" }, { icon: "info", title: "About your meal log", onPress: about }])}
  {__DEV__ && loadSampleData && clearSampleData && group("Developer", [
   { icon: "book", title: "Load sample data", onPress: () => { void loadSampleData().then(count => notify(count + " sample meals added.")).catch(() => notify("Sample data could not be added.")); } },
   { icon: "close", title: "Remove sample data", onPress: () => { void clearSampleData().then(count => notify(count + " sample meals removed.")).catch(() => notify("Sample data could not be removed.")); } },
  ])}
  <Text style={s.version}>{"Nutri Buddy " + appConfig.expo.version}</Text>
  {editor && <DashboardEditor initialPanel="edit" onClose={() => setEditor(false)} />}
 </View>;
}
const s = StyleSheet.create({
 label: { fontFamily: f.medium, fontSize: 13, lineHeight: 18, color: c.secondary, marginTop: 22, marginBottom: 8, marginLeft: 4 },
 group: { borderRadius: 18, backgroundColor: c.paper, overflow: "hidden", ...card },
 row: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 56, paddingVertical: 8, paddingHorizontal: 14 },
 tile: { width: 32, height: 32, borderRadius: 9, backgroundColor: c.accentSoft, alignItems: "center", justifyContent: "center" },
 text: { flex: 1, minWidth: 0 },
 title: { fontFamily: f.regular, fontSize: 15, lineHeight: 21, color: c.ink },
 note: { fontFamily: f.regular, fontSize: 12, lineHeight: 16, marginTop: 1, color: c.secondary },
 value: { maxWidth: "45%", fontFamily: f.regular, fontSize: 13, lineHeight: 18, color: c.secondary },
 divider: { height: 1, backgroundColor: c.line, marginLeft: 58 },
 option: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 64, paddingVertical: 10, paddingHorizontal: 14, borderRadius: 14, backgroundColor: c.subtle },
 optionSelected: { backgroundColor: c.accentSoft },
 optionTitle: { fontFamily: f.semibold, fontSize: 15, lineHeight: 21, color: c.ink },
 version: { fontFamily: f.regular, fontSize: 12, lineHeight: 16, color: c.muted, textAlign: "center", marginTop: 28 },
});
