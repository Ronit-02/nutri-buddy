import React, { useEffect, useMemo, useState } from "react";
import { ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { MotionPressable as Pressable } from "./Motion";
import type { ImageSourcePropType } from "react-native";
import { Camera, Plus, Search, X } from "lucide-react-native";
import type { Meal } from "../data";
import { colors as c, fonts as f } from "../theme";
import { formatAmount } from "../format";
import { LoadingDots } from "./Loading";
import { foodFromHistory, newManualFood, reviewedNutrition } from "../nutrition";
import type { FoodRecord, NutrientKey, ReviewedFood } from "../nutrition";
import { MealReviewCards } from "./MealReviewCards";
import { FoodPicture, foodPicture } from "./FoodPicture";
import { foodPortions } from "../portions";
import { FoodEditor } from "./FoodEditor";
import { ReviewButton, ReviewHeader, u } from "./FoodReviewUI";
import { Segmented } from "./DesignSystem";

type Page = { type: "review" } | { type: "picker"; index: number | null } |
  { type: "editor"; index: number | null; row: ReviewedFood; from: "review" | "picker" | "preview"; focusField?: NutrientKey };
type Props = {
  catalog: FoodRecord[]; rows: ReviewedFood[]; onChange: (rows: ReviewedFood[]) => void; disabled: boolean;
  photo?: ImageSourcePropType; meals: Meal[]; currentMealId?: string; name: string; category: string;
  onBack: () => void; onSave: (pending: boolean) => void; saveError: string;
  libraryUnavailable?: boolean; libraryLoading?: boolean; onRequestCatalog: () => void;
  initialPicker?: boolean; details?: React.ReactNode; initialOpenIngredients?: boolean; backHandlerRef: { current: (() => boolean) | null };
  editingCompleted?: boolean; onCancel?: () => void;
  autoName: string; onNameChange: (name: string) => void; onExit: () => void;
};
const newIngredientFood = (name = "", grams = "100"): ReviewedFood => ({ name, grams, foodId: null, notes: "", origin: "manual", mode: "recipe", recipe: {
  ingredients: [{ name, grams: Number(grams), perGram: {}, inferred: false, assumption: "", nutritionEdited: true }],
} });

export function PhotoNutritionReview({ catalog, rows, onChange, disabled, photo, meals, currentMealId, name,
  onBack, onSave, saveError, initialPicker = false, details, libraryUnavailable = false, libraryLoading = false, onRequestCatalog, initialOpenIngredients = false, backHandlerRef, editingCompleted = false, onCancel, autoName, onNameChange, onExit }: Props) {
  const [page, setPage] = useState<Page>(initialPicker ? { type: "picker", index: null } : initialOpenIngredients ? { type: "editor", index: null, row: photo ? newIngredientFood() : newManualFood(), from: "preview" } : { type: "review" });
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
      ...(photo ? newIngredientFood(query.trim() || original?.name || "", original?.grams ?? "100") : { ...newManualFood(), name: query.trim() || original?.name || "", grams: original?.grams ?? "100" }), origin: original?.origin ?? "manual",
    } });
  };
  const applyFood = (row: ReviewedFood) => {
    if (page.type !== "editor") return;
    onChange(page.index === null ? [...rows, row] : rows.map((previous, index) => index === page.index ? row : previous));
    setPage({ type: "review" });
  };
  const result = (row: ReviewedFood, detail: string, image?: ImageSourcePropType, energy?: number, resultKey?: string) => {
    const [title, ...rest] = row.name.split(",");
    return <Pressable key={resultKey ?? row.foodId ?? row.name}
      accessibilityRole="button" accessibilityLabel={`Use ${row.name}${row.reusedFrom ? ` from ${row.reusedFrom.mealName}` : ""}`}
      onPress={() => selectFood(row)} style={({ pressed }) => [s.result, pressed && { backgroundColor: c.subtle }]}>
      <FoodPicture picture={foodPicture(row.foodId, row.name)} photo={image} size={52} />
      <View style={s.resultText}><Text numberOfLines={1} style={s.resultName}>{title}{rest.length > 0 && <Text style={s.resultQualifier}>{"," + rest.join(",")}</Text>}</Text><Text numberOfLines={1} style={s.resultDetail}>{detail}</Text></View>
      <Text style={s.resultEnergy}>{energy === undefined ? "\u2014" : formatAmount(energy)}<Text style={s.tiny}> kcal</Text></Text>
    </Pressable>;
  };
  // Library foods show energy for their usual household portion, which is what people eat, not per 100 g.
  const libraryResult = (food: FoodRecord) => {
    const portion = foodPortions(food.id)[0], grams = portion?.grams ?? 100;
    return result({ name: food.name, foodId: food.id, grams: "100", notes: food.notes, mode: "catalog", origin: "manual", nutritionBasis: food },
      portion ? `1 ${portion.label} \u00b7 ${formatAmount(grams)} g` : "100 g", undefined, food.per100g.calories * grams / 100);
  };

  return <View style={u.page}>
    {page.type === "editor" ? <FoodEditor key={`${page.index ?? "new"}:${page.row.reusedFrom?.mealId ?? page.row.foodId ?? "custom"}`}
      row={page.row} catalog={catalog} image={rowImage(page.row)} adding={page.index === null} focusField={page.focusField}
      actionTitle={page.from === "picker" && page.index !== null ? "Replace food" : undefined}
      onChooseFood={page.from === "preview" ? () => openPicker(null) : undefined}
      onReplace={page.from === "review" && page.index !== null ? () => openPicker(page.index) : undefined}
      onApply={applyFood} onBack={goBack} onClose={closeSubpage}
      onRemove={page.index === null || page.from === "picker" ? undefined : () => { setRemoved({ row: rows[page.index!], index: page.index! }); onChange(rows.filter((_, index) => index !== page.index)); setPage({ type: "review" }); }} />
      : page.type === "picker" ? <View style={u.page}>
        <ReviewHeader title={page.index === null ? "Add food" : "Replace food"} onBack={closeSubpage} onClose={closeSubpage} />
        {details}{page.index !== null && <Text style={[u.small, { marginHorizontal: 20, marginBottom: 13 }]}>{`Replacing ${rows[page.index]?.name}`}</Text>}
        <View style={s.searchZone}>
          <View style={[s.searchBox, searchFocused && { borderColor: c.ink }]}><Search strokeWidth={1.5} size={19} color="#686868" />
            <TextInput accessibilityLabel={tab === "foods" ? "Search foods" : "Search your meals"} autoFocus value={query} onChangeText={setQuery}
              maxLength={100} onFocus={() => setSearchFocused(true)} onBlur={() => setSearchFocused(false)} underlineColorAndroid="transparent"
              placeholder={tab === "foods" ? "Try rice, yogurt, banana…" : "Search meal or food name…"} placeholderTextColor="#686868" style={s.searchInput} />
            {Boolean(query) && <Pressable accessibilityRole="button" accessibilityLabel="Clear search" onPress={() => setQuery("")} style={s.clear}><X strokeWidth={1.5} size={17} color={c.secondary} /></Pressable>}
          </View>
          <View style={{ marginTop: 4 }}><Segmented options={[["foods", "Foods"], ["meals", "My meals"]] as const} value={tab} onChange={setTab} /></View>
        </View>
        <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentContainerStyle={s.results}>
          {tab === "foods" ? <>
            {!query.trim() && history.length > 0 && <><Text style={s.eyebrow}>Recent foods</Text>{history.flatMap(group => group.foods.map((row, i) => result(row, `${formatAmount(Number(row.grams))} g \u00b7 ${group.meal.name}`, undefined, reviewedNutrition([row], catalog).totals.calories, "recent-" + group.meal.id + "-" + i))).slice(0, 4)}</>}<Text style={s.eyebrow}>{query.trim() ? "Food library" : "All foods"}</Text>
            {libraryLoading && !catalog.length ? <View style={s.empty}><LoadingDots label="Loading the food library" /><Text style={u.body}>Loading the food library…</Text></View>
              : !foods.length ? <View style={s.empty}><Search strokeWidth={1.5} size={30} color="#686868" /><Text style={s.emptyTitle}>{libraryUnavailable ? "Food library unavailable" : "No matching food yet"}</Text>
                <Text style={[u.body, { textAlign: "center" }]}>{libraryUnavailable ? "Your previous meals and manual entry are still available." : "Try another name, check My meals, or create this food yourself."}</Text>
                {libraryUnavailable && <ReviewButton title="Try loading foods again" secondary onPress={onRequestCatalog} />}</View>
                : foods.map(libraryResult)}
          </> : <>
            {!previousMeals.length ? <View style={s.empty}><Camera strokeWidth={1.5} size={32} color="#686868" /><Text style={s.emptyTitle}>{history.length ? "No saved meal matches" : "Your meals will appear here"}</Text>
              <Text style={[u.body, { textAlign: "center" }]}>{history.length ? "Try a different meal or food name, or check Foods." : "Foods from meals with completed nutrition will be ready to reuse, along with their photos."}</Text></View>
              : previousMeals.map(group => <View key={group.meal.id}>
                <Text style={s.eyebrow}>{group.meal.name} · {new Date(group.meal.loggedAt).toLocaleDateString(undefined, { month: "short", day: "numeric" })}</Text>
                {group.foods.map((row, index) => result(row, `${formatAmount(Number(row.grams))} g last time`, undefined, reviewedNutrition([row], catalog).totals.calories, `${group.meal.id}:${index}`))}
              </View>)}
          </>}
        </ScrollView>
        <View style={u.footer}><ReviewButton title={photo ? "Add ingredients" : "Enter nutrition manually"} secondary onPress={createFood} icon={<Plus strokeWidth={1.5} size={18} color={c.accentDark} />} /></View>
      </View> : <MealReviewCards details={details} rows={rows} catalog={catalog} photo={photo} name={name} autoName={autoName} onNameChange={onNameChange} onExit={onExit} disabled={disabled} saveError={saveError} editingCompleted={editingCompleted} onCancel={onCancel}
        onBack={onBack} onSave={onSave} onAdd={() => openPicker(null)} onEdit={openEditor} onReplace={openPicker} removed={Boolean(removed)}
        onUndo={() => { if (!removed) return; const restored = [...rows]; restored.splice(Math.min(removed.index, restored.length), 0, removed.row); onChange(restored); setRemoved(null); }} />}
  </View>;
}

