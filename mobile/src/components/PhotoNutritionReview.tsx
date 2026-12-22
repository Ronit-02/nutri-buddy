import React, { useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import type { ImageSourcePropType } from "react-native";
import { Camera, ChevronRight, Plus, Search, X } from "lucide-react-native";
import type { Meal } from "../data";
import { colors as c, fonts as f } from "../theme";
import { foodFromHistory, newManualFood, reviewedNutrition } from "../nutrition";
import type { FoodRecord, NutrientKey, ReviewedFood } from "../nutrition";
import { MealReviewCards } from "./MealReviewCards";
import { FoodThumbnail } from "./FoodThumbnail";
import { FoodEditor } from "./FoodEditor";
import { ReviewButton, ReviewHeader, u } from "./FoodReviewUI";

type Page = { type: "review" } | { type: "picker"; index: number | null } |
  { type: "editor"; index: number | null; row: ReviewedFood; from: "review" | "picker" | "preview"; focusField?: NutrientKey };
type Props = {
  catalog: FoodRecord[]; rows: ReviewedFood[]; onChange: (rows: ReviewedFood[]) => void; disabled: boolean;
  photo?: ImageSourcePropType; meals: Meal[]; currentMealId?: string; name: string; category: string;
  onBack: () => void; onSave: (pending: boolean) => void; saveError: string;
  libraryUnavailable?: boolean; libraryLoading?: boolean; onRequestCatalog: () => void;
  initialOpenIngredients?: boolean; backHandlerRef: { current: (() => boolean) | null };
  editingCompleted?: boolean; onCancel?: () => void;
};
const newIngredientFood = (name = "", grams = "100"): ReviewedFood => ({ name, grams, foodId: null, notes: "", origin: "manual", mode: "recipe", recipe: {
  ingredients: [{ name, grams: Number(grams), perGram: {}, inferred: false, assumption: "", nutritionEdited: true }],
} });

export function PhotoNutritionReview({ catalog, rows, onChange, disabled, photo, meals, currentMealId, name, category,
  onBack, onSave, saveError, libraryUnavailable = false, libraryLoading = false, onRequestCatalog, initialOpenIngredients = false, backHandlerRef, editingCompleted = false, onCancel }: Props) {
  const [page, setPage] = useState<Page>(initialOpenIngredients ? { type: "editor", index: null, row: photo ? newIngredientFood() : newManualFood(), from: "preview" } : { type: "review" });
  const [tab, setTab] = useState<"foods" | "meals">("foods");
  const [query, setQuery] = useState("");
  const [removed, setRemoved] = useState<{ row: ReviewedFood; index: number } | null>(null);
  const [searchFocused, setSearchFocused] = useState(false);
  const history = useMemo(() => meals.filter(meal => meal.id !== currentMealId).slice().sort((a, b) => b.loggedAt.localeCompare(a.loggedAt))
    .map(meal => ({ meal, foods: (meal.items ?? []).flatMap((_, index) => { const row = foodFromHistory(meal, index); return row ? [row] : []; }) }))
    .filter(group => group.foods.length), [meals, currentMealId]);
  const tokens = query.trim().toLowerCase().split(/\s+/);
  const matches = (text: string) => tokens.every(token => text.toLowerCase().includes(token));
  const foods = catalog.filter(food => matches(`${food.name} ${food.notes} ${(food.aliases ?? []).join(" ")}`));
  const previousMeals = history.map(group => ({ ...group, foods: group.foods.filter(row => matches(`${row.name} ${group.meal.name}`)) })).filter(group => group.foods.length);
  const rowImage = (row: ReviewedFood) => row.reusedFrom ? meals.find(meal => meal.id === row.reusedFrom!.mealId)?.image : row.origin !== "manual" ? photo : undefined;
  const closeSubpage = () => rows.length ? setPage({ type: "review" }) : onBack();
  const goBack = () => page.type === "editor" && page.from === "preview" ? onBack() : page.type === "editor" && page.from === "picker" ? setPage({ type: "picker", index: page.index }) : closeSubpage();
  useEffect(() => {
    backHandlerRef.current = () => { if (page.type === "review") return false; goBack(); return true; };
    return () => { backHandlerRef.current = null; };
  });
  useEffect(() => { if (!removed) return; const timer = setTimeout(() => setRemoved(null), 6000); return () => clearTimeout(timer); }, [removed]);
  const openPicker = (index: number | null) => {
    setQuery(""); setTab("foods"); setPage({ type: "picker", index });
    if (!catalog.length && !libraryLoading) onRequestCatalog();
  };
  const openEditor = (index: number, focusField?: NutrientKey) => setPage({ type: "editor", index, row: rows[index], from: "review", focusField });
  const selectFood = (row: ReviewedFood) => {
    if (page.type !== "picker") return;
    const original = page.index === null ? undefined : rows[page.index];
    setPage({ type: "editor", index: page.index, from: "picker", row: { ...row, grams: original?.grams ?? row.grams, origin: original?.origin ?? "manual" } });
  };
  const createFood = () => {
    if (page.type !== "picker") return;
    const original = page.index === null ? undefined : rows[page.index];
    setPage({ type: "editor", index: page.index, from: "picker", row: {
      ...newIngredientFood(query.trim() || original?.name || "", original?.grams ?? "100"), origin: original?.origin ?? "manual",
    } });
  };
  const applyFood = (row: ReviewedFood) => {
    if (page.type !== "editor") return;
    onChange(page.index === null ? [...rows, row] : rows.map((previous, index) => index === page.index ? row : previous));
    setPage({ type: "review" });
  };
  const result = (row: ReviewedFood, detail: string, image?: ImageSourcePropType, energy?: number, resultKey?: string) =>
    <Pressable key={resultKey ?? row.foodId ?? row.name}
      accessibilityRole="button" accessibilityLabel={`Use ${row.name}${row.reusedFrom ? ` from ${row.reusedFrom.mealName}` : ""}`}
      onPress={() => selectFood(row)} style={s.result}>
      <FoodThumbnail image={image} foodId={row.foodId} name={row.name} size={53} photoLabel="Previous meal photo" />
      <View style={{ flex: 1, gap: 4 }}><Text style={s.resultName}>{row.name}</Text><Text style={s.resultDetail}>{detail}</Text></View>
      <View style={{ alignItems: "flex-end", gap: 3 }}><Text style={s.resultEnergy}>{energy ?? "—"}</Text><Text style={s.tiny}>kcal</Text></View>
      <ChevronRight size={16} color="#607A67" />
    </Pressable>;

  return <View style={u.page}>
    {page.type === "editor" ? <FoodEditor key={`${page.index ?? "new"}:${page.row.reusedFrom?.mealId ?? page.row.foodId ?? "custom"}`}
      row={page.row} catalog={catalog} image={rowImage(page.row)} adding={page.index === null} focusField={page.focusField}
      actionTitle={page.from === "picker" && page.index !== null ? "Replace food" : undefined}
      onChooseFood={page.from === "preview" ? () => openPicker(null) : undefined}
      onApply={applyFood} onBack={goBack} onClose={closeSubpage}
      onRemove={page.index === null || page.from === "picker" ? undefined : () => { setRemoved({ row: rows[page.index!], index: page.index! }); onChange(rows.filter((_, index) => index !== page.index)); setPage({ type: "review" }); }} />
      : page.type === "picker" ? <View style={u.page}>
        <ReviewHeader title={page.index === null ? "Add food" : "Replace food"} onBack={closeSubpage} onClose={closeSubpage} />
        <Text style={[u.small, { marginHorizontal: 20, marginBottom: 13 }]}>{page.index === null ? "Choose a food or add the ingredients." : `Replacing ${rows[page.index]?.name}`}</Text>
        <View style={s.searchZone}>
          <Text style={u.label}>Search {tab === "foods" ? "foods" : "your meals"}</Text>
          <View style={[s.searchBox, searchFocused && { borderColor: c.accent }]}><Search size={19} color="#4A6552" />
            <TextInput accessibilityLabel={tab === "foods" ? "Search foods" : "Search your meals"} autoFocus value={query} onChangeText={setQuery}
              maxLength={100} onFocus={() => setSearchFocused(true)} onBlur={() => setSearchFocused(false)} underlineColorAndroid="transparent"
              placeholder={tab === "foods" ? "Try rice, yogurt, banana…" : "Search meal or food name…"} placeholderTextColor="#6D7E70" style={s.searchInput} />
            {Boolean(query) && <Pressable accessibilityRole="button" accessibilityLabel="Clear search" onPress={() => setQuery("")} style={s.clear}><X size={17} color={c.secondary} /></Pressable>}
          </View>
          <View style={s.tabs} accessibilityRole="tablist">
            {(["foods", "meals"] as const).map(option => <Pressable key={option} accessibilityRole="tab" accessibilityLabel={option === "foods" ? "Foods" : "My meals"}
              accessibilityState={{ selected: tab === option }} onPress={() => setTab(option)} style={[s.tab, tab === option && s.selectedTab]}>
              <Text style={[s.tabText, tab === option && { color: c.accentDark }]}>{option === "foods" ? "Foods" : "My meals"}</Text>
            </Pressable>)}
          </View>
        </View>
        <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentContainerStyle={s.results}>
          {tab === "foods" ? <>
            <Text style={s.eyebrow}>FOOD LIBRARY</Text>
            <Text style={[s.tiny, { marginBottom: 8 }]}>Example food photos · Nutrition per 100 g</Text>
            {libraryLoading && !catalog.length ? <View style={s.empty}><ActivityIndicator color={c.accent} /><Text style={u.body}>Loading the food library…</Text></View>
              : !foods.length ? <View style={s.empty}><Search size={30} color="#7C957A" /><Text style={s.emptyTitle}>{libraryUnavailable ? "Food library unavailable" : "No matching food yet"}</Text>
                <Text style={[u.body, { textAlign: "center" }]}>{libraryUnavailable ? "Your previous meals and manual entry are still available." : "Try another name, check My meals, or create this food yourself."}</Text>
                {libraryUnavailable && <ReviewButton title="Try loading foods again" secondary onPress={onRequestCatalog} />}</View>
                : foods.map(food => result({ name: food.name, foodId: food.id, grams: "100", notes: food.notes, mode: "catalog", origin: "manual", nutritionBasis: food }, `${food.notes}\n100 g portion`, undefined, food.per100g.calories))}
          </> : <>
            <Text style={[u.small, { marginVertical: 15 }]}>Copy a food you’ve logged before, then adjust its portion. Your original meal stays unchanged.</Text>
            {!previousMeals.length ? <View style={s.empty}><Camera size={32} color="#7C957A" /><Text style={s.emptyTitle}>{history.length ? "No saved meal matches" : "Your meals will appear here"}</Text>
              <Text style={[u.body, { textAlign: "center" }]}>{history.length ? "Try a different meal or food name, or check Foods." : "Foods from meals with completed nutrition will be ready to reuse, along with their photos."}</Text></View>
              : previousMeals.map(group => <View key={group.meal.id}>
                <View style={s.mealGroup}><FoodThumbnail image={group.meal.image} name={group.meal.name} size={44} photoLabel="Previous meal photo" />
                  <View style={{ flex: 1, gap: 3 }}><Text style={s.groupName}>{group.meal.name}</Text><Text style={s.tiny}>{new Date(group.meal.loggedAt).toLocaleDateString(undefined, { month: "short", day: "numeric" })} · {group.meal.category}</Text></View>
                </View>
                {group.foods.map((row, index) => result(row, `${row.grams} g last logged`, group.meal.image, reviewedNutrition([row], catalog).totals.calories, `${group.meal.id}:${index}`))}
              </View>)}
          </>}
        </ScrollView>
        <View style={u.footer}><ReviewButton title="Add ingredients" secondary onPress={createFood} icon={<Plus size={18} color={c.accentDark} />} /></View>
      </View> : <MealReviewCards rows={rows} catalog={catalog} photo={photo} name={name} category={category} disabled={disabled} saveError={saveError} rowImage={rowImage} editingCompleted={editingCompleted} onCancel={onCancel}
        onBack={onBack} onSave={onSave} onAdd={() => openPicker(null)} onEdit={openEditor} onReplace={openPicker} removed={Boolean(removed)}
        onUndo={() => { if (!removed) return; const restored = [...rows]; restored.splice(Math.min(removed.index, restored.length), 0, removed.row); onChange(restored); setRemoved(null); }} />}
  </View>;
}

const s = StyleSheet.create({
  searchZone: { paddingHorizontal: 20, gap: 8 },
  searchBox: { flexDirection: "row", alignItems: "center", gap: 9, minHeight: 50, backgroundColor: "#F4F7F2", borderWidth: 1, borderColor: "#C5D5C7", borderRadius: 10, paddingLeft: 12 },
  searchInput: { fontFamily: f.regular, fontSize: 16, color: c.ink, flex: 1, minWidth: 0, paddingVertical: 12, paddingRight: 8, outlineWidth: 0 },
  clear: { width: 39, minHeight: 44, alignItems: "center", justifyContent: "center" },
  tabs: { flexDirection: "row", gap: 20, borderBottomWidth: 1, borderBottomColor: c.line, marginTop: 3 },
  tab: { flex: 1, minHeight: 48, alignItems: "center", justifyContent: "center", borderBottomWidth: 2, borderBottomColor: "transparent" },
  selectedTab: { borderBottomColor: c.accent },
  tabText: { fontFamily: f.medium, fontSize: 13, color: "#607064" },
  results: { paddingHorizontal: 20, paddingBottom: 24 },
  eyebrow: { fontFamily: f.semibold, fontSize: 10, letterSpacing: 1.2, color: "#617362", marginTop: 20, marginBottom: 7 },
  tiny: { fontFamily: f.regular, fontSize: 11, lineHeight: 16, color: "#617565" },
  result: { flexDirection: "row", gap: 9, alignItems: "center", paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: "#E8EDE7" },
  resultName: { fontFamily: f.semibold, fontSize: 14, lineHeight: 20, color: c.ink },
  resultDetail: { fontFamily: f.regular, fontSize: 11, lineHeight: 17, color: "#607264" },
  resultEnergy: { fontFamily: f.semibold, fontSize: 13, color: "#344E3C" },
  empty: { alignItems: "center", paddingVertical: 36, paddingHorizontal: 9, gap: 13 },
  emptyTitle: { fontFamily: f.semibold, fontSize: 20, lineHeight: 27, color: c.ink, textAlign: "center", letterSpacing: -0.5 },
  mealGroup: { flexDirection: "row", alignItems: "center", gap: 10, paddingTop: 18, paddingBottom: 5 },
  groupName: { fontFamily: f.semibold, fontSize: 13, color: c.ink, lineHeight: 19 },
  failure: { borderRadius: 15, borderWidth: 1, borderColor: "#DFE8D7", backgroundColor: "#F6F8F2", padding: 20, gap: 17, alignItems: "stretch", marginVertical: 5 },
});
