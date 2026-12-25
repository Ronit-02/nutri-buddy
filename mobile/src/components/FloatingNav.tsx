import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { colors as c, fonts as f } from "../theme";
import { AppIcon, type IconName } from "./AppIcon";
import { MotionPressable as Pressable } from "./Motion";
import type { Tab } from "../data";
import glyphs from "./phosphor-glyphs.json";

type Item = { tab: Tab; label: string; icon: IconName };
/** The filled version of a tab icon (Phosphor fill), used for the selected tab. */
const filled = (icon: IconName): IconName => ((icon + "Fill") in glyphs ? icon + "Fill" : icon) as IconName;

/**
 * The bottom bar (shipped look): a white pill floating above the page with a round peach Add in the middle.
 * Each tab has its icon and a short label; the selected tab shows the filled icon and a darker, bolder label
 * (chosen 2026-12-25: no underline or background, so peach is kept for the Add button).
 */
export function FloatingNav({ items, tab, bottom, onNavigate, onAdd }: { items: Item[]; tab: Tab; bottom: number; onNavigate: (tab: Tab) => void; onAdd: () => void }) {
  const cells = items.map(({ tab: next, label, icon }) => {
    const on = tab === next;
    return <Pressable key={next} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: on }} onPress={() => onNavigate(next)} style={s.cell}>
      <AppIcon name={on ? filled(icon) : icon} size={22} color={on ? c.ink : c.muted} />
      <Text numberOfLines={1} style={[s.label, on && s.labelOn]}>{label}</Text>
    </Pressable>;
  });
  const add = <View key="add" style={s.cell}><Pressable accessibilityRole="button" accessibilityLabel="Add a meal" onPress={onAdd} style={s.add}><AppIcon name="plus" size={22} color={c.ink} /></Pressable></View>;
  return <View testID="navigation-backdrop" style={[s.wrap, { paddingBottom: Math.max(14, bottom) }]}>
    <View style={s.pill}>{[...cells.slice(0, 2), add, ...cells.slice(2)]}</View>
  </View>;
}

const s = StyleSheet.create({
  wrap: { paddingHorizontal: 18, paddingTop: 8, backgroundColor: "transparent" },
  pill: { flexDirection: "row", alignItems: "center", height: 70, borderRadius: 35, paddingHorizontal: 8, backgroundColor: c.paper, boxShadow: "0 2px 6px rgba(36,36,36,0.06), 0 12px 32px rgba(36,36,36,0.12)" },
  cell: { flex: 1, minWidth: 0, minHeight: 52, alignItems: "center", justifyContent: "center", gap: 3 },
  label: { fontFamily: f.medium, fontSize: 11, lineHeight: 14, color: c.muted },
  labelOn: { fontFamily: f.semibold, color: c.ink },
  add: { width: 52, height: 52, borderRadius: 26, backgroundColor: c.accent, alignItems: "center", justifyContent: "center" },
});
