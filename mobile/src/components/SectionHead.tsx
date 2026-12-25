import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { colors as c, fonts as f } from "../theme";
import { AppIcon } from "./AppIcon";
import { MotionPressable as Pressable } from "./Motion";

/** The heading at the top of a card: quiet grey capitals on the left, and a sliders button to edit (or a short value) on the right.
 *  A little space below keeps it apart from the card's content without a line or a band. */
export function SectionHead({ title, onEdit, editLabel, meta }: { title: string; onEdit?: () => void; editLabel?: string; meta?: string }) {
  const label = editLabel ?? "Edit " + title.toLowerCase();
  const heading = <Text accessibilityRole="header" style={s.title}>{title}</Text>;
  const edit = onEdit && <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onEdit} hitSlop={{ top: 8, bottom: 8 }} style={s.edit}><AppIcon name="sliders" size={17} color={c.secondary} /></Pressable>;
  return <View style={s.row}>{heading}{edit || (meta ? <Text style={s.meta}>{meta}</Text> : null)}</View>;
}

const s = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10, minHeight: 34, marginBottom: 8 },
  title: { flex: 1, fontFamily: f.semibold, fontSize: 12, lineHeight: 16, letterSpacing: 1.3, textTransform: "uppercase", color: c.secondary },
  edit: { minHeight: 36, minWidth: 44, alignItems: "flex-end", justifyContent: "center" },
  meta: { fontFamily: f.regular, fontSize: 13, lineHeight: 18, color: c.secondary, fontVariant: ["tabular-nums"] },
});
