import React, { useRef, useState } from "react";
import { StyleSheet, Text, TextInput, View } from "react-native";
import { MotionPressable as Pressable } from "./Motion";
import { Check, ChevronDown, ChevronUp, Info, Pencil, Trash2, X } from "lucide-react-native";
import type { RecipeIngredient, RecipeKey } from "../recipes";
import { recipeKeys } from "../recipes";
import { nutritionText } from "../nutrition";
import { colors as c, fonts as f } from "../theme";
import { NutritionFields, ReviewField, u } from "./FoodReviewUI";
import { useDialogs } from "./DialogHost";

type Basis = "portion" | "per100g" | "perGram";
export type IngredientDraft = RecipeIngredient & { id: string; amount: string; basis: Basis; values: Record<RecipeKey, string> };
const positive = (text: string) => text.trim() !== "" && Number.isFinite(Number(text)) && Number(text) > 0;
const displayed = (ingredient: RecipeIngredient, reference: number) => Object.fromEntries(recipeKeys.map(key => [key,
  ingredient.perGram[key] === undefined ? "" : nutritionText(ingredient.perGram[key]! * reference),
])) as Record<RecipeKey, string>;
export function ingredientDraft(ingredient: RecipeIngredient, id: string): IngredientDraft {
  return { ...ingredient, perGram: { ...ingredient.perGram }, id, amount: nutritionText(ingredient.grams), basis: "portion", values: displayed(ingredient, ingredient.grams) };
}
export function ingredientFromDraft(draft: IngredientDraft): RecipeIngredient {
  return { name: draft.name.trim(), grams: Number(draft.amount), perGram: { ...draft.perGram }, inferred: draft.inferred,
    assumption: draft.assumption, quantityEdited: draft.quantityEdited, nutritionEdited: draft.nutritionEdited };
}
export function changeIngredientAmount(draft: IngredientDraft, amount: string): IngredientDraft {
  return { ...draft, amount, grams: Number(amount), quantityEdited: true,
    values: draft.basis === "portion" && positive(amount) ? displayed(draft, Number(amount)) : draft.values };
}
export function ingredientDraftError(draft: IngredientDraft): string {
  if (!draft.name.trim()) return "Add a name for each ingredient.";
  if (!positive(draft.amount) || Number(draft.amount) > 2000) return "Enter an ingredient amount between 1 and 2,000 g.";
  if (recipeKeys.some(key => draft.values[key].trim() !== "" && (!Number.isFinite(Number(draft.values[key])) || Number(draft.values[key]) < 0))) return "Check the ingredient nutrition values.";
  return "";
}

