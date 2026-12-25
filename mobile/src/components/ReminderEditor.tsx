import React, { useRef, useState } from "react";
import { Text, View } from "react-native";
import { normalizeReminderTimes, reminderMeals } from "../reminders";
import type { ReminderMeal } from "../reminders";
import { MotionPressable as Pressable } from "./Motion";
import { TimePicker } from "./MealDateTime";
import { AppIcon } from "./AppIcon";
import { colors as c } from "../theme";
import { formatClock } from "../format";
import { d } from "./DesignSystem";
import type { Preferences } from "../storage/model";
import { ReviewButton, u } from "./FoodReviewUI";
import { useDialogs } from "./DialogHost";

export function ReminderEditor({ preferences, onSave }: { preferences: Preferences; onSave: (value: Preferences) => Promise<void> }) {
  const [times, setTimes] = useState({ ...preferences.reminderTimes });
  const [saving, setSaving] = useState(false), [error, setError] = useState(""), [editing, setEditing] = useState<ReminderMeal | null>(null);
  const started = useRef(false);
  const { closeDialog, setDismissBlocked } = useDialogs();
  const save = async () => {
    if (started.current) return;
    try { normalizeReminderTimes(times); } catch { setError("Choose three different times."); return; }
    started.current = true; setSaving(true); setDismissBlocked(true); setError("");
    try { await onSave({ ...preferences, reminderTimes: times }); closeDialog(); }
    catch (error) { setError(error instanceof Error ? error.message : "Reminder times couldn’t be saved. Please try again."); }
    finally { started.current = false; setSaving(false); setDismissBlocked(false); }
  };
  return <View style={{ gap: 16 }}>
    {editing ? <TimePicker key={editing} value={times[editing]} onSave={time => { setTimes(previous => ({ ...previous, [editing]: time })); setEditing(null); setError(""); }} />
      : <View>{reminderMeals.map((meal, index) => <Pressable key={meal} accessibilityRole="button" accessibilityLabel={`${meal} reminder time, ${formatClock(times[meal])}`} disabled={saving} onPress={() => setEditing(meal)} style={{ minHeight: 56, flexDirection: "row", alignItems: "center", gap: 12, borderTopWidth: index ? 1 : 0, borderColor: c.line }}>
        <Text style={[d.label, { flex: 1 }]}>{meal[0].toUpperCase() + meal.slice(1)}</Text><AppIcon name="clock" size={16} color={c.secondary} /><Text style={d.label}>{formatClock(times[meal])}</Text><AppIcon name="right" size={14} color={c.secondary} />
      </Pressable>)}</View>}
    <Text style={u.small}>Daily, in your phone’s local time. Reopen after changing timezone. Delivery can be delayed by system settings or battery saving.</Text>
    {Boolean(error) && <Text accessibilityRole="alert" style={u.error}>{error}</Text>}
    {!editing && <View style={{ flexDirection: "row", gap: 10 }}>
      <View style={{ flex: 1 }}><ReviewButton title="Cancel" label="Cancel reminder editing" secondary disabled={saving} onPress={closeDialog} /></View>
      <View style={{ flex: 1 }}><ReviewButton title={saving ? "Saving…" : "Save times"} disabled={saving} onPress={() => { void save(); }} /></View>
    </View>}
  </View>;
}
