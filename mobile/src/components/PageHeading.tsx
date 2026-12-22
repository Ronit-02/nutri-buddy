import React from "react";
import { StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { colors as c, fonts as f } from "../theme";

export function PageHeading({ title, eyebrow, subtitle, compact = false }: { title: string; eyebrow?: string; subtitle?: string; compact?: boolean }) {
  const { width } = useWindowDimensions();
  const mobile = width < 960;
  return <View style={[s.root, mobile && s.mobile, mobile && subtitle ? { minHeight: 106 } : null]}>
    {eyebrow && <Text style={[s.eyebrow, mobile && { color: c.onDeepMuted }]}>{eyebrow}</Text>}
    <Text accessibilityRole="header" style={[s.title, mobile && { color: c.onDeep }, compact && { fontSize: 28, lineHeight: 36 }]}>{title}</Text>
    {subtitle && <Text style={[s.subtitle, mobile && { color: c.onDeepMuted }]}>{subtitle}</Text>}
  </View>;
}
const s = StyleSheet.create({
  root: { gap: 7, paddingBottom: 2 },
  mobile: { minHeight: 86, paddingBottom: 12, justifyContent: "center" },
  eyebrow: { fontFamily: f.medium, fontSize: 10, lineHeight: 17, letterSpacing: 0.9, textTransform: "uppercase", color: c.muted },
  title: { fontFamily: f.semibold, fontSize: 32, letterSpacing: -1.1, lineHeight: 40, color: c.ink },
  subtitle: { fontFamily: f.regular, fontSize: 13, lineHeight: 21, color: c.muted },
});
