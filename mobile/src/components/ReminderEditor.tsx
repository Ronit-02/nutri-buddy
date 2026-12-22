import React, { useRef, useState } from "react";
import { Text, View } from "react-native";
import { normalizeReminderTimes, reminderMeals } from "../reminders";
import type { Preferences } from "../storage/model";
import { ReviewButton, ReviewField, u } from "./FoodReviewUI";
import { useDialogs } from "./DialogHost";

export function ReminderEditor({ preferences, onSave }: { preferences: Preferences; onSave: (value: Preferences) => Promise<void> }) {
  const [times, setTimes] = useState({ ...preferences.reminderTimes });
  const [saving, setSaving] = useState(false), [error, setError] = useState("");
  const started = useRef(false);
  const { closeDialog, setDismissBlocked } = useDialogs();
  const save = async () => {
    if (started.current) return;
    try { normalizeReminderTimes(times); } catch { setError("Enter three different times in HH:mm (24-hour) format."); return; }
    started.current = true; setSaving(true); setDismissBlocked(true); setError("");
    try { await onSave({ ...preferences, reminderTimes: times }); closeDialog(); }
    catch (error) { setError(error instanceof Error ? error.message : "Reminder times couldn’t be saved. Please try again."); }
    finally { started.current = false; setSaving(false); setDismissBlocked(false); }
  };
  return <View style={{ gap: 16 }}>
    {reminderMeals.map(meal => <ReviewField key={meal} label={`${meal[0].toUpperCase()}${meal.slice(1)} (HH:mm)`} accessibilityLabel={`${meal} reminder time`} value={times[meal]} onChange={value => setTimes(previous => ({ ...previous, [meal]: value }))} placeholder="HH:mm" maxLength={5} />)}
    <Text style={u.small}>Daily, in your phone’s local time. Reopen after changing timezone. Delivery can be delayed by system settings or battery saving.</Text>
    {Boolean(error) && <Text accessibilityRole="alert" style={u.error}>{error}</Text>}
    <View style={{ flexDirection: "row", gap: 10 }}>
      <View style={{ flex: 1 }}><ReviewButton title="Cancel" label="Cancel reminder editing" secondary disabled={saving} onPress={closeDialog} /></View>
      <View style={{ flex: 1 }}><ReviewButton title={saving ? "Saving…" : "Save times"} disabled={saving} onPress={() => { void save(); }} /></View>
    </View>
  </View>;
}
