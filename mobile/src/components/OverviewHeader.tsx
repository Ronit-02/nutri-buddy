import { Pressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { Check, Flame } from "lucide-react-native";
import type { Meal } from "../data";
import { dateLabel, dateObject, loggingStats, weekDates } from "../dates";
import { colors as c, fonts as f } from "../theme";
import { PageHeading } from "./PageHeading";

export function OverviewHeader({ meals, today, showWeek, onProgress }: { meals: Meal[]; today: string; showWeek: boolean; onProgress: () => void }) {
  const { width } = useWindowDimensions();
  const mobile = width < 960;
  const stats = loggingStats(meals, today);
  const ink = mobile ? c.onDeep : c.ink;
  const muted = mobile ? c.onDeepMuted : c.muted;
  return <View style={{ gap: 8 }} testID="overview-header">
    <View style={s.heading}>
      <View style={{ flex: 1, minWidth: 0 }}><PageHeading compact={showWeek && width < 360} title="Daily overview" eyebrow={dateObject(today).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })} /></View>
      {showWeek && <View accessible accessibilityLabel={`${stats.current} day logging streak`} style={s.streak} testID="logging-streak"><Flame size={21} color={mobile ? c.sage : c.accent} strokeWidth={1.6} /><Text style={[s.streakCount, { color: ink }]}>{stats.current}</Text></View>}
    </View>
    {showWeek && <Pressable accessibilityRole="button" accessibilityLabel="Open logging trends" accessibilityHint="View your meal logging history" onPress={onProgress} style={({ pressed }) => [s.week, pressed && { opacity: 0.75 }]} testID="logging-week">
      {weekDates(today).map(date => {
        const done = stats.dates.has(date), future = date > today;
        return <View key={date} accessible accessibilityLabel={`${dateLabel(date)}${date === today ? ", today" : ""}: ${done ? "meal logged" : future ? "upcoming" : "no meals logged"}`} style={s.day}>
          <Text style={[s.dayLabel, { color: date === today ? ink : muted }]}>{dateObject(date).toLocaleDateString("en-GB", { weekday: "narrow" })}</Text>
          <View style={[s.marker, { borderColor: mobile ? "#FFFFFF26" : c.line }, done && { backgroundColor: mobile ? c.sage : c.accent, borderColor: mobile ? c.sage : c.accent }, date === today && { outlineWidth: 1, outlineStyle: "solid", outlineColor: mobile ? c.sage : c.accent, outlineOffset: 3 }]}>
            {done ? <Check size={13} color={mobile ? c.deep : c.paper} /> : <Text style={[s.dayLabel, { color: muted }]}>{future ? "\u00b7" : "\u2013"}</Text>}
          </View>
        </View>;
      })}
    </Pressable>}
  </View>;
}
const s = StyleSheet.create({
  heading: { flexDirection: "row", alignItems: "center", gap: 14 },
  streak: { flexDirection: "row", alignItems: "center", gap: 6, paddingBottom: 12 },
  streakCount: { fontFamily: f.semibold, fontSize: 24, letterSpacing: -0.7 },
  week: { minHeight: 57, flexDirection: "row", justifyContent: "space-between", gap: 8, paddingVertical: 3 },
  day: { flex: 1, alignItems: "center", gap: 7 },
  dayLabel: { fontFamily: f.regular, fontSize: 10, lineHeight: 14 },
  marker: { width: 28, height: 28, borderRadius: 15, borderWidth: 1, alignItems: "center", justifyContent: "center" },
});
