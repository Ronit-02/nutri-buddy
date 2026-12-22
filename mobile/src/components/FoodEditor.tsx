import React, { useEffect, useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import type { ImageSourcePropType } from "react-native";
import { ChevronDown } from "lucide-react-native";
import { colors as c, fonts as f } from "../theme";
import { foodPortionValues, nutrientKeys, nutritionText } from "../nutrition";
import type { FoodRecord, NutrientKey, ReviewedFood } from "../nutrition";
import { FoodEditorHeader } from "./FoodEditorHeader";
import { NutritionFields, RemoveFoodAction, SearchFoodAction, ReviewButton, ReviewField, ReviewHeader, u } from "./FoodReviewUI";
import { RecipeFoodEditor } from "./RecipeFoodEditor";

export type FoodEditorProps = {
  row: ReviewedFood; catalog: FoodRecord[]; image?: ImageSourcePropType; adding: boolean; focusField?: NutrientKey;
  onApply: (row: ReviewedFood) => void; onBack: () => void; onClose: () => void; onRemove?: () => void;
  backHandlerRef?: { current: (() => boolean) | null };
  actionTitle?: string;
  onChooseFood?: () => void;
};
export function FoodEditor(props: FoodEditorProps) {
  return props.row.recipe ? <RecipeFoodEditor {...props} /> : <BasicFoodEditor {...props} />;
}
function BasicFoodEditor({ row, catalog, image, adding, focusField, onApply, onBack, onRemove, actionTitle, onChooseFood }: FoodEditorProps) {
  const [name, setName] = useState(row.name);
  const [grams, setGrams] = useState(row.grams);
  const [basis, setBasis] = useState<"portion" | "per100g">("portion");
  const [values, setValues] = useState(() => {
    const known = foodPortionValues(row, catalog);
    return Object.fromEntries(nutrientKeys.map(key => [key, known[key] === undefined ? "" : nutritionText(known[key]!)])) as Record<NutrientKey, string>;
  });
  const [note, setNote] = useState(row.manual?.sourceNote ?? "");
  const [touched, setTouched] = useState(false);
  const [extras, setExtras] = useState(false);
  const [error, setError] = useState("");
  const lastWeight = useRef(Number(row.grams));
  const fieldRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  useEffect(() => {
    if (!focusField) return;
    const timer = setTimeout(() => fieldRef.current?.focus(), 150);
    return () => clearTimeout(timer);
  }, [focusField]);
  const source = row.nutritionBasis ?? catalog.find(food => food.id === row.foodId);
  const scale = (factor: number) => setValues(previous => Object.fromEntries(nutrientKeys.map(key =>
    [key, previous[key].trim() !== "" && Number.isFinite(Number(previous[key])) ? nutritionText(Number(previous[key]) * factor) : previous[key]],
  )) as Record<NutrientKey, string>);
  const changeGrams = (text: string) => {
    const weight = Number(text);
    if (Number.isFinite(weight) && weight > 0) {
      if (basis === "portion" && lastWeight.current > 0) scale(weight / lastWeight.current);
      lastWeight.current = weight;
    }
    setGrams(text);
  };
  const changeBasis = (next: "portion" | "per100g") => {
    if (next === basis) return;
    const weight = Number(grams);
    if (!Number.isFinite(weight) || weight <= 0) { setError("Add a portion weight before changing the nutrition basis."); return; }
    scale(next === "per100g" ? 100 / weight : weight / 100);
    setBasis(next); setError("");
  };
  const apply = () => {
    const weight = Number(grams);
    if (!name.trim()) { setError("Add a food name."); return; }
    if (!Number.isFinite(weight) || weight <= 0 || weight > 2000) { setError("Enter a portion between 1 and 2,000 g."); return; }
    if (nutrientKeys.some(key => values[key].trim() !== "" && (!Number.isFinite(Number(values[key])) || Number(values[key]) < 0 || Number(values[key]) > (key === "calories" ? 10000 : 2000)))) {
      setError("Enter nutrition values of zero or more, within a normal serving range."); return;
    }
    const manual = touched || name.trim() !== row.name.trim() || !source || row.mode === "manual";
    onApply({ ...row, name: name.trim(), grams: nutritionText(weight),
      mode: manual ? "manual" : "catalog", foodId: manual ? null : source.id,
      nutritionBasis: manual ? undefined : source,
      manual: manual ? { basis: basis === "portion" ? "serving" : "per100g", servingGrams: nutritionText(weight),
        ...values, sourceNote: note.trim() || (source ? `Edited from ${source.name} · USDA ${source.source.fdcId}` : "") } : undefined,
    });
  };
  return <View style={u.page}>
    <ReviewHeader title={adding ? "Add food" : "Edit food"} onBack={onBack} action={onRemove ? <RemoveFoodAction onPress={onRemove} /> : onChooseFood ? <SearchFoodAction onPress={onChooseFood} /> : undefined} />
    <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentContainerStyle={s.scroll}>
      <FoodEditorHeader name={name} onNameChange={setName} grams={grams} onGramsChange={changeGrams} image={image} foodId={row.foodId} source={row.reusedFrom ? "history" : source ? "library" : row.origin === "photo" ? "photo" : "manual"} />
      <View style={s.nutritionHeader}>
        <Text style={s.heading}>Dish totals</Text>
        <View style={s.basis}>
          {(["portion", "per100g"] as const).map(option => <Pressable key={option} accessibilityRole="button"
            accessibilityLabel={option === "portion" ? "This portion" : "Per 100 g"} accessibilityState={{ selected: basis === option }}
            onPress={() => changeBasis(option)} style={[s.basisOption, basis === option && s.basisSelected]}>
            <Text style={[s.basisText, basis === option && { color: c.accentDark }]}>{option === "portion" ? "This portion" : "Per 100 g"}</Text>
          </Pressable>)}
        </View>
      </View>
      <NutritionFields values={values} onChange={(key, text) => { setTouched(true); setValues(previous => ({ ...previous, [key]: text })); }} focusField={focusField} fieldRef={fieldRef} />
      <Pressable accessibilityRole="button" accessibilityLabel="Notes & source" accessibilityState={{ expanded: extras }} onPress={() => setExtras(!extras)} style={s.extra}>
        <Text style={u.small}>Notes & source</Text><ChevronDown size={16} color={c.secondary} />
      </Pressable>
      {extras && <View style={{ gap: 14 }}>
        <ReviewField label="Source or notes" value={note} onChange={text => { setNote(text); setTouched(true); }} optional placeholder="e.g. Package label" maxLength={160} />
        {source && <Text style={u.small}>{source.notes}{"\n"}{source.source.name} · Record {source.source.fdcId}{"\n"}{source.source.description}</Text>}
      </View>}
    </ScrollView>
    <View style={u.footer}>
      {Boolean(error) && <Text accessibilityRole="alert" style={[u.error, { marginBottom: 10 }]}>{error}</Text>}
      <ReviewButton title={actionTitle ?? (adding ? "Add food to meal" : "Save changes")} onPress={apply} />
    </View>
  </View>;
}

const s = StyleSheet.create({
  scroll: { padding: 20, paddingTop: 5, gap: 17, paddingBottom: 26 },
  nutritionHeader: { borderTopWidth: 1, borderTopColor: c.line, paddingTop: 16, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  heading: { fontFamily: f.semibold, fontSize: 16, color: c.ink },
  basis: { flexDirection: "row", borderRadius: 8, backgroundColor: "#EDF2EA", padding: 3 },
  basisOption: { minHeight: 40, paddingHorizontal: 9, justifyContent: "center", borderRadius: 6 },
  basisSelected: { backgroundColor: c.paper },
  basisText: { fontFamily: f.medium, fontSize: 11, color: "#607266" },
  notice: { flexDirection: "row", gap: 7, padding: 11, borderWidth: 1, borderColor: "#EFDEC4", backgroundColor: "#FCF5E9", borderRadius: 8 },
  noticeText: { flex: 1, fontFamily: f.regular, color: "#7B5227", fontSize: 12, lineHeight: 18 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 14 },
  nutrient: { flexBasis: "45%", flexGrow: 1, minWidth: 90 },
  help: { fontFamily: f.regular, fontSize: 11, lineHeight: 18, color: "#607365" },
  extra: { minHeight: 44, borderBottomWidth: 1, borderBottomColor: c.line, flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 7 },
  remove: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 44, alignSelf: "flex-start" },
  removeText: { color: "#99533A", fontFamily: f.regular, fontSize: 12 },
});
