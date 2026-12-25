import React, { useEffect, useRef, useState } from "react";
import { ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { MotionPressable as Pressable } from "./Motion";
import { ChevronDown, ChevronUp, Plus } from "lucide-react-native";
import { colors as c, fonts as f } from "../theme";
import { foodPortionValues, nutritionText } from "../nutrition";
import { recipeKeys, recipeNutrition, scaleRecipe } from "../recipes";
import type { RecipeKey } from "../recipes";
import type { FoodEditorProps } from "./FoodEditor";
import { NutritionFields, RemoveFoodAction, SearchFoodAction, ReviewButton, ReviewField, ReviewHeader, u } from "./FoodReviewUI";
import { FoodEditorHeader } from "./FoodEditorHeader";
import { changeIngredientAmount, IngredientEditor, ingredientDraft, ingredientDraftError, ingredientFromDraft } from "./IngredientEditor";
import type { IngredientDraft } from "./IngredientEditor";

export function RecipeFoodEditor({ row, catalog, image, adding, focusField, onApply, onBack, onRemove, actionTitle, onChooseFood, onReplace }: FoodEditorProps) {
  const [drafts, setDrafts] = useState(() => {
    const recipe = Math.abs(recipeNutrition(row.recipe!).grams - Number(row.grams)) > 0.000001 ? scaleRecipe(row.recipe!, Number(row.grams)) : row.recipe!;
    return recipe.ingredients.map((ingredient, index) => ingredientDraft(ingredient, String(index)));
  });
  const [name, setName] = useState(row.name), [grams, setGrams] = useState(row.grams);
  const [override, setOverride] = useState(row.mode === "manual"), [edited, setEdited] = useState(Boolean(row.recipe!.edited) || Math.abs(recipeNutrition(row.recipe!).grams - Number(row.grams)) > 0.000001);
  const [overrides, setOverrides] = useState(() => { const values = foodPortionValues(row, catalog); return Object.fromEntries(recipeKeys.map(key => [key, values[key] === undefined ? "" : nutritionText(values[key]!)])) as Record<RecipeKey, string>; });
  const [note, setNote] = useState(row.manual?.sourceNote ?? row.recipe?.note ?? ""), [notesOpen, setNotesOpen] = useState(false), [error, setError] = useState("");
  const [expanded, setExpanded] = useState<string | null>(drafts.length === 1 && (!drafts[0].name || !Object.keys(drafts[0].perGram).length) ? drafts[0].id : null);
  const nextId = useRef(drafts.length), fieldRef = useRef<React.ComponentRef<typeof TextInput>>(null), lastWeight = useRef(Number(row.grams));
  const recipe = { ...row.recipe!, ingredients: drafts.map(ingredientFromDraft), edited };
  const calculated = recipeNutrition(recipe);
  const values = override ? overrides : Object.fromEntries(recipeKeys.map(key => [key, calculated.totals[key] === undefined ? "" : nutritionText(calculated.totals[key]!)])) as Record<RecipeKey, string>;
  useEffect(() => { if (!focusField) return; const timer = setTimeout(() => fieldRef.current?.focus(), 150); return () => clearTimeout(timer); }, [focusField]);
  const updateDrafts = (next: IngredientDraft[]) => {
    const changed = JSON.stringify(next.map(ingredientFromDraft)) !== JSON.stringify(drafts.map(ingredientFromDraft));
    setDrafts(next); if (changed) setEdited(true); setError("");
    const validAmounts = next.every(draft => draft.amount.trim() !== "" && Number.isFinite(Number(draft.amount)) && Number(draft.amount) > 0);
    const weight = validAmounts ? next.reduce((sum, draft) => sum + Number(draft.amount), 0) : 0;
    setGrams(weight > 0 ? nutritionText(weight) : ""); if (weight > 0) lastWeight.current = weight;
  };
  const changeWeight = (text: string) => {
    const weight = Number(text), previous = drafts.reduce((sum, draft) => sum + (Number(draft.amount) || 0), 0);
    if (Number.isFinite(weight) && weight > 0 && previous > 0) {
      setDrafts(drafts.map(draft => changeIngredientAmount(draft, nutritionText(Number(draft.amount) * weight / previous)))); setEdited(true);
      if (override && lastWeight.current > 0) setOverrides(Object.fromEntries(recipeKeys.map(key => [key, overrides[key].trim() !== "" && Number.isFinite(Number(overrides[key])) ? nutritionText(Number(overrides[key]) * weight / lastWeight.current) : overrides[key]])) as Record<RecipeKey, string>);
      lastWeight.current = weight;
    }
    setGrams(text);
  };
  const apply = () => {
    const weight = Number(grams), invalid = drafts.map(ingredientDraftError).find(Boolean);
    if (!name.trim()) { setError("Add a food name."); return; }
    if (!Number.isFinite(weight) || weight <= 0 || weight > 2000) { setError("Enter a portion between 1 and 2,000 g."); return; }
    if (invalid || !calculated.valid) { setError(invalid || "Check ingredient quantities and nutrition. A dish needs 1–12 ingredients and a total weight up to 2,000 g."); return; }
    if (override && recipeKeys.some(key => values[key].trim() !== "" && (!Number.isFinite(Number(values[key])) || Number(values[key]) < 0 || Number(values[key]) > (key === "calories" ? 10000 : 2000)))) { setError("Enter valid nutrition values of zero or more."); return; }
    onApply({ ...row, name: name.trim(), grams: nutritionText(weight), foodId: null, nutritionBasis: undefined,
      mode: override ? "manual" : "recipe", recipe: { ...recipe, note: note.trim(), edited: edited || name.trim() !== row.name },
      manual: override ? { basis: "serving", servingGrams: nutritionText(weight), ...values, sourceNote: note.trim() || "Dish totals overridden by you" } : undefined });
  };
  return <View style={u.page}>
    <ReviewHeader title={adding ? "Add food" : "Edit food"} onBack={onBack} action={onRemove ? <RemoveFoodAction onPress={onRemove} /> : onChooseFood ? <SearchFoodAction onPress={onChooseFood} /> : undefined} />
    <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentContainerStyle={s.scroll}>
      <FoodEditorHeader name={name} onNameChange={setName} grams={grams} onGramsChange={changeWeight} image={image} source={row.reusedFrom ? "history" : row.recipe?.model ? "photo" : "manual"} hasIngredients />
      <View style={s.totals}><View style={u.between}><Text style={s.heading}>Dish totals</Text><Text style={s.fine}>{override ? "Custom totals" : "From ingredients"}</Text></View>
        <NutritionFields values={values} onChange={(key, text) => { setOverrides({ ...values, [key]: text }); setOverride(true); }} focusField={focusField} fieldRef={fieldRef} />
        {override && <View style={s.override}><Text style={s.overrideText}>Your totals are in use.</Text><Pressable accessibilityRole="button" onPress={() => setOverride(false)} style={s.reset}><Text style={s.resetText}>Use ingredient totals</Text></Pressable></View>}
      </View>
      <View style={{ gap: 11 }}><View style={u.between}><Text style={s.heading}>Ingredients ({drafts.length})</Text><Pressable accessibilityRole="button" accessibilityLabel="Add ingredient" disabled={drafts.length >= 12} onPress={() => { const next = ingredientDraft({ name: "", grams: 100, perGram: {}, inferred: false, assumption: "", nutritionEdited: true }, String(nextId.current++)); updateDrafts([...drafts, next]); setExpanded(next.id); }} style={s.add}><Plus strokeWidth={1.5} size={15} color={c.ink} /><Text style={s.addText}>Add</Text></Pressable></View>
        {override && <Text style={s.overrideText}>Ingredient edits won’t replace your custom totals.</Text>}
        {drafts.map(draft => <IngredientEditor key={draft.id} draft={draft} expanded={expanded === draft.id} onToggle={() => setExpanded(expanded === draft.id ? null : draft.id)}
          onChange={next => updateDrafts(drafts.map(previous => previous.id === draft.id ? next : previous))} onRemove={() => { updateDrafts(drafts.filter(previous => previous.id !== draft.id)); setExpanded(null); }} />)}
        {!drafts.length && <Text style={u.small}>Add an ingredient to build this food.</Text>}
      </View>
      <View><Pressable accessibilityRole="button" accessibilityLabel="Notes & source" accessibilityState={{ expanded: notesOpen }} onPress={() => setNotesOpen(!notesOpen)} style={s.notesToggle}><Text style={u.small}>Notes & source</Text>{notesOpen ? <ChevronUp size={15} color={c.secondary} /> : <ChevronDown strokeWidth={1.5} size={15} color={c.secondary} />}</Pressable>
        {notesOpen && <View style={{ gap: 12, paddingTop: 13 }}><ReviewField label="Source or notes" value={note} onChange={setNote} placeholder="Add a note" optional maxLength={240} multiline /><Text style={s.fine}>{row.recipe?.model ? "Nutrition estimated from your meal photo." : "Nutrition entered by you."}</Text></View>}
      </View>
      {onReplace && <Pressable accessibilityRole="button" accessibilityLabel={"Replace food " + row.name} onPress={onReplace} style={{ minHeight: 44, justifyContent: "center", alignSelf: "flex-start" }}><Text style={{ fontFamily: f.semibold, fontSize: 14, color: c.ink, textDecorationLine: "underline" }}>Replace with another food</Text></Pressable>}
    </ScrollView>
    <View style={u.footer}>{Boolean(error) && <Text accessibilityRole="alert" style={[u.error, { marginBottom: 10 }]}>{error}</Text>}<ReviewButton title={actionTitle ?? (adding ? "Add food to meal" : "Save changes")} onPress={apply} /></View>
  </View>;
}
const s = StyleSheet.create({
  scroll: { padding: 20, paddingTop: 5, paddingBottom: 26, gap: 19 },
  fine: { fontFamily: f.regular, fontSize: 12, lineHeight: 17, color: "#686868" }, heading: { fontFamily: f.semibold, fontSize: 15, lineHeight: 22, color: c.ink }, totals: { borderTopWidth: 1, borderTopColor: c.line, paddingTop: 15, gap: 13 },
  override: { paddingHorizontal: 11, paddingVertical: 6, borderRadius: 8, backgroundColor: "#FFFFFF", borderWidth: 1, borderColor: "#FFF0E6", flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }, overrideText: { flexShrink: 1, fontFamily: f.regular, fontSize: 12, lineHeight: 17, color: "#686868" }, reset: { minHeight: 44, justifyContent: "center" }, resetText: { fontFamily: f.medium, fontSize: 12, color: "#686868", textDecorationLine: "underline" }, add: { minHeight: 44, flexDirection: "row", gap: 4, alignItems: "center", paddingHorizontal: 4 }, addText: { fontFamily: f.medium, fontSize: 12, color: c.ink }, notesToggle: { minHeight: 47, borderBottomWidth: 1, borderBottomColor: c.line, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
});