const s = StyleSheet.create({
  searchZone: { paddingHorizontal: 20, gap: 8 },
  searchBox: { flexDirection: "row", alignItems: "center", gap: 9, minHeight: 50, backgroundColor: c.subtle, borderWidth: 1, borderColor: c.line, borderRadius: 10, paddingLeft: 12 },
  searchInput: { fontFamily: f.regular, fontSize: 16, color: c.ink, flex: 1, minWidth: 0, paddingVertical: 12, paddingRight: 8, outlineWidth: 0 },
  clear: { width: 39, minHeight: 44, alignItems: "center", justifyContent: "center" },
  tabs: { flexDirection: "row", gap: 20, borderBottomWidth: 1, borderBottomColor: c.line, marginTop: 3 },
  tab: { flex: 1, minHeight: 48, alignItems: "center", justifyContent: "center", borderBottomWidth: 2, borderBottomColor: "transparent" },
  selectedTab: { borderBottomColor: c.ink },
  tabText: { fontFamily: f.medium, fontSize: 13, color: "#686868" },
  results: { paddingHorizontal: 20, paddingBottom: 24 },
  eyebrow: { fontFamily: f.semibold, fontSize: 12, lineHeight: 16, letterSpacing: 0.8, textTransform: "uppercase", color: c.secondary, marginTop: 26, marginBottom: 6 },
  tiny: { fontFamily: f.regular, fontSize: 12, lineHeight: 16, color: "#686868" },
  result: { flexDirection: "row", gap: 14, alignItems: "center", minHeight: 76, paddingVertical: 12, marginHorizontal: -8, paddingHorizontal: 8, borderRadius: 14 },
  resultText: { flex: 1, minWidth: 0, gap: 3 },
  resultName: { fontFamily: f.semibold, fontSize: 15, lineHeight: 21, color: c.ink }, resultQualifier: { fontFamily: f.regular, color: c.secondary },
  resultDetail: { fontFamily: f.regular, fontSize: 13, lineHeight: 18, color: c.secondary },
  resultEnergy: { fontFamily: f.semibold, fontSize: 15, color: c.ink, fontVariant: ["tabular-nums"] },
  empty: { alignItems: "center", paddingVertical: 36, paddingHorizontal: 9, gap: 13 },
  emptyTitle: { fontFamily: f.semibold, fontSize: 20, lineHeight: 27, color: c.ink, textAlign: "center", letterSpacing: -0.5 },
  mealGroup: { flexDirection: "row", alignItems: "center", gap: 10, paddingTop: 18, paddingBottom: 5 },
  groupName: { fontFamily: f.semibold, fontSize: 13, color: c.ink, lineHeight: 19 },
  failure: { borderRadius: 15, borderWidth: 1, borderColor: c.cardEdge, backgroundColor: c.subtle, padding: 20, gap: 17, alignItems: "stretch", marginVertical: 5 },
});
