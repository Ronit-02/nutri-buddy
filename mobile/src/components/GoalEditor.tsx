import React, { useRef, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import type { Goals } from "../data";
import { colors as c, fonts as f } from "../theme";
import { ReviewButton, ReviewField } from "./FoodReviewUI";
import { useDialogs } from "./DialogHost";

export function GoalEditor({ goals, onSave, onSaved }: { goals: Goals; onSave: (goals: Goals) => Promise<void>; onSaved: () => void }) {
  const { closeDialog, setDismissBlocked } = useDialogs();
  const [draft, setDraft] = useState<Record<keyof Goals, string>>({ calories: String(goals.calories), protein: String(goals.protein), carbs: String(goals.carbs), fat: String(goals.fat) });
  const [saving, setSaving] = useState(false), [error, setError] = useState("");
  const started = useRef(false);
  const save = async () => {
    if (started.current) return;
    const next = Object.fromEntries(Object.entries(draft).map(([key, value]) => [key, Number(value)])) as Goals;
    if (Object.values(next).some(value => !Number.isFinite(value) || value <= 0) || next.calories > 10000 || next.protein > 1000 || next.carbs > 2000 || next.fat > 1000) { setError("Enter a positive, reasonable amount for each goal."); return; }
    started.current = true; setSaving(true); setDismissBlocked(true); setError("");
    try { await onSave(next); closeDialog(); onSaved(); }
    catch { setError("Goals couldn’t be saved. Please try again."); }
    finally { started.current = false; setSaving(false); setDismissBlocked(false); }
  };
  return <View style={{ gap: 16 }}>
    <View style={s.grid}>{([ ["calories", "Calories"], ["protein", "Protein"], ["carbs", "Carbs"], ["fat", "Fat"] ] as const).map(([key, label]) => <View key={key} style={s.cell}><ReviewField label={label} accessibilityLabel={`${key} goal`} value={draft[key]} onChange={value => setDraft(previous => ({ ...previous, [key]: value }))} numeric unit={key === "calories" ? "kcal" : "g"} /></View>)}</View>
    {Boolean(error) && <Text accessibilityRole="alert" style={s.error}>{error}</Text>}
    <View style={s.actions}><View style={{ flex: 1 }}><ReviewButton title="Cancel" label="Cancel goal editing" secondary disabled={saving} onPress={closeDialog} /></View><View style={{ flex: 1 }}><ReviewButton title={saving ? "Saving…" : "Save goals"} disabled={saving} onPress={() => { void save(); }} /></View></View>
  </View>;
}
const s = StyleSheet.create({ grid: { flexDirection: "row", flexWrap: "wrap", gap: 14 }, cell: { flexBasis: "45%", flexGrow: 1, minWidth: 0 }, actions: { flexDirection: "row", gap: 10, marginTop: 4 }, error: { fontFamily: f.regular, fontSize: 13, lineHeight: 20, color: c.danger } });
