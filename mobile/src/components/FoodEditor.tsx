import React, { useEffect, useRef, useState } from "react";
import { ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { MotionPressable as Pressable } from "./Motion";
import type { ImageSourcePropType } from "react-native";
import { ChevronDown, Minus, Plus } from "lucide-react-native";
import { colors as c, fonts as f } from "../theme";
import { foodPortionValues, nutrientKeys, nutritionText } from "../nutrition";
import type { FoodRecord, NutrientKey, ReviewedFood } from "../nutrition";
import { FoodEditorHeader } from "./FoodEditorHeader";
import { NutritionFields, RemoveFoodAction, SearchFoodAction, ReviewButton, ReviewField, ReviewHeader, u } from "./FoodReviewUI";
import { RecipeFoodEditor } from "./RecipeFoodEditor";
import { Chip } from "./DesignSystem";
import { foodPortions, formatQuantity, matchPortion, portionStep } from "../portions";
import { formatAmount } from "../format";
import { FoodPicture, foodPicture } from "./FoodPicture";

export type FoodEditorProps = {
  row: ReviewedFood; catalog: FoodRecord[]; image?: ImageSourcePropType; adding: boolean; focusField?: NutrientKey;
  onApply: (row: ReviewedFood) => void; onBack: () => void; onClose: () => void; onRemove?: () => void;
  backHandlerRef?: { current: (() => boolean) | null };
  actionTitle?: string;
  onChooseFood?: () => void;
  onReplace?: () => void;
};
export function FoodEditor(props: FoodEditorProps) {
  return props.row.recipe ? <RecipeFoodEditor {...props} /> : <BasicFoodEditor {...props} />;
}
function BasicFoodEditor({ row: original, catalog, image, adding, focusField, onApply, onBack, onRemove, actionTitle, onChooseFood, onReplace }: FoodEditorProps) {
  const portions = foodPortions(original.mode === "catalog" ? original.foodId ?? original.nutritionBasis?.id : null);
  // A food just picked from the library starts at its first household portion (1 medium, 1 cup) instead of 100 g.
  const row = adding && original.mode === "catalog" && portions.length && Number(original.grams) === 100 ? { ...original, grams: String(portions[0].grams) } : original;
  const [name, setName] = useState(row.name);
  const [grams, setGrams] = useState(row.grams);
  const [unit, setUnit] = useState<number | null>(() => matchPortion(portions, Number(row.grams))?.index ?? null);
  const [customize, setCustomize] = useState(Boolean(focusField));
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
        ...values, sourceNote: note.trim() || (source ? `Edited from ${source.name}` : "") } : undefined,
    });
  };
  // Library foods lead with "how much"; their nutrition is read-only until someone chooses to edit it.
  const library = Boolean(source) && row.mode === "catalog" && !customize;
  const weight = Number(grams), quantity = unit === null || !(weight > 0) ? null : weight / portions[unit].grams;
  const setQuantity = (next: number) => { if (unit === null || next < portionStep || next * portions[unit].grams > 2000) return; changeGrams(nutritionText(next * portions[unit].grams)); };
  const chooseUnit = (index: number | null) => { setUnit(index); if (index !== null) changeGrams(nutritionText(portions[index].grams)); };
  const typeGrams = (text: string) => { changeGrams(text); setUnit(matchPortion(portions, Number(text))?.index ?? null); };
  const summary = foodPortionValues({ ...row, grams }, catalog);
  const gramsMode = unit === null;
  const stepGrams = (delta: number) => { const next = Math.round(((weight > 0 ? weight : 0) + delta) / 10) * 10; if (next >= 10 && next <= 2000) changeGrams(String(next)); };
  // One control: a large stepper in the chosen unit (or 10 g steps in grams), with the exact weight always editable below.
  const portion = portions.length > 0 && <View style={s.portion}>
    <Text style={s.heading}>How much?</Text>
    <View style={s.amountCard}>
      <View style={s.stepper}>
        <Pressable accessibilityRole="button" accessibilityLabel="Less" disabled={gramsMode ? !(weight > 10) : quantity === null || quantity <= portionStep} onPress={() => gramsMode ? stepGrams(-10) : setQuantity((quantity ?? 1) - portionStep)} style={[s.step, (gramsMode ? !(weight > 10) : quantity === null || quantity <= portionStep) && { opacity: 0.35 }]}><Minus strokeWidth={1.8} size={20} color={c.ink} /></Pressable>
        <View style={s.amountCenter} accessibilityLiveRegion="polite">
          {gramsMode ? <Text style={s.quantity}>{weight > 0 ? formatAmount(weight) : "\u2014"}<Text style={s.quantityUnit}> g</Text></Text>
            : <Text style={s.quantity}>{quantity === null ? "\u2014" : formatQuantity(quantity)}<Text style={s.quantityUnit}>{" " + portions[unit].label}</Text></Text>}
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="More" onPress={() => gramsMode ? stepGrams(10) : setQuantity((quantity ?? 0) + portionStep)} style={s.step}><Plus strokeWidth={1.8} size={20} color={c.ink} /></Pressable>
      </View>
      <View style={s.gramsLine}><Text style={u.small}>Weight</Text><View style={s.grams}><ReviewField label="Portion you ate" value={grams} onChange={typeGrams} numeric unit="g" hideLabel /></View></View>
    </View>
    <View style={s.units}>
      {portions.map((item, index) => <Chip key={item.label} title={item.label + " \u00b7 " + formatAmount(item.grams) + " g"} label={"Portion unit " + item.label} selected={unit === index} onPress={() => chooseUnit(index)} />)}
      <Chip title="grams" label="Portion unit grams" selected={gramsMode} onPress={() => chooseUnit(null)} />
    </View>
  </View>;
  if (library) return <View style={u.page}>
    <ReviewHeader title={adding ? "Add food" : "Edit food"} onBack={onBack} action={onRemove ? <RemoveFoodAction onPress={onRemove} /> : onChooseFood ? <SearchFoodAction onPress={onChooseFood} /> : undefined} />
    <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentContainerStyle={s.scroll}>
      <View style={s.identity}><FoodPicture picture={foodPicture(source?.id, name)} size={84} /><View style={{ flex: 1, minWidth: 0, gap: 3 }}><Text accessibilityRole="header" style={s.foodTitle}>{name.split(",")[0]}</Text><Text style={u.small}>{[name.split(",").slice(1).join(",").trim(), row.reusedFrom ? "From " + row.reusedFrom.mealName : "Food library"].filter(Boolean).join(" \u00b7 ")}</Text></View></View>
      {portion || <View style={s.portion}><Text style={s.heading}>How much?</Text><View style={s.grams}><ReviewField label="Portion you ate" value={grams} onChange={changeGrams} numeric unit="g" hideLabel /></View></View>}
      <View style={s.summary} accessible accessibilityLabel={"Nutrition for this portion: " + formatAmount(summary.calories ?? 0) + " kcal"}>
        <View style={s.summaryHead}><Text style={s.heading}>In this portion</Text><Text style={s.summaryKcal}>{formatAmount(summary.calories ?? 0)}<Text style={s.quantityUnit}> kcal</Text></Text></View>
        <View style={s.summaryRow}>{(["protein", "carbs", "fat", "fiber"] as const).map(key => <View key={key} style={s.macro}><View style={[s.macroDot, { backgroundColor: c[key] }]} /><Text style={s.summaryValue}>{summary[key] === undefined ? "\u2014" : formatAmount(summary[key]!) + " g"}</Text><Text style={u.small}>{key[0].toUpperCase() + key.slice(1)}</Text></View>)}</View>
      </View>
      <View style={s.links}>
        <Pressable accessibilityRole="button" accessibilityLabel="Edit nutrition" onPress={() => setCustomize(true)} style={s.link}><Text style={s.linkText}>Edit nutrition</Text></Pressable>
        {onReplace && <Pressable accessibilityRole="button" accessibilityLabel={"Replace food " + row.name} onPress={onReplace} style={s.link}><Text style={s.linkText}>Replace food</Text></Pressable>}
      </View>
    </ScrollView>
    <View style={u.footer}>
      {Boolean(error) && <Text accessibilityRole="alert" style={[u.error, { marginBottom: 10 }]}>{error}</Text>}
      <ReviewButton title={actionTitle ?? (adding ? "Add food to meal" : "Save changes")} onPress={apply} />
    </View>
  </View>;
  return <View style={u.page}>
    <ReviewHeader title={adding ? "Add food" : "Edit food"} onBack={onBack} action={onRemove ? <RemoveFoodAction onPress={onRemove} /> : onChooseFood ? <SearchFoodAction onPress={onChooseFood} /> : undefined} />
    <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentContainerStyle={s.scroll}>
      {portions.length > 0 ? <><View style={s.name}><ReviewField label="Food name" value={name} onChange={setName} placeholder="e.g. Peanut butter sandwich" /></View>{portion}</>
        : <FoodEditorHeader name={name} onNameChange={setName} grams={grams} onGramsChange={changeGrams} image={image} foodId={row.foodId} source={row.reusedFrom ? "history" : source ? "library" : row.origin === "photo" ? "photo" : "manual"} />}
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
        <Text style={u.small}>Notes & source</Text><ChevronDown strokeWidth={1.5} size={16} color={c.secondary} />
      </Pressable>
      {extras && <View style={{ gap: 14 }}>
        <ReviewField label="Source or notes" value={note} onChange={text => { setNote(text); setTouched(true); }} optional placeholder="e.g. Package label" maxLength={160} />
        {source && <Text style={u.small}>{source.notes}</Text>}
      </View>}
      {onReplace && <Pressable accessibilityRole="button" accessibilityLabel={"Replace food " + row.name} onPress={onReplace} style={s.link}><Text style={s.linkText}>Replace with another food</Text></Pressable>}
    </ScrollView>
    <View style={u.footer}>
      {Boolean(error) && <Text accessibilityRole="alert" style={[u.error, { marginBottom: 10 }]}>{error}</Text>}
      <ReviewButton title={actionTitle ?? (adding ? "Add food to meal" : "Save changes")} onPress={apply} />
    </View>
  </View>;
}

