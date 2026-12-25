import React, { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { card, colors as c, fonts as f, look, metricColors, studioTheme } from "../theme";
import { StudioDay } from "./studio/StudioDay";
import { type Goals, type Meal, totalNutrients } from "../data";
import { dateObject, savedMealTime, shiftDate } from "../dates";
import { MotionPressable as Pressable } from "../components/Motion";
import { AppIcon } from "../components/AppIcon";
import { CalendarPicker } from "../components/CalendarPicker";
import { useDialogs } from "../components/DialogHost";
import { displayAmount } from "../components/NutritionDashboard";
import { d } from "../components/DesignSystem";
import { mealOrder } from "../mealtime";
import { formatClock } from "../format";
import { Button } from "../components/UI";
import { MealPicture } from "../components/FoodPicture";
import { SectionHead } from "../components/SectionHead";

// Dev-only review switch for the Daily summary layout: ?summary=rows|columns. Removed once chosen.
const summaryValue = typeof __DEV__ !== "undefined" && __DEV__ && typeof location !== "undefined" ? new URLSearchParams(location.search).get("summary") : null;
const summaryLayout = summaryValue === "rows" || summaryValue === "columns" ? summaryValue : null;
const summaryItems = [["calories", "Energy", "kcal"], ["protein", "Protein", "g"], ["carbs", "Carbs", "g"], ["fat", "Fat", "g"]] as const;

/** Energy, protein, carbs and fat in one shared style: as rows (label, value and goal, bar) or as four columns. */
function SummaryBody({ layout, totals, goals }: { layout: "rows" | "columns"; totals: ReturnType<typeof totalNutrients>; goals: Goals }) {
 return <View style={layout === "rows" ? undefined : sb.columns}>{summaryItems.map(([key, label, unit], index) => {
  const goal = goals[key], share = goal ? Math.min(100, totals[key] / goal * 100) : 0;
  const name = <View style={s.macroKey}><View style={[s.macroDot, { backgroundColor: metricColors[key] }]} /><Text style={layout === "rows" ? sb.rowLabel : s.macroLabel}>{label}</Text></View>;
  const value = <Text style={s.macroValue}>{displayAmount(totals[key])}<Text style={s.macroUnit}>{(layout === "rows" && goal ? " / " + displayAmount(goal) : "") + " " + unit}</Text></Text>;
  const bar = <View style={sb.track}><View style={[sb.fill, { width: share + "%", backgroundColor: metricColors[key] }]} /></View>;
  return layout === "rows" ? <View key={key} style={[sb.row, index > 0 && sb.line]}><View style={sb.rowTop}>{name}{value}</View>{bar}</View>
   : <View key={key} style={sb.column}>{name}{value}{bar}</View>;
 })}</View>;
}
const sb = StyleSheet.create({
 row: { paddingVertical: 10, gap: 8 }, line: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.line },
 rowTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }, rowLabel: { fontFamily: f.regular, fontSize: 14, lineHeight: 20, color: c.ink },
 columns: { flexDirection: "row", gap: 12, marginTop: 6 }, column: { flex: 1, minWidth: 0, gap: 5 },
 track: { height: 4, borderRadius: 2, backgroundColor: look.tileTrack, overflow: "hidden" }, fill: { height: 4, borderRadius: 2 },
});

// One small icon per meal type keeps sections apart without extra space.

const known = (category: string) => (mealOrder as string[]).includes(category);

