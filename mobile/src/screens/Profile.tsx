import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Pressable,
  Linking,
  Platform,
  StyleSheet,
  Switch,
  Text,
  View,
} from "react-native";
import { colors as c, fonts as f } from "../theme";
import { Goals } from "../data";
import type { OverviewPreferences, Preferences } from "../storage/model";
import { Card, typography as t } from "../components/UI";
import { GoalEditor } from "../components/GoalEditor";
import { useDialogs } from "../components/DialogHost";
import { PageHeading } from "../components/PageHeading";
import { UserRound } from "lucide-react-native";
import type { ReminderStatus } from "../reminders";
import { sendTestReminder } from "../services/reminders";
import { ReminderEditor } from "../components/ReminderEditor";

export function Profile({
  goals,
  setGoals,
  preferences,
  reminderStatus,
  setPreferences,
  notify,
  editingInitially = false,
}: {
  goals: Goals;
  setGoals: (goals: Goals) => Promise<void>;
  preferences: Preferences;
  reminderStatus: ReminderStatus;
  setPreferences: (preferences: Preferences) => Promise<void>;
  notify: (message: string) => void;
  editingInitially?: boolean;
}) {
  const [savingPreference, setSavingPreference] = useState(false);
  const savePreference = async (next: Preferences) => {
    setSavingPreference(true);
    try { await setPreferences(next); }
    catch (error) { notify(error instanceof Error ? error.message : "Preference could not be saved. Please try again."); }
    finally { setSavingPreference(false); }
  };
  const { showDialog } = useDialogs();
  const initiallyOpened = useRef(false);
  const editGoals = useCallback(() => {
    showDialog({ title: "Daily targets", description: "Set your own calorie and macro targets.", initialFocusLabel: "calories goal",
      content: <GoalEditor goals={goals} onSave={setGoals} onSaved={() => notify("Daily goals saved.")} /> });
  }, [goals, notify, setGoals, showDialog]);
  useEffect(() => { if (editingInitially && !initiallyOpened.current) { initiallyOpened.current = true; editGoals(); } }, [editingInitially, editGoals]);
  return (
    <View style={{ gap: 22 }}>
      <PageHeading title="Profile & goals" eyebrow="Make it your own" subtitle="Your targets and preferences." />
      <Card style={{ flexDirection: "row", alignItems: "center", gap: 15, backgroundColor: c.accentSoft }}>
        <View style={s.avatar}><UserRound size={21} color={c.accent} /></View>
        <View style={{ gap: 5 }}>
          <Text style={t.heading}>Make it your own</Text>
          <Text style={t.small}>Keep your daily targets in one place.</Text>
        </View>
      </Card>
      <Card style={{ gap: 14 }}>
        <View style={s.between}>
          <Text style={t.heading}>Daily targets</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Edit goals" onPress={editGoals} style={{ minHeight: 44, justifyContent: "center" }}><Text style={s.editText}>Edit goals</Text></Pressable>
        </View>
        <Text style={t.small}>Set your own calorie and macro targets.</Text>
        {(["calories", "protein", "carbs", "fat"] as const).map((key) => (
          <View key={key} style={s.settingRow}>
            <Text style={s.settingLabel}>
              {key === "calories"
                ? "Energy"
                : key === "carbs"
                  ? "Carbohydrates"
                  : key === "fat"
                    ? "Fat"
                    : "Protein"}
            </Text>
            <Text style={s.settingValue}>{goals[key].toLocaleString()} {key === "calories" ? "kcal" : "g"}</Text>
          </View>
        ))}
      </Card>
      <Card style={{ gap: 8 }}>
        <Text style={t.heading}>Overview</Text>
        <Text style={t.small}>Choose what appears on your home screen.</Text>
        {([
          ["week", "Week & streak"],
          ["energy", "Daily energy"],
          ["nutrients", "Nutrients"],
          ["hydration", "Hydration"],
          ["latestMeal", "Latest meal"],
        ] as [keyof OverviewPreferences, string][]).map(([key, label]) => <View key={key} style={s.settingRow}>
          <Text style={[s.settingLabel, { flex: 1 }]}>{label}</Text>
          <Switch accessibilityLabel={`Show ${label.toLowerCase()} on overview`} value={preferences.overview[key]} disabled={savingPreference} onValueChange={value => { void savePreference({ ...preferences, overview: { ...preferences.overview, [key]: value } }); }} trackColor={{ false: "#DDE5E0", true: "#B4CEBE" }} thumbColor={preferences.overview[key] ? c.accent : "#98A79D"} />
        </View>)}
        <Text style={s.note}>Meals awaiting nutrition will still show a Review prompt.</Text>
      </Card>
      <Card style={{ gap: 16 }}>
        <Text style={t.heading}>Preferences</Text>
        <View style={s.settingRow}>
          <View style={{ flex: 1, gap: 5 }}>
            <Text style={s.settingLabel}>Meal reminders</Text>
            <Text style={t.small}>{reminderStatus === "unsupported" ? "Times saved here · Delivery in the phone app" : reminderStatus === "scheduled" ? "Daily reminders scheduled on this phone" : reminderStatus === "blocked" ? "Notifications blocked in phone settings" : reminderStatus === "error" ? "Couldn’t update reminders · Try again" : reminderStatus === "checking" ? "Checking reminder settings…" : "Daily reminders are off"}</Text>
          </View>
          <Switch
            accessibilityLabel="Meal reminder preference"
            value={preferences.reminders}
            disabled={savingPreference}
            onValueChange={reminders => { void savePreference({ ...preferences, reminders }); }}
            trackColor={{ false: "#DDE5E0", true: "#B4CEBE" }}
            thumbColor={preferences.reminders ? c.accent : "#98A79D"}
          />
        </View>
        <View style={{ gap: 10 }}>
          <Text style={s.note}>Breakfast {preferences.reminderTimes.breakfast} · Lunch {preferences.reminderTimes.lunch} · Dinner {preferences.reminderTimes.dinner}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Edit reminder times" disabled={savingPreference} onPress={() => showDialog({ title: "Meal reminder times", description: "Choose three daily times using the 24-hour clock.", initialFocusLabel: "breakfast reminder time", content: <ReminderEditor preferences={preferences} onSave={setPreferences} /> })} style={{ minHeight: 44, justifyContent: "center" }}><Text style={s.editText}>Edit reminder times</Text></Pressable>
          {Platform.OS !== "web" && <Pressable accessibilityRole="button" accessibilityLabel="Send test reminder" disabled={savingPreference} onPress={() => {
            setSavingPreference(true); void sendTestReminder().then(() => notify("Test reminder scheduled for five seconds from now.")).catch(error => notify(error instanceof Error ? error.message : "Test reminder couldn’t be scheduled.")).finally(() => setSavingPreference(false));
          }} style={{ minHeight: 44, justifyContent: "center" }}><Text style={s.editText}>Send test reminder</Text></Pressable>}
          {(reminderStatus === "blocked" || reminderStatus === "error") && Platform.OS !== "web" && <Pressable accessibilityRole="button" accessibilityLabel="Open notification settings" onPress={() => { void Linking.openSettings().catch(() => notify("Open your phone’s Settings to allow Nutri Buddy notifications.")); }} style={{ minHeight: 44, justifyContent: "center" }}><Text style={s.editText}>Open phone settings</Text></Pressable>}
        </View>
        <View style={s.settingRow}>
          <Text style={s.settingLabel}>Meal photos</Text>
          <Text style={s.settingValue}>Saved on this device</Text>
        </View>
        <View style={{ gap: 7 }}>
          <Text style={s.settingLabel}>Photo analysis</Text>
          <Text style={s.note}>Analyze meal sends the selected photo to Google Gemini to estimate foods and nutrition. Free-tier submissions may be used to improve Google’s products. Save draft keeps the photo in Nutri Buddy without starting analysis.</Text>
        </View>
        <View style={s.settingRow}>
          <Text style={s.settingLabel}>Measurements</Text>
          <Text style={s.settingValue}>Grams & millilitres</Text>
        </View>
        <View style={s.settingRow}>
          <Text style={s.settingLabel}>Timezone</Text>
          <Text style={[s.settingValue, { flexShrink: 1 }]}>{Intl.DateTimeFormat().resolvedOptions().timeZone}</Text>
        </View>
        <Text style={s.note}>
          Deleting a meal also removes its saved photo. Uninstalling the app or clearing
          its data can remove your diary; backup and sync are not available yet.
        </Text>
      </Card>
    </View>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  between: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  avatar: {
    width: 46,
    height: 46,
    borderRadius: 25,
    borderWidth: 1,
    borderColor: c.line,
    backgroundColor: c.subtle,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: { fontFamily: f.medium, color: c.secondary, fontSize: 15 },
  editText: {
    fontFamily: f.medium,
    color: c.accent,
    fontSize: 12,
    paddingVertical: 10,
  },
  settingRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    minHeight: 54,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: c.line,
  },
  settingLabel: { fontFamily: f.regular, color: c.ink, fontSize: 13 },
  settingValue: { fontFamily: f.medium, color: c.secondary, fontSize: 12 },
  note: { fontFamily: f.regular, fontSize: 11, lineHeight: 19, color: c.muted },
});
