import React, { useRef } from "react";
import { Image, Modal, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { MotionPressable as Pressable, useAppReducedMotion } from "./Motion";
import { Copy, Pencil, Star, Trash2, X } from "lucide-react-native";
import type { Meal } from "../data";
import { studioTheme, card, cardFill, colors as c, fonts as f } from "../theme";
import { caps as studioCaps, display as studioDisplay, softTile, tileValue as studioTileValue, title as studioTitle } from "../screens/studio/studioType";
import { Button, typography as t } from "./UI";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { DialogHost, useDialogs } from "./DialogHost";
import type { DialogHostHandle } from "./DialogHost";
import { ConfirmAction } from "./ConfirmAction";
import { dateObject, savedMealTime } from "../dates";
import { foodFromHistory } from "../nutrition";
import { formatAmount, formatClock } from "../format";
import { FoodPicture, foodPicture } from "./FoodPicture";
import { portionText } from "../portions";
type Props = { meal: Meal | null; onClose: () => void; onDelete: (id: string) => Promise<void>; onEdit: (meal: Meal) => void; onReuse: (meal: Meal) => void; saved?: boolean; onToggleSaved?: (meal: Meal) => Promise<void> };
export function MealDetail(props: Props) {
  const dialogs = useRef<DialogHostHandle>(null);
  const reducedMotion = useAppReducedMotion();
  return <Modal visible={Boolean(props.meal)} transparent animationType={reducedMotion ? "none" : "fade"} accessibilityViewIsModal onRequestClose={() => { if (!dialogs.current?.dismiss()) props.onClose(); }}>
    <DialogHost ref={dialogs}><MealDetailContent {...props} /></DialogHost>
  </Modal>;
}
function MealDetailContent({ meal, onClose, onDelete, onEdit, onReuse, saved, onToggleSaved }: Props) {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const { showDialog } = useDialogs();
  const confirmRemoval = () => {
    if (!meal) return;
    showDialog({ title: "Remove meal?", kind: "alertdialog", initialFocusLabel: "Cancel",
      description: 'Remove "' + meal.name + '"' + (meal.image ? ' and its saved photo' : '') + ' from your diary? This cannot be undone.',
      content: <ConfirmAction confirmLabel="Remove meal" pendingLabel="Removing..." onConfirm={() => onDelete(meal.id)} errorMessage="This meal couldn’t be removed. Please try again." /> });
  };
  if (!meal) return null;
  const reusable = Boolean(meal.items?.length) && meal.items!.every((_, index) => foodFromHistory(meal, index));
  const editable = meal.nutritionStatus !== "sample" && !meal.sampleImage;
  // One short line on where the numbers came from, instead of a description and a footnote.
  const source = meal.nutritionStatus === "pending" ? "Draft · nutrition pending" : meal.nutritionStatus === "manual" ? "Nutrition entered by you"
    : meal.nutritionStatus === "estimated" ? meal.items?.some(item => item.recipe?.model) ? "Photo estimate, reviewed by you" : meal.items?.some(item => item.manualNutrition) ? "Food library and your own values" : "Food library nutrition"
    : "Illustrative sample";
  const when = dateObject(meal.localDate).toLocaleDateString("en-GB", { day: "numeric", month: "short" }) + " · " + formatClock(savedMealTime(meal));
  return (
      <View style={[s.backdrop, width >= 600 && { justifyContent: "center", padding: 24 }]}>
        <Pressable style={[StyleSheet.absoluteFill, { width: "100%", height: "100%" }]} onPress={onClose} accessibilityLabel="Close meal details" />
        <View style={[s.sheet, width >= 600 ? { borderRadius: 22 } : { paddingBottom: insets.bottom }]}>
          <View style={s.head}><Text style={s.meta}>{meal.category} · {when}</Text><Pressable accessibilityRole="button" accessibilityLabel="Close meal detail" onPress={onClose} style={s.close}><X strokeWidth={1.5} size={20} color={c.ink} /></Pressable></View>
          <ScrollView contentContainerStyle={s.body}>
            {meal.image && <Image source={meal.image} style={s.photo} accessibilityLabel={meal.name} />}
            <View style={{ gap: 4 }}><Text accessibilityRole="header" style={s.modalTitle}>{meal.name}</Text><Text style={t.small}>{source}</Text></View>
            {meal.nutritionStatus === "pending" ? <View style={s.mealTotal}><Text style={s.totalHeading}>Nutrition pending</Text><Text style={t.body}>This draft stays out of daily totals until you finish it.</Text></View>
              : <View style={s.mealTotal}>
                {studioTheme && <Text style={studioCaps}>Energy</Text>}
                <Text style={s.totalCalories}>{formatAmount(meal.calories)}<Text style={s.totalKcal}> kcal</Text></Text>
                <View style={s.totalMacroRow}>{[{ label: "Protein", value: meal.protein }, { label: "Carbs", value: meal.carbs }, { label: "Fat", value: meal.fat }, { label: "Fiber", value: meal.fiber }].map(item => <View key={item.label} style={studioTheme ? { ...softTile, paddingHorizontal: 8 } : { flex: 1, gap: 4 }}>
                  <Text style={s.totalMacroLabel}>{item.label}</Text>
                  <Text style={s.totalMacroValue}>{item.label === "Fiber" && meal.fiberCoverage === "unavailable" ? "\u2014" : `${formatAmount(item.value)} g`}</Text>
                  {item.label === "Fiber" && meal.fiberCoverage === "unavailable" && <Text style={s.totalMacroLabel}>Unavailable</Text>}
                  {item.label === "Fiber" && meal.fiberCoverage === "partial" && <Text style={s.totalMacroLabel}>Partial</Text>}
                </View>)}</View>
              </View>}
            {editable && <Button title={meal.nutritionStatus === "pending" ? "Continue draft" : "Edit meal"} onPress={() => onEdit(meal)} icon={<Pencil strokeWidth={1.5} size={16} color={c.ink} />} />}
            {reusable && <View style={s.actions}>
              <Button title="Log again" accessibilityLabel="Log meal again" secondary style={{ flex: 1 }} onPress={() => onReuse(meal)} icon={<Copy strokeWidth={1.5} size={16} color={c.ink} />} />
              {onToggleSaved && <Button title={saved ? "Saved" : "Save meal"} accessibilityLabel={saved ? "Remove from saved meals" : "Add to saved meals"} secondary style={{ flex: 1 }} onPress={() => void onToggleSaved(meal)} icon={<Star strokeWidth={1.5} size={16} color={c.ink} fill={saved ? c.ink : "none"} />} />}
            </View>}
            {Boolean(meal.items?.length) && <View>
              <Text style={s.foodsHeading}>{meal.items!.length === 1 ? "1 food" : meal.items!.length + " foods"}</Text>
              {meal.items?.map((item, index) => {
                // Saved items keep nutrition per gram; a portion's values are that times its weight.
                const grams = item.unit === "g" ? item.quantity : null, portion = grams === null ? null : portionText(item.foodId ?? item.nutritionBasis?.id, grams);
                const [title, ...rest] = item.name.split(",");
                return <View key={index} style={s.food}>
                  <FoodPicture picture={foodPicture(item.foodId ?? item.nutritionBasis?.id, item.name)} size={48} />
                  <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                    <Text numberOfLines={1} style={s.foodName}>{title}{rest.length > 0 && <Text style={s.foodQualifier}>{"," + rest.join(",")}</Text>}</Text>
                    <Text numberOfLines={2} style={t.small}>{grams === null ? formatAmount(item.quantity) + " " + item.unit : portion}{item.recipe ? " \u00b7 " + item.recipe.ingredients.map(ingredient => ingredient.name).join(", ") : ""}</Text>
                  </View>
                  {typeof item.calories === "number" && grams !== null && <View style={{ alignItems: "flex-end", gap: 2 }}><Text style={s.foodKcal}>{formatAmount(item.calories * grams)}<Text style={t.small}> kcal</Text></Text>{typeof item.protein === "number" && <Text style={t.small}>{formatAmount(item.protein * grams)} g protein</Text>}</View>}
                </View>;
              })}
            </View>}
            <Pressable accessibilityRole="button" accessibilityLabel="Remove meal" onPress={confirmRemoval} style={s.remove}><Trash2 strokeWidth={1.5} size={16} color={c.danger} /><Text style={s.removeText}>Remove meal</Text></Pressable>
          </ScrollView>
        </View>
      </View>
  );
}

const s = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: "#181818B3", justifyContent: "flex-end", alignItems: "center" },
  sheet: { width: "100%", maxWidth: 480, maxHeight: "92%", backgroundColor: c.paper, borderTopLeftRadius: 24, borderTopRightRadius: 24, overflow: "hidden" },
  head: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12, paddingLeft: 20, paddingRight: 8, paddingTop: 8, minHeight: 60, borderBottomWidth: 1, borderBottomColor: c.line },
  meta: { flex: 1, fontFamily: f.medium, fontSize: 13, lineHeight: 18, color: c.secondary, ...(studioTheme ? studioCaps : {}) }, close: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  body: { padding: 20, paddingBottom: 28, gap: 18 }, photo: { width: "100%", height: 220, borderRadius: 14 },
  modalTitle: { fontFamily: f.semibold, fontSize: 26, lineHeight: 32, letterSpacing: -0.7, color: c.ink, ...(studioTheme ? studioTitle : {}) },
  mealTotal: { padding: 16, borderRadius: studioTheme ? 22 : 14, backgroundColor: cardFill, ...card, gap: studioTheme ? 10 : 12, ...(studioTheme ? { padding: 18 } : {}) }, totalHeading: { fontFamily: f.semibold, fontSize: 15, color: c.ink },
  totalCalories: { fontFamily: f.semibold, fontSize: 28, color: c.ink, fontVariant: ["tabular-nums"], ...(studioTheme ? { ...studioDisplay, marginTop: -6 } : {}) }, totalKcal: { fontFamily: f.regular, fontSize: 13, color: c.secondary, letterSpacing: 0, ...(studioTheme ? { fontSize: 16 } : {}) },
  totalMacroRow: { flexDirection: "row", gap: 8 }, totalMacroLabel: { fontFamily: f.regular, fontSize: 12, color: c.secondary, ...(studioTheme ? { ...studioCaps, fontSize: 10, letterSpacing: 0.6 } : {}) }, totalMacroValue: { fontFamily: f.medium, fontSize: 15, color: c.ink, fontVariant: ["tabular-nums"], ...(studioTheme ? { ...studioTileValue, fontSize: 18, lineHeight: 24 } : {}) },
  actions: { flexDirection: "row", gap: 10 },
  foodsHeading: { fontFamily: f.semibold, fontSize: 12, lineHeight: 16, letterSpacing: 0.8, textTransform: "uppercase", color: c.secondary, marginBottom: 4 },
  food: { flexDirection: "row", alignItems: "center", gap: 14, paddingVertical: 9 },
  foodName: { fontFamily: f.semibold, fontSize: 15, lineHeight: 21, color: c.ink }, foodQualifier: { fontFamily: f.regular, color: c.secondary }, foodKcal: { fontFamily: f.semibold, fontSize: 15, color: c.ink, fontVariant: ["tabular-nums"] },
  remove: { minHeight: 44, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, marginTop: 4 }, removeText: { fontFamily: f.semibold, fontSize: 14, color: c.danger },
});
