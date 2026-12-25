// Home in the Studio theme: a week strip, the main goal as a big number over a block bar,
// up to three other nutrients as a grid, then the trackers. Meals stay in the Meal log.
import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { card, colors as c, fonts as f } from "../../theme";
import { MotionPressable as Pressable } from "../../components/Motion";
import { AppIcon } from "../../components/AppIcon";
import { TrackersSection } from "../../components/Trackers";
import { caps } from "./studioType";
import { fmt, useDay, type HomeProps } from "./shared";
import { StudioBlock, StudioGrid, studio } from "./studioParts";

export function StudioHome(p: HomeProps) {
  const d = useDay(p);
  const grid = [{ key: "calories", label: "Energy", value: p.totals.calories, goal: p.goals.calories as number | null, unit: "kcal" }, ...d.supporting.filter(x => x.key !== "calories")].slice(0, 3);
  return <View style={{ gap: 16 }}>
    <View style={s.week}>{d.week.map(w => <Pressable key={w.date} disabled={w.future} accessibilityRole="button" accessibilityLabel={w.label + (w.today ? ", today" : "")} onPress={() => d.openDay(w.date)} style={[s.day, w.today && s.dayToday]}>
      <Text style={[studio.caps, w.today && { color: c.ink }]}>{w.weekday.slice(0, 2)}</Text>
      <Text style={[s.dayNum, w.future && { color: "#24242440" }]}>{w.day}</Text>
      <View style={[s.tick, { opacity: w.logged ? 1 : 0 }]} />
    </Pressable>)}</View>

    {/* The main goal and the three side cards as one group. */}
    <View style={{ gap: 8 }}>
      <StudioBlock label={d.heroLabel} value={d.value} target={d.target} unit={d.unit} met={d.met} onPress={p.onGoals} accessibilityLabel={`${d.heroLabel}: ${fmt(d.value)} of ${fmt(d.target)} ${d.unit}. Edit goal`} />
      <StudioGrid items={grid} />
    </View>

    <TrackersSection water={p.water} showWater changeWater={p.changeWater} byDate={d.tracker.trackersByDate} today={p.today} preferences={d.tracker.preferences} setTracker={d.tracker.setTracker} setPreferences={d.tracker.setPreferences} notify={d.tracker.notify} />

    {/* Same entry point as today's Home, as a soft pill instead of an outline. */}
    <Pressable accessibilityRole="button" accessibilityLabel="Edit goals and Home" onPress={p.onGoals} style={s.editHome}><AppIcon name="sliders" size={16} color={c.secondary} /><Text style={s.editHomeText}>Edit goals & Home</Text></Pressable>
  </View>;
}

const s = StyleSheet.create({
  week: { flexDirection: "row", backgroundColor: c.paper, borderRadius: 20, padding: 6, gap: 2, ...card },
  day: { flex: 1, alignItems: "center", paddingVertical: 8, borderRadius: 14, gap: 1 },
  dayToday: { backgroundColor: c.accentSoft },
  dayNum: { fontFamily: f.semibold, fontSize: 17, color: c.ink, fontVariant: ["tabular-nums"] },
  editHome: { minHeight: 48, borderRadius: 24, backgroundColor: c.subtle, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },
  editHomeText: { ...caps, fontFamily: f.semibold },
  tick: { width: 10, height: 2, borderRadius: 1, backgroundColor: c.accent, marginTop: 3 },
});