export function IngredientEditor({ draft, expanded, onToggle, onChange, onRemove }: {
  draft: IngredientDraft; expanded: boolean; onToggle: () => void; onChange: (draft: IngredientDraft) => void; onRemove: () => void;
}) {
  const [nutritionOpen, setNutritionOpen] = useState(!draft.name || !Object.keys(draft.perGram).length), [nameOpen, setNameOpen] = useState(!draft.name);
  const [basisOpen, setBasisOpen] = useState(false), [error, setError] = useState("");
  const nameRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const { showDialog, closeDialog } = useDialogs();
  const contribution = (key: RecipeKey) => positive(draft.amount) && draft.perGram[key] !== undefined ? draft.perGram[key]! * Number(draft.amount) : undefined;
  const energy = contribution("calories");
  const short = (value: number | undefined, digits = 1) => value === undefined ? "—" : String(Math.round(value * 10 ** digits) / 10 ** digits);
  const basisLabel = (basis: Basis) => basis === "portion" ? `This amount (${draft.amount || "—"} g)` : basis === "per100g" ? "100 g" : "1 g";
  const reference = draft.basis === "portion" ? Number(draft.amount) : draft.basis === "per100g" ? 100 : 1;
  const editValue = (key: RecipeKey, text: string) => {
    if (!positive(draft.amount) && draft.basis === "portion") { setError("Add the ingredient amount first."); return; }
    const perGram = { ...draft.perGram };
    if (text.trim() === "" || !Number.isFinite(Number(text))) delete perGram[key]; else perGram[key] = Number(text) / reference;
    onChange({ ...draft, perGram, values: { ...draft.values, [key]: text }, nutritionEdited: true }); setError("");
  };
  const changeBasis = (basis: Basis) => {
    if (ingredientDraftError({ ...draft, name: draft.name || "Ingredient" })) { setError("Check the amount and nutrition values before changing the reference."); return; }
    onChange({ ...draft, basis, values: displayed(draft, basis === "portion" ? Number(draft.amount) : basis === "per100g" ? 100 : 1) });
    setBasisOpen(false); setError("");
  };
  const chooseBasis = () => {
    if (ingredientDraftError({ ...draft, name: draft.name || "Ingredient" })) { setError("Check the amount and nutrition values before changing the reference."); return; }
    const optionLabel = (basis: Basis) => `Ingredient values ${basis === "portion" ? "this amount" : basis === "per100g" ? "per 100 g" : "per gram"}`;
    setBasisOpen(true);
    showDialog({ title: "Values for", description: "Choose the amount shown in the nutrition fields.", initialFocusLabel: optionLabel(draft.basis), onDismiss: () => setBasisOpen(false),
      content: <View style={{ gap: 10 }}><View accessibilityRole="radiogroup" accessibilityLabel="Ingredient nutrition reference" style={s.options}>{(["portion", "per100g", "perGram"] as const).map(basis => <Pressable key={basis} accessibilityRole="radio" accessibilityLabel={optionLabel(basis)} accessibilityState={{ checked: draft.basis === basis }} onPress={() => { changeBasis(basis); closeDialog(); }} style={[s.option, draft.basis === basis && { backgroundColor: "#FFF0E6" }]}>
        <Text style={s.optionText}>{basisLabel(basis)}</Text>{draft.basis === basis && <Check strokeWidth={1.5} size={16} color={c.ink} />}
      </Pressable>)}</View><Pressable accessibilityRole="button" accessibilityLabel="Cancel nutrition reference" onPress={closeDialog} style={s.option}><Text style={[s.optionText, { color: c.ink, textAlign: "center", flex: 1 }]}>Cancel</Text></Pressable></View> });
  };
  return <View style={[s.card, expanded && s.expanded]} testID={`ingredient-card-${draft.id}`}>
    <Pressable accessibilityRole="button" accessibilityLabel={`Edit ingredient ${draft.name || "New ingredient"}`} accessibilityState={{ expanded }} onPress={onToggle} style={[s.heading, expanded && s.openHeading]}>
      <View style={[s.avatar, /butter|spread/i.test(draft.name) && { backgroundColor: "#FFF0E6" }]}><Text style={s.initials}>{draft.name.split(" ").map(word => word[0] ?? "").slice(0, 2).join("").toUpperCase() || "+"}</Text></View>
      <View style={{ flex: 1, gap: 4, minWidth: 0 }}><Text style={s.name}>{draft.name || "New ingredient"}</Text><Text style={s.caption}>{short(energy, 0)} kcal{draft.inferred && !draft.quantityEdited ? " · Estimated amount" : ""}</Text></View>
      {!expanded && <Text style={s.weight}>{draft.amount || "—"}<Text style={s.caption}> g</Text></Text>}
      {expanded ? <ChevronUp size={15} color="#686868" /> : <ChevronDown strokeWidth={1.5} size={15} color="#686868" />}
    </Pressable>
    {expanded && <View style={s.panel}>
      {nameOpen && <ReviewField label="Ingredient name" value={draft.name} inputRef={nameRef} onChange={name => onChange({ ...draft, name, nutritionEdited: true })} placeholder="e.g. Peanut butter" />}
      <View style={s.amountRow}><View style={{ width: 132 }}><ReviewField label="Amount" accessibilityLabel="Ingredient quantity" value={draft.amount} onChange={amount => { onChange(changeIngredientAmount(draft, amount)); setError(""); }} numeric unit="g" /></View>
        <View style={s.energy}><Text style={s.caption}>For this amount</Text><Text style={s.energyValue}>{short(energy, 0)}<Text style={s.caption}> kcal</Text></Text></View></View>
      {draft.inferred && <View style={s.assumption}><Info strokeWidth={1.5} size={12} color="#686868" /><Text style={s.assumptionText}>{draft.quantityEdited ? "Amount adjusted by you." : draft.assumption || "Amount estimated from the photo."}</Text></View>}
      <View style={s.nutritionHeading}><Text style={s.caption}>{nutritionOpen ? "Nutrition values" : `Nutrition for ${draft.amount || "—"} g`}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel={`${nutritionOpen ? "Close" : "Edit"} nutrition for ingredient ${draft.name || "New ingredient"}`} accessibilityState={{ expanded: nutritionOpen }} onPress={() => { setNutritionOpen(!nutritionOpen); setBasisOpen(false); }} style={s.edit}>
          {nutritionOpen ? <X strokeWidth={1.5} size={13} color={c.ink} /> : <Pencil strokeWidth={1.5} size={13} color={c.ink} />}<Text style={s.editText}>{nutritionOpen ? "Close editor" : "Edit nutrition"}</Text>
        </Pressable></View>
      {nutritionOpen ? <View style={s.nutritionEditor}>
        <Text style={u.label}>Values for</Text>
        <Pressable accessibilityRole="button" accessibilityLabel={`Ingredient nutrition reference, ${basisLabel(draft.basis)}`} accessibilityState={{ expanded: basisOpen }} onPress={chooseBasis} style={s.select}>
          <Text style={s.selectText}>{basisLabel(draft.basis)}</Text><ChevronDown strokeWidth={1.5} size={16} color={c.ink} />
        </Pressable>
        <NutritionFields values={draft.values} onChange={editValue} prefix="Ingredient " perGram={draft.basis === "perGram"} compact />
      </View> : <View style={s.macros}>{([ ["protein", "Protein"], ["carbs", "Carbs"], ["fat", "Fat"], ["fiber", "Fiber"] ] as const).map(([key, label], index) => <View key={key} style={[s.macro, index > 0 && s.macroBorder]}><Text style={s.macroLabel}>{label}</Text><Text style={s.macroValue}>{short(contribution(key))}<Text style={s.macroLabel}> g</Text></Text></View>)}</View>}
      {Boolean(error) && <Text accessibilityRole="alert" style={u.error}>{error}</Text>}
      <View style={s.utilities}><Pressable accessibilityRole="button" accessibilityLabel={`Edit name for ingredient ${draft.name || "New ingredient"}`} accessibilityState={{ expanded: nameOpen }} onPress={() => { setNameOpen(!nameOpen); if (!nameOpen) setTimeout(() => nameRef.current?.focus(), 50); }} style={s.utility}><Pencil strokeWidth={1.5} size={13} color="#686868" /><Text style={s.utilityText}>{nameOpen ? "Close name editor" : "Edit name"}</Text></Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel={`Remove ingredient ${draft.name || "New ingredient"}`} onPress={onRemove} style={s.utility}><Trash2 strokeWidth={1.5} size={13} color="#686868" /><Text style={[s.utilityText, { color: "#686868" }]}>Remove</Text></Pressable></View>
    </View>}
  </View>;
}
const s = StyleSheet.create({
  card: { borderWidth: 1, borderColor: "#FFF0E6", borderRadius: 13, overflow: "hidden", backgroundColor: c.paper }, expanded: { borderColor: c.line },
  heading: { flexDirection: "row", alignItems: "center", gap: 10, padding: 13, minHeight: 76 }, openHeading: { backgroundColor: c.subtle, borderBottomWidth: 1, borderBottomColor: "#FFF0E6" },
  avatar: { width: 34, height: 36, borderRadius: 10, backgroundColor: "#FFF0E6", alignItems: "center", justifyContent: "center" }, initials: { fontFamily: f.medium, fontSize: 12, color: "#686868" },
  name: { fontFamily: f.semibold, fontSize: 14, lineHeight: 20, color: c.ink }, caption: { fontFamily: f.regular, fontSize: 12, lineHeight: 16, color: "#686868" }, weight: { fontFamily: f.semibold, fontSize: 12, color: "#686868" },
  panel: { paddingHorizontal: 12, paddingTop: 17, gap: 12 }, amountRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-end", gap: 12 }, energy: { alignItems: "flex-end", gap: 7, paddingBottom: 5, flex: 1 }, energyValue: { fontFamily: f.semibold, fontSize: 23, lineHeight: 31, color: c.ink },
  assumption: { flexDirection: "row", alignItems: "flex-start", gap: 6 }, assumptionText: { flex: 1, fontFamily: f.regular, fontSize: 12, lineHeight: 17, color: "#686868" },
  nutritionHeading: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 5 }, edit: { flexDirection: "row", alignItems: "center", gap: 4, minHeight: 44 }, editText: { fontFamily: f.semibold, fontSize: 12, color: c.ink },
  macros: { flexDirection: "row", borderWidth: 1, borderColor: c.cardEdge, borderRadius: 9, backgroundColor: c.subtle, paddingVertical: 12 }, macro: { flex: 1, alignItems: "center", gap: 5, minWidth: 0 }, macroBorder: { borderLeftWidth: 1, borderLeftColor: "#FFF0E6" }, macroLabel: { fontFamily: f.regular, fontSize: 12, color: "#686868" }, macroValue: { fontFamily: f.semibold, fontSize: 16, color: "#242424" },
  nutritionEditor: { padding: 11, borderWidth: 1, borderColor: c.cardEdge, borderRadius: 10, backgroundColor: c.subtle, gap: 12 }, select: { borderWidth: 1, borderColor: c.line, borderRadius: 7, paddingHorizontal: 10, minHeight: 46, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 5, backgroundColor: c.paper }, selectText: { flex: 1, fontFamily: f.regular, fontSize: 16, color: "#686868" }, options: { borderWidth: 1, borderColor: "#FFF0E6", borderRadius: 8, backgroundColor: c.paper, padding: 4 }, option: { minHeight: 44, paddingHorizontal: 8, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }, optionText: { fontFamily: f.regular, fontSize: 14, color: c.ink },
  utilities: { borderTopWidth: 1, borderTopColor: c.line, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8, marginTop: 2 }, utility: { minHeight: 46, flexDirection: "row", alignItems: "center", gap: 5 }, utilityText: { fontFamily: f.regular, fontSize: 12, color: "#686868" },
});
