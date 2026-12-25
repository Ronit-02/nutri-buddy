import React from "react";
import { ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { MotionPressable as Pressable } from "./Motion";
import type { ImageSourcePropType } from "react-native";
import { ArrowRight, Check, ChevronRight, Info, Plus, X } from "lucide-react-native";
import { colors as c, fonts as f } from "../theme";
import { formatAmount } from "../format";
import { foodPortionValues, reviewedNutrition } from "../nutrition";
import type { FoodRecord, NutrientKey, ReviewedFood } from "../nutrition";
import { recipeLabel } from "../recipes";
import { ReviewButton, ReviewHeader, u } from "./FoodReviewUI";
import { FoodPicture, foodPicture } from "./FoodPicture";
import { portionText } from "../portions";

// One row per food: name, portion, source and kcal. Tapping a row opens the food to edit, replace or remove it.
export function MealReviewCards({ details, rows, catalog, photo, name, autoName, onNameChange, disabled, saveError, onBack, onSave, onAdd, onEdit, removed, onUndo, editingCompleted = false, onCancel, onExit }: {
  details?: React.ReactNode; rows: ReviewedFood[]; catalog: FoodRecord[]; photo?: ImageSourcePropType; name: string; autoName: string; onNameChange: (name: string) => void; disabled: boolean; saveError: string;
  onBack: () => void; onSave: (pending: boolean) => void; onAdd: () => void;
  onEdit: (index: number, field?: NutrientKey) => void; onReplace?: (index: number) => void; removed: boolean; onUndo: () => void;
  editingCompleted?: boolean; onCancel?: () => void; onExit: () => void;
}) {
  const nutrition = reviewedNutrition(rows, catalog), needed = rows.length - nutrition.readyCount;
  const estimated = rows.some(row => row.recipe?.model || row.origin === "photo");
  return <View style={u.page}>
    <ReviewHeader title="Review meal" onBack={onBack} action={editingCompleted ? <Pressable accessibilityRole="button" accessibilityLabel="Cancel meal editing" disabled={disabled} onPress={onCancel} style={u.headerAction}><Text style={u.headerActionText}>Cancel</Text></Pressable>
      : <Pressable accessibilityRole="button" accessibilityLabel="Close and keep draft" accessibilityHint="Your meal is kept as a draft in the meal log" disabled={disabled} onPress={onExit} style={u.iconButton}><X strokeWidth={1.5} size={21} color={c.ink} /></Pressable>} />
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={s.scroll}>
      <View style={s.context}>{photo && <FoodPicture picture={foodPicture(null, name || autoName)} photo={photo} size={56} />}
        <View style={{ flex: 1, minWidth: 0 }}><TextInput accessibilityLabel="Meal name" value={name === "My meal" ? "" : name} onChangeText={text => onNameChange(text.trim() ? text : "My meal")} placeholder={autoName || "Name this meal"} placeholderTextColor={c.ink} maxLength={70} editable={!disabled} style={s.mealName} underlineColorAndroid="transparent" /></View>
      </View>
      <View style={{ marginHorizontal: -20 }}>{details}</View>
      <View style={s.section}><Text style={s.sectionTitle}>Foods <Text style={{ color: c.muted }}>({rows.length})</Text></Text><Pressable accessibilityRole="button" accessibilityLabel="Add food" disabled={disabled || rows.length >= 16} onPress={onAdd} style={s.textAction}><Plus strokeWidth={1.5} size={16} color={c.ink} /><Text style={s.actionText}>Add food</Text></Pressable></View>
      {rows.length > 0 && <View style={s.list}>{rows.map((row, index) => {
        const ready = reviewedNutrition([row], catalog).complete, values = foodPortionValues(row, catalog);
        const source = row.mode === "manual" ? row.recipe ? "Your totals" : "Entered by you" : row.reusedFrom ? "From your meals" : row.recipe ? recipeLabel(row.recipe) : "Food library";
        return <Pressable key={index} accessibilityRole="button" accessibilityLabel={`Edit food ${row.name}`} accessibilityHint="Change the portion, replace or remove this food" disabled={disabled} onPress={() => onEdit(index)} style={({ pressed }) => [s.row, index > 0 && s.divider, pressed && { opacity: 0.7 }]}>
          <FoodPicture picture={foodPicture(row.foodId ?? row.nutritionBasis?.id, row.name)} size={48} />
          <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
            <Text numberOfLines={1} style={s.foodName}>{(row.name || "New food").split(",")[0]}</Text>
            <Text numberOfLines={1} style={[s.tiny, !ready && s.warning]}>{Number(row.grams) > 0 ? portionText(row.foodId ?? row.nutritionBasis?.id, Number(row.grams)) : "\u2014 g"} · {ready ? source : "Nutrition needed"}{row.recipe ? " · " + row.recipe.ingredients.length + " ingredients" : ""}</Text>
          </View>
          <Text style={[s.kcal, !ready && { color: c.muted }]}>{values.calories === undefined ? "\u2014" : formatAmount(values.calories)}<Text style={s.unit}> kcal</Text></Text>
          <ChevronRight strokeWidth={1.5} size={16} color={c.secondary} />
        </Pressable>;
      })}</View>}
      {!rows.length && <View style={s.empty}><Text style={s.foodName}>No foods added</Text><Text style={u.small}>Search the food library or add your own.</Text><ReviewButton title="Add food" onPress={onAdd} /></View>}
    </ScrollView>
    {removed && <View accessibilityRole="status" style={s.undo}><Text style={s.undoText}>Food removed from this meal.</Text><Pressable accessibilityRole="button" onPress={onUndo} style={s.textAction}><Text style={s.undoLink}>Undo</Text></Pressable></View>}
    <View style={s.footer}>{Boolean(saveError) && <Text accessibilityRole="alert" style={[u.error, { marginBottom: 10 }]}>{saveError}</Text>}
      {rows.length > 0 && <><View style={[u.between, { marginBottom: 12 }]}><Text style={s.total}>{formatAmount(nutrition.totals.calories)}<Text style={s.totalUnit}> kcal{needed ? " known" : ""}</Text></Text><Text style={[s.tiny, { maxWidth: 160, textAlign: "right" }]}>{needed ? `${needed} food${needed === 1 ? "" : "s"} missing nutrition` : "Meal total"}</Text></View><ReviewButton title={disabled ? "Saving meal…" : needed ? "Finish nutrition" : editingCompleted ? "Save changes" : "Save meal"} disabled={disabled} onPress={() => { const first = rows.findIndex(row => !reviewedNutrition([row], catalog).complete); if (first >= 0) onEdit(first); else onSave(false); }} icon={needed ? <ArrowRight strokeWidth={1.5} size={17} color={c.ink} /> : <Check strokeWidth={1.5} size={17} color={c.ink} />} />
        {estimated && <View style={s.reminder}><Info strokeWidth={1.5} size={12} color="#686868" /><Text style={s.reminderText}>Photo estimates. Check portions before saving.</Text></View>}</>}
    </View>
  </View>;
}
const s = StyleSheet.create({
  scroll: { paddingHorizontal: 20, paddingBottom: 24 },
  context: { flexDirection: "row", alignItems: "center", gap: 12, paddingTop: 2, paddingBottom: 4 },
  mealName: { fontFamily: f.semibold, fontSize: 22, lineHeight: 28, letterSpacing: -0.5, color: c.ink, paddingVertical: 6, outlineWidth: 0 },
  section: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 9, paddingTop: 8, paddingBottom: 4, borderTopWidth: 1, borderTopColor: c.line }, sectionTitle: { fontFamily: f.semibold, fontSize: 15, color: c.ink },
  textAction: { minHeight: 44, flexDirection: "row", alignItems: "center", gap: 5, paddingHorizontal: 3 }, actionText: { fontFamily: f.medium, fontSize: 13, color: c.ink },
  list: { gap: 4, marginTop: 4 },
  row: { flexDirection: "row", alignItems: "center", gap: 14, minHeight: 72, paddingVertical: 10 }, divider: {},
  foodName: { fontFamily: f.semibold, fontSize: 15, lineHeight: 21, color: c.ink }, tiny: { fontFamily: f.regular, fontSize: 12, lineHeight: 17, color: c.secondary }, warning: { color: c.danger, fontFamily: f.medium },
  kcal: { fontFamily: f.semibold, fontSize: 15, color: c.ink, fontVariant: ["tabular-nums"] }, unit: { fontFamily: f.regular, fontSize: 12, color: c.secondary },
  footer: { borderTopWidth: 1, borderTopColor: c.line, padding: 20, paddingTop: 14, paddingBottom: 14 }, total: { fontFamily: f.semibold, fontSize: 23, color: c.ink }, totalUnit: { fontFamily: f.regular, fontSize: 12 },
  reminder: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 4, marginTop: 12 }, reminderText: { fontFamily: f.regular, fontSize: 12, lineHeight: 16, color: "#686868", flexShrink: 1, textAlign: "center" },
  empty: { paddingVertical: 34, gap: 15 }, undo: { marginHorizontal: 20, marginBottom: 10, borderRadius: 10, paddingHorizontal: 14, backgroundColor: "#242424", flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }, undoText: { fontFamily: f.regular, fontSize: 12, color: c.paper, flex: 1 }, undoLink: { fontFamily: f.semibold, fontSize: 12, color: "#FFF0E6" },
});