const s = StyleSheet.create({
  scroll: { padding: 20, paddingTop: 5, gap: 17, paddingBottom: 26 },
  identity: { flexDirection: "row", alignItems: "center", gap: 16, paddingTop: 4 }, foodTitle: { fontFamily: f.semibold, fontSize: 24, lineHeight: 30, letterSpacing: -0.6, color: c.ink }, name: { gap: 4 },
  portion: { gap: 12, paddingTop: 8 }, units: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  amountCard: { borderRadius: 18, borderWidth: 1, borderColor: c.cardEdge, backgroundColor: c.subtle, paddingHorizontal: 14, paddingTop: 14, paddingBottom: 10, gap: 6 },
  stepper: { flexDirection: "row", alignItems: "center", gap: 8 }, amountCenter: { flex: 1, minWidth: 0, alignItems: "center" },
  step: { width: 52, height: 52, borderRadius: 26, backgroundColor: c.paper, borderWidth: 1, borderColor: c.cardEdge, alignItems: "center", justifyContent: "center" },
  gramsLine: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10 }, grams: { width: 110 },
  quantity: { textAlign: "center", fontFamily: f.semibold, fontSize: 34, lineHeight: 42, letterSpacing: -0.8, color: c.ink, fontVariant: ["tabular-nums"] }, quantityUnit: { fontFamily: f.regular, fontSize: 15, color: c.secondary, letterSpacing: 0 },
  summary: { paddingTop: 16, borderTopWidth: 1, borderTopColor: c.line, gap: 14 }, summaryHead: { flexDirection: "row", alignItems: "baseline", justifyContent: "space-between" },
  summaryKcal: { fontFamily: f.semibold, fontSize: 22, lineHeight: 28, letterSpacing: -0.4, color: c.ink, fontVariant: ["tabular-nums"] }, summaryRow: { flexDirection: "row", gap: 8 }, summaryValue: { fontFamily: f.semibold, fontSize: 15, lineHeight: 21, color: c.ink, fontVariant: ["tabular-nums"] },
  macro: { flex: 1, gap: 2 }, macroDot: { width: 8, height: 8, borderRadius: 4, marginBottom: 4 },
  links: { flexDirection: "row", gap: 24 }, link: { minHeight: 44, justifyContent: "center", alignSelf: "flex-start" }, linkText: { fontFamily: f.semibold, fontSize: 14, color: c.ink, textDecorationLine: "underline" },
  nutritionHeader: { borderTopWidth: 1, borderTopColor: c.line, paddingTop: 16, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  heading: { fontFamily: f.semibold, fontSize: 16, color: c.ink },
  basis: { flexDirection: "row", borderRadius: 8, backgroundColor: c.subtle, padding: 3 },
  basisOption: { minHeight: 40, paddingHorizontal: 9, justifyContent: "center", borderRadius: 6 },
  basisSelected: { backgroundColor: c.paper },
  basisText: { fontFamily: f.medium, fontSize: 12, color: "#686868" },
  notice: { flexDirection: "row", gap: 7, padding: 11, borderWidth: 1, borderColor: "#FFF0E6", backgroundColor: "#FFFFFF", borderRadius: 8 },
  noticeText: { flex: 1, fontFamily: f.regular, color: "#686868", fontSize: 12, lineHeight: 18 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 14 },
  nutrient: { flexBasis: "45%", flexGrow: 1, minWidth: 90 },
  help: { fontFamily: f.regular, fontSize: 12, lineHeight: 18, color: "#686868" },
  extra: { minHeight: 44, borderBottomWidth: 1, borderBottomColor: c.line, flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 7 },
  remove: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 44, alignSelf: "flex-start" },
  removeText: { color: "#99533A", fontFamily: f.regular, fontSize: 12 },
});
