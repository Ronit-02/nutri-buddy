// The Studio theme's building blocks, shared by its Home and Meal log so both draw the day the same way:
// the day block (huge number over a block bar), the three-column grid and the meals time line,
// as white cards with the app's soft shadow and peach blocks.
import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { card, colors as c, fonts as f } from "../../theme";
import { savedMealTime } from "../../dates";
import { mealOrder, useNow, type MealType } from "../../mealtime";
import { useTracker } from "../../context/TrackerContext";
import { MotionPressable as Pressable } from "../../components/Motion";
import { AppIcon } from "../../components/AppIcon";
import { MealPicture } from "../../components/FoodPicture";
import type { Meal } from "../../data";
import { clamp, fmt } from "./shared";

const hhmm = (at: number) => String(Math.floor(at / 60)).padStart(2, "0") + ":" + String(at % 60).padStart(2, "0");
const minutes = (time24: string) => { const [h, m] = time24.split(":").map(Number); return (h || 0) * 60 + (m || 0); };
const reminderKey: Record<string, string> = { Breakfast: "breakfast", Lunch: "lunch", Dinner: "dinner" };
const blockOn = c.accent, blockOff = "#EFEFEC";

/** A huge number over a bar of 14 blocks. */
export function StudioBlock({ label, value, target, unit, met, onPress, accessibilityLabel }: { label: string; value: number; target: number; unit: string; met: boolean; onPress?: () => void; accessibilityLabel: string }) {
  const blocks = 14, share = clamp(value / Math.max(target, 1)), filled = Math.round(blocks * share);
  return <Pressable accessibilityRole={onPress ? "button" : undefined} accessibilityLabel={accessibilityLabel} disabled={!onPress} onPress={onPress} style={s.block}>
    <Text style={s.caps}>{label}</Text>
    <View style={s.numRow}><Text style={s.huge}>{fmt(value)}</Text><Text style={s.hugeOf}>/{fmt(target)} {unit}</Text></View>
    <View style={s.bar}>{Array.from({ length: blocks }, (_, i) => <View key={i} style={[s.cell, { backgroundColor: i < filled ? blockOn : blockOff }]} />)}</View>
    <View style={s.between}><Text style={s.caps}>{Math.round(share * 100)}%</Text><Text style={[s.caps, { color: c.ink }]}>{met ? "Goal met" : `${fmt(Math.max(0, target - value))} ${unit} to go`}</Text></View>
  </Pressable>;
}

/** Up to three side values in a row; a thin bar shows progress only where there is a goal. */
export function StudioGrid({ items }: { items: { key: string; label: string; value: number; goal: number | null; unit: string }[] }) {
  return <View style={s.grid}>{items.map(x => <View key={x.key} style={s.tile} accessible accessibilityLabel={`${x.label}: ${fmt(x.value)} ${x.unit}${x.goal ? " of " + fmt(x.goal) : ""}`}>
    <Text style={s.caps}>{x.label}</Text>
    <Text style={s.tileValue} numberOfLines={1} adjustsFontSizeToFit>{fmt(x.value)}{!x.goal ? <Text style={s.small}> {x.unit}</Text> : null}</Text>
    {x.goal ? <View style={s.track}><View style={[s.fill, { width: clamp(x.value / x.goal) * 100 + "%" }]} /></View> : <View style={{ height: 8 }} />}
    <Text style={s.small} numberOfLines={1}>{x.goal ? `${x.unit} · of ${fmt(x.goal)}` : ""}</Text>
  </View>)}</View>;
}

type Item = { kind: "meal"; at: number; meal: Meal } | { kind: "todo"; at: number; cat: string } | { kind: "now"; at: number };

