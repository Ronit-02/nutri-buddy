import React, { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { dateObject, localDate } from "../dates";
import { colors as c, fonts as f } from "../theme";
import { MotionPressable as Pressable } from "./Motion";
import { AppIcon } from "./AppIcon";
import { d } from "./DesignSystem";

export function CalendarPicker({ selected, onSelect }: { selected: string; onSelect: (date: string) => void }) {
  const [month, setMonth] = useState(() => { const date = dateObject(selected); return new Date(date.getFullYear(), date.getMonth(), 1); });
  const offset = (month.getDay() + 6) % 7, count = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  return <View style={{ gap: 16 }}><View style={d.between}><Pressable accessibilityRole="button" accessibilityLabel="Previous month" style={d.iconButton} onPress={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}><AppIcon name="left" size={18} /></Pressable><Text style={d.label}>{month.toLocaleDateString("en-GB", { month: "long", year: "numeric" })}</Text><Pressable accessibilityRole="button" accessibilityLabel="Next month" style={d.iconButton} onPress={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}><AppIcon name="right" size={18} /></Pressable></View>
    <View style={s.grid}>{["M", "T", "W", "T", "F", "S", "S"].map((label, i) => <Text key={i} style={s.weekday}>{label}</Text>)}{Array.from({ length: offset }, (_, i) => <View key={"blank" + i} style={s.cell} />)}{Array.from({ length: count }, (_, i) => {
      const date = localDate(new Date(month.getFullYear(), month.getMonth(), i + 1));
      return <Pressable key={date} accessibilityRole="button" accessibilityLabel={date} accessibilityState={{ selected: date === selected }} onPress={() => onSelect(date)} style={[s.cell, date === selected && { backgroundColor: c.accentSoft }]}><Text style={[d.body, { color: c.ink }]}>{i + 1}</Text></Pressable>;
    })}</View><Pressable accessibilityRole="button" accessibilityLabel="Choose today" onPress={() => onSelect(localDate())} style={{ minHeight: 44, alignItems: "center", justifyContent: "center" }}><Text style={d.label}>Back to today</Text></Pressable></View>;
}
const s = StyleSheet.create({ grid: { flexDirection: "row", flexWrap: "wrap" }, cell: { width: "14.2857%", height: 44, alignItems: "center", justifyContent: "center", borderRadius: 12 }, weekday: { width: "14.2857%", textAlign: "center", fontFamily: f.regular, fontSize: 12, lineHeight: 20, color: c.muted, marginBottom: 6 } });