export function Diary({ meals, today, goals, onMeal, onAdd, onDateChange, selectedDate }: { meals: Meal[]; today: string; goals: Goals; onMeal: (meal: Meal) => void; onAdd: (date?: string) => void; onDateChange: (date: string) => void; selectedDate?: string }) {
 const [internalDate, setInternalDate] = useState(today), { showDialog, closeDialog } = useDialogs();
 const selected = selectedDate ?? internalDate;
 const select = (date: string) => { setInternalDate(date); onDateChange(date); };
 const dailyMeals = meals.filter(meal => meal.localDate === selected), totals = totalNutrients(dailyMeals);
 const completeMeals = dailyMeals.filter(meal => meal.nutritionStatus !== "pending").length, pendingMeals = dailyMeals.length - completeMeals;
 // Meal types in a fixed order; only types with entries are shown.
 const sections = [...mealOrder, ...new Set(dailyMeals.map(meal => meal.category).filter(category => !known(category)))];
 return <View>
  <View style={s.dateRow}><Pressable accessibilityRole="button" accessibilityLabel="Previous diary day" style={d.iconButton} onPress={() => select(shiftDate(selected, -1))}><AppIcon name="left" size={18} /></Pressable><Pressable accessibilityRole="button" accessibilityLabel="Choose diary date" style={s.dateTitle} onPress={() => showDialog({ title: "Choose date", content: <CalendarPicker selected={selected} onSelect={date => { select(date); closeDialog(); }} /> })}><Text style={d.label}>{selected === today ? "Today" : dateObject(selected).toLocaleDateString("en-GB", { weekday: "short" })}</Text><Text style={d.body}>{"\u00b7"}</Text><Text style={d.body}>{dateObject(selected).toLocaleDateString("en-GB", { day: "numeric", month: "short", ...(dateObject(selected).getFullYear() !== dateObject(today).getFullYear() ? { year: "numeric" } : {}) })}</Text></Pressable><Pressable accessibilityRole="button" accessibilityLabel="Next diary day" accessibilityState={{ disabled: selected >= today }} disabled={selected >= today} style={[d.iconButton, selected >= today && { opacity: 0.3 }]} onPress={() => select(shiftDate(selected, 1))}><AppIcon name="right" size={18} /></Pressable></View>
  {studioTheme ? <StudioDay meals={dailyMeals} totals={totals} goals={goals} date={selected} today={today} onMeal={onMeal} /> : <>
  <View style={s.summary} testID="diary-summary"><View style={[d.between,{flexWrap:"wrap"}]}><View style={{ flex: 1, marginTop: -8 }}><SectionHead title="Daily summary" meta={pendingMeals ? completeMeals + " logged · " + pendingMeals + " pending" : dailyMeals.length + (dailyMeals.length === 1 ? " meal" : " meals")} /></View></View>{summaryLayout ? <SummaryBody layout={summaryLayout} totals={totals} goals={goals} /> : <><View style={s.energy}><View style={s.macroKey}><View style={[s.macroDot, { backgroundColor: c.energy }]} /><Text style={s.macroLabel}>Energy</Text></View><Text style={s.macroValue}>{displayAmount(totals.calories)}<Text style={s.macroUnit}>{" / " + displayAmount(goals.calories) + " kcal"}</Text></Text></View><View style={s.energyTrack}><View style={[s.energyFill, { width: Math.min(100, goals.calories ? totals.calories / goals.calories * 100 : 0) + "%" }]} /></View><View style={s.summaryMacros}>{([["protein", "Protein"], ["carbs", "Carbs"], ["fat", "Fat"]] as const).map(([key, label]) => <View key={key} style={s.summaryMacro}><View style={s.macroKey}><View style={[s.macroDot, { backgroundColor: metricColors[key] }]} /><Text style={s.macroLabel}>{label}</Text></View><Text style={s.macroValue}>{displayAmount(totals[key])}<Text style={s.macroUnit}> g</Text></Text></View>)}</View></>}</View>
  {dailyMeals.length ? <View style={s.list} testID="meal-list">{sections.filter(category => dailyMeals.some(meal => meal.category === category)).map((category, index) => { const entries = dailyMeals.filter(meal => meal.category === category), kcal = entries.filter(meal => meal.nutritionStatus !== "pending").reduce((sum, meal) => sum + meal.calories, 0);
   const rows = entries.map(meal => { const pending = meal.nutritionStatus === "pending", sample = meal.nutritionStatus === "sample" || Boolean(meal.sampleImage);
     return <View key={meal.id}><Pressable accessibilityRole="button" accessibilityLabel={"View " + meal.name} onPress={() => onMeal(meal)} style={({ pressed }) => [s.mealRow, pressed && { backgroundColor: c.subtle }]}>
      <MealPicture meal={meal} hidePhoto={sample} size={44} radius={12} />
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}><Text style={s.mealName} numberOfLines={1}>{meal.name}</Text><Text style={s.mealTime}>{pending ? "Nutrition pending" : sample ? "Illustrative sample" : formatClock(savedMealTime(meal))}</Text></View>
      <Text style={s.mealKcal}>{pending ? "\u2014" : displayAmount(meal.calories)}<Text style={s.mealUnit}> kcal</Text></Text>
     </Pressable>{pending && <Pressable accessibilityRole="button" accessibilityLabel={"Finish review " + meal.name} onPress={() => onMeal(meal)} style={s.finish}><Text style={s.finishText}>Finish review →</Text></Pressable>}</View>; });
   return <View key={category} style={[s.mealCard, index > 0 && { marginTop: 12 }]}><SectionHead title={category} meta={entries.length > 1 ? displayAmount(kcal) + " kcal" : undefined} />{rows}</View>;
  })}</View>
  : <View style={s.empty}><AppIcon name="book" size={28} color={c.muted} /><Text style={d.label}>No meals logged</Text><Text style={[d.small, { textAlign: "center" }]}>{selected === today ? "Your meals will appear here as you log them." : "Nothing was logged on this day."}</Text><Button title={selected === today ? "Add a meal" : "Add a meal to this day"} onPress={() => onAdd(selected)} style={{ marginTop: 4, alignSelf: "stretch" }} /></View>}
  </>}
 </View>;
}
const s = StyleSheet.create({
 dateRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", minHeight: 44, marginBottom: 16, paddingHorizontal: 4 }, dateTitle: { flexDirection: "row", alignItems: "center", gap: 7, minHeight: 44 },
 summary: { padding: 18, backgroundColor: look.summary("calories"), borderRadius: 20, ...card }, 
 energy: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8, marginTop: 6 },
 energyTrack: { height: 4, borderRadius: 3, backgroundColor: look.tileTrack, overflow: "hidden", marginTop: 10 }, energyFill: { height: 4, borderRadius: 3, backgroundColor: c.energy },
 macroKey: { flexDirection: "row", alignItems: "center", gap: 5 }, macroDot: { width: 7, height: 7, borderRadius: 4 },
 summaryMacros: { flexDirection: "row", gap: 12, borderTopWidth: 1, borderTopColor: c.line, marginTop: 12, paddingTop: 10 }, summaryMacro: { flex: 1, minWidth: 0, alignItems: "center" }, macroLabel: { fontFamily: f.regular, fontSize: 12, lineHeight: 16, color: c.secondary }, macroValue: { fontFamily: f.semibold, fontSize: 16, lineHeight: 22, color: c.ink, marginTop: 4, fontVariant: ["tabular-nums"] }, macroUnit: { fontFamily: f.regular, fontSize: 12, lineHeight: 16, color: c.secondary },
 list: { marginTop: 20 },
 mealCard: { ...card, backgroundColor: c.paper, borderRadius: 20, paddingHorizontal: 16, paddingTop: 6, paddingBottom: 8 },
 mealRow: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 60, paddingVertical: 8, marginHorizontal: -8, paddingHorizontal: 8, borderRadius: 14 },
 mealName: { fontFamily: f.medium, fontSize: 15, lineHeight: 21, color: c.ink }, mealTime: { fontFamily: f.regular, fontSize: 12, lineHeight: 16, color: c.secondary, fontVariant: ["tabular-nums"] },
 mealKcal: { fontFamily: f.semibold, fontSize: 15, lineHeight: 21, color: c.ink, fontVariant: ["tabular-nums"] }, mealUnit: { fontFamily: f.regular, fontSize: 12, color: c.secondary },
 finish: { minHeight: 44, justifyContent: "center", marginTop: -6 }, finishText: { fontFamily: f.semibold, fontSize: 13, color: c.ink },
 empty: { marginTop: 20, padding: 28, alignItems: "center", gap: 12, ...card, backgroundColor: c.paper, borderRadius: 20 },
});