/** A day's meals on a time line: logged meals at their time, missing meals at their usual time, and "Now" on today. */
export function StudioTimeline({ meals, date, today, onMeal }: { meals: Meal[]; date: string; today: string; onMeal: (meal: Meal) => void }) {
  const tracker = useTracker(), now = useNow(), times = tracker.preferences.reminderTimes as Record<string, string>;
  const logged = meals.filter(m => m.nutritionStatus !== "sample" && !m.sampleImage);
  const usual = (cat: string) => times[reminderKey[cat]] ?? (cat === "Snack" ? "16:30" : "12:00");
  const items: Item[] = [
    ...logged.map(m => ({ kind: "meal" as const, at: minutes(savedMealTime(m)), meal: m })),
    ...(date > today ? [] : mealOrder.filter(cat => !logged.some(m => m.category === cat)).map(cat => ({ kind: "todo" as const, at: minutes(usual(cat)), cat }))),
    ...(date === today ? [{ kind: "now" as const, at: now.getHours() * 60 + now.getMinutes() }] : []),
  ].sort((a, b) => a.at - b.at);
  return <View>
    <View style={s.line} />
    {items.map(item => item.kind === "now"
      ? <View key="now" style={s.row}><Text style={[s.time, { color: c.ink }]}>{hhmm(item.at)}</Text><View style={s.nodeNow} /><View style={s.nowTag}><Text style={s.nowText}>Now</Text></View></View>
      : item.kind === "todo"
        ? <Pressable key={item.cat} accessibilityRole="button" accessibilityLabel={"Add " + item.cat.toLowerCase()} onPress={() => tracker.addMeal(date, item.cat as MealType)} style={s.row}>
          <Text style={s.time}>{hhmm(item.at)}</Text><View style={s.nodeTodo} />
          <View style={[s.card, s.cardTodo]}><View style={s.addBox}><AppIcon name="plus" size={18} color={c.ink} /></View><View style={{ flex: 1 }}><Text style={s.cat}>{item.cat}</Text><Text style={s.name}>Add {item.cat.toLowerCase()}</Text></View></View>
        </Pressable>
        : (() => { const pending = item.meal.nutritionStatus === "pending"; return <Pressable key={item.meal.id} accessibilityRole="button" accessibilityLabel={`View ${item.meal.name}`} onPress={() => onMeal(item.meal)} style={s.row}>
          <Text style={s.time}>{hhmm(item.at)}</Text><View style={s.node} />
          <View style={s.card}><MealPicture meal={item.meal} size={48} radius={10} />
            <View style={{ flex: 1, minWidth: 0 }}><Text style={s.cat}>{item.meal.category}</Text><Text style={s.name} numberOfLines={2}>{item.meal.name}</Text></View>
            <View style={{ alignItems: "flex-end" }}><Text style={s.kcal}>{pending ? "—" : fmt(item.meal.calories)}</Text><Text style={s.unit}>{pending ? "pending" : "kcal"}</Text></View></View>
        </Pressable>; })())}
  </View>;
}

export const studio = StyleSheet.create({
  caps: { fontFamily: f.medium, fontSize: 12, letterSpacing: 1.1, textTransform: "uppercase", color: c.secondary },
  section: { fontFamily: f.display, fontSize: 28, letterSpacing: -1, color: c.ink },
  unit: { fontFamily: f.regular, fontSize: 12, color: c.muted },
});

const s = StyleSheet.create({
  ...studio,
  between: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  block: { backgroundColor: c.paper, borderRadius: 24, padding: 18, gap: 12, ...card },
  numRow: { flexDirection: "row", alignItems: "flex-end", marginTop: -10 },
  huge: { fontFamily: f.display, fontSize: 92, lineHeight: 94, letterSpacing: -5, color: c.ink, fontVariant: ["tabular-nums"] },
  hugeOf: { fontFamily: f.medium, fontSize: 16, color: c.secondary, marginBottom: 14, marginLeft: 6, fontVariant: ["tabular-nums"] },
  bar: { flexDirection: "row", gap: 3 }, cell: { flex: 1, height: 24, borderRadius: 3 },
  grid: { flexDirection: "row", gap: 8 },
  tile: { flex: 1, minWidth: 0, backgroundColor: c.paper, borderRadius: 18, padding: 12, gap: 4, ...card },
  tileValue: { fontFamily: f.semibold, fontSize: 22, color: c.ink, marginTop: 6, fontVariant: ["tabular-nums"] },
  small: { fontFamily: f.regular, fontSize: 12, color: c.secondary },
  track: { height: 4, borderRadius: 2, backgroundColor: "#EFEFEC", marginTop: 4, overflow: "hidden" }, fill: { height: 4, backgroundColor: c.accent },
  line: { position: "absolute", left: 57, top: 22, bottom: 22, width: 1, backgroundColor: c.ink },
  row: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 5, minHeight: 44 },
  time: { width: 42, fontFamily: f.medium, fontSize: 12, color: c.muted, fontVariant: ["tabular-nums"] },
  node: { width: 11, height: 11, borderRadius: 6, backgroundColor: c.ink },
  nodeTodo: { width: 11, height: 11, borderRadius: 6, backgroundColor: "#FFFFFF", borderWidth: 2, borderColor: "#B8B8B3" },
  nodeNow: { width: 11, height: 11, borderRadius: 6, backgroundColor: c.accent },
  nowTag: { backgroundColor: c.ink, borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3 }, nowText: { fontFamily: f.medium, fontSize: 11, letterSpacing: 1, textTransform: "uppercase", color: "#FFFFFF" },
  card: { flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: c.paper, borderRadius: 16, padding: 8, paddingRight: 14, ...card },
  cat: { fontFamily: f.semibold, fontSize: 13, lineHeight: 17, color: c.ink },
  cardTodo: { backgroundColor: "transparent", borderWidth: 1.5, borderStyle: "dashed", borderColor: "#D6D6D2" },
  addBox: { width: 48, height: 48, borderRadius: 10, backgroundColor: c.accentSoft, alignItems: "center", justifyContent: "center" },
  name: { fontFamily: f.medium, fontSize: 15, color: c.ink },
  kcal: { fontFamily: f.semibold, fontSize: 17, color: c.ink, fontVariant: ["tabular-nums"] },
});
