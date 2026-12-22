import React, { useRef } from "react";
import { Image, Modal, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { Copy, Pencil, Trash2, Utensils, X } from "lucide-react-native";
import type { Meal } from "../data";
import { colors as c, fonts as f } from "../theme";
import { Button, IconButton, typography as t } from "./UI";
import { DialogHost, useDialogs } from "./DialogHost";
import type { DialogHostHandle } from "./DialogHost";
import { ConfirmAction } from "./ConfirmAction";
import { dateLabel } from "../dates";
import { foodFromHistory } from "../nutrition";
type Props = { meal: Meal | null; onClose: () => void; onDelete: (id: string) => Promise<void>; onEdit: (meal: Meal) => void; onReuse: (meal: Meal) => void };
export function MealDetail(props: Props) {
  const dialogs = useRef<DialogHostHandle>(null);
  return <Modal visible={Boolean(props.meal)} transparent animationType="fade" accessibilityViewIsModal onRequestClose={() => { if (!dialogs.current?.dismiss()) props.onClose(); }}>
    <DialogHost ref={dialogs}><MealDetailContent {...props} /></DialogHost>
  </Modal>;
}
function MealDetailContent({ meal, onClose, onDelete, onEdit, onReuse }: Props) {
  const { width } = useWindowDimensions();
  const { showDialog } = useDialogs();
  const confirmRemoval = () => {
    if (!meal) return;
    showDialog({ title: "Remove meal?", kind: "alertdialog", initialFocusLabel: "Cancel",
      description: 'Remove "' + meal.name + '"' + (meal.image ? ' and its saved photo' : '') + ' from your diary? This cannot be undone.',
      content: <ConfirmAction confirmLabel="Remove meal" pendingLabel="Removing..." onConfirm={() => onDelete(meal.id)} errorMessage="This meal couldn’t be removed. Please try again." /> });
  };
  return (
      <View style={[s.backdrop, width < 600 && { padding: 16 }]}>
        <Pressable
          style={[StyleSheet.absoluteFill, { width: "100%", height: "100%" }]}
          onPress={onClose}
          accessibilityLabel="Close meal details"
        />
        {meal && (
          <View style={[s.sheet, { overflow: "hidden" }]}>
            <ScrollView>
              {meal.image ? <Image
                source={meal.image}
                style={{ width: "100%", height: 250 }}
                accessibilityLabel={meal.name}
              /> : <View style={{ height: 140, backgroundColor: c.accentSoft, alignItems: "center", justifyContent: "center", gap: 10 }}><Utensils size={32} color={c.accent} /><Text style={t.small}>Logged without a photo</Text></View>}
              <IconButton
                label="Close meal detail"
                onPress={onClose}
                style={{ position: "absolute", right: 18, top: 18 }}
              >
                <X size={19} color={c.ink} />
              </IconButton>
              <View style={{ padding: 28, gap: 20 }}>
                <View style={{ gap: 7 }}>
                  <Text style={s.inputLabel}>
                    {meal.category.toUpperCase()} · {dateLabel(meal.localDate)} · {meal.time}
                  </Text>
                  <Text style={s.modalTitle}>{meal.name}</Text>
                  <Text style={t.body}>{meal.description}</Text>
                </View>
                {meal.nutritionStatus === "pending" ? (
                  <View style={s.mealTotal}>
                    <Text style={s.totalHeading}>Nutrition pending</Text>
                    <Text style={t.body}>
                      Your draft is saved in Nutri Buddy and stays out of daily totals.
                      Continue editing to finish this meal.
                    </Text>
                  </View>
                ) : (
                  <View style={s.mealTotal}>
                    <Text style={s.totalCalories}>
                      {meal.calories}
                      <Text style={s.totalKcal}> kcal</Text>
                    </Text>
                    <View style={s.totalMacroRow}>
                      {[
                        { label: "Protein", value: meal.protein },
                        { label: "Carbs", value: meal.carbs },
                        { label: "Fat", value: meal.fat },
                        { label: "Fiber", value: meal.fiber },
                      ].map((item) => (
                        <View key={item.label} style={{ flex: 1, gap: 6 }}>
                          <Text style={s.totalMacroLabel}>{item.label}</Text>
                          <Text style={s.totalMacroValue}>{item.label === "Fiber" && meal.fiberCoverage === "unavailable" ? "—" : `${item.value} g`}</Text>
                          {item.label === "Fiber" && meal.fiberCoverage === "unavailable" && <Text style={s.totalMacroLabel}>Unavailable</Text>}
                          {item.label === "Fiber" && meal.fiberCoverage === "partial" && <Text style={s.totalMacroLabel}>Partial data</Text>}
                        </View>
                      ))}
                    </View>
                  </View>
                )}
                {meal.nutritionStatus !== "sample" && !meal.sampleImage && <Button title={meal.nutritionStatus === "pending" ? "Continue draft" : "Edit meal"} onPress={() => onEdit(meal)} icon={<Pencil size={16} color={c.paper} />} />}
                {Boolean(meal.items?.length) && meal.items?.every((_, index) => foodFromHistory(meal, index)) && <Button title="Log meal again" secondary onPress={() => onReuse(meal)} icon={<Copy size={16} color={c.ink} />} />}
                {Boolean(meal.items?.length) && <View style={{ gap: 12 }}>
                  <Text style={t.heading}>Saved foods & portions</Text>
                  {meal.items?.map((item, index) => <View key={index} style={{ gap: 5 }}>
                    <Text style={t.body}>{item.name} · {item.quantity} {item.unit}</Text>
                    {item.reusedFrom && <Text style={t.small}>Reused from {item.reusedFrom.mealName}</Text>}
                    {item.recipe && <Text style={t.small}>{item.recipe.model ? "AI ingredient estimate" : "Your ingredients"}{item.manualNutrition ? " · Dish totals overridden by you" : item.recipe.edited ? " · With your corrections" : ""}{"\n"}{item.recipe.ingredients.map(ingredient => `${ingredient.name}: ${Math.round(ingredient.grams * 100) / 100} g`).join(" · ")}</Text>}
                    {item.manualNutrition ? <Text style={t.small}>Nutrition entered by you{item.manualNutrition.sourceNote ? ` · ${item.manualNutrition.sourceNote}` : ""}</Text>
                      : item.nutritionBasis ? <Text style={t.small}>{item.nutritionBasis.name} · USDA {item.nutritionBasis.source.fdcId}</Text>
                      : !item.recipe && meal.nutritionStatus !== "sample" && <Text style={t.small}>Nutrition match pending</Text>}
                  </View>)}
                </View>}
                <Text style={s.previewNote}>
                  {meal.nutritionStatus === "pending"
                    ? `${meal.image ? "Meal photo" : "Meal draft"} · Saved on this device.`
                    : meal.nutritionStatus === "manual" ? "Manual nutrition · Values entered by you."
                    : meal.nutritionStatus === "estimated" ? meal.items?.some((item) => item.recipe?.model) ? "AI nutrition estimate · Reviewed ingredients and portions." : meal.items?.some((item) => item.manualNutrition) ? "Reviewed meal · Includes nutrition entered by you." : `${meal.image ? "Photo-assisted estimate" : "Food library nutrition"} · Reviewed portions and sourced food records.`
                      : "Sample meal · Illustrative nutrition for design review."}
                </Text>
                <Button title="Remove meal" onPress={confirmRemoval} secondary icon={<Trash2 size={16} color={c.ink} />} />
              </View>
            </ScrollView>
          </View>
        )}
      </View>
  );
}

const s = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: "#17221BB3", padding: 30, justifyContent: "center", alignItems: "center" },
  sheet: { width: "100%", maxWidth: 480, maxHeight: "94%", backgroundColor: c.paper, borderRadius: 16 },
  inputLabel: { fontFamily: f.medium, fontSize: 10, letterSpacing: 1.1, color: c.muted },
  modalTitle: { fontFamily: f.semibold, fontSize: 28, lineHeight: 35, letterSpacing: -0.8, color: c.ink },
  mealTotal: { padding: 18, borderRadius: 10, backgroundColor: "#F0F5ED", gap: 14 }, totalHeading: { fontFamily: f.semibold, fontSize: 15, color: c.ink },
  totalCalories: { fontFamily: f.semibold, fontSize: 30, color: c.ink }, totalKcal: { fontFamily: f.regular, fontSize: 13, color: c.secondary },
  totalMacroRow: { flexDirection: "row", gap: 8 }, totalMacroLabel: { fontFamily: f.regular, fontSize: 11, color: c.secondary }, totalMacroValue: { fontFamily: f.medium, fontSize: 15, color: c.ink },
  previewNote: { fontFamily: f.regular, fontSize: 11, lineHeight: 18, color: c.muted },
});
