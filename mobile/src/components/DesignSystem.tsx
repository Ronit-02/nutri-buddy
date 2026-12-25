import React from "react";
import { Modal, Platform, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors as c, fonts as f } from "../theme";
import { MotionPressable as Pressable } from "./Motion";
import { AppIcon } from "./AppIcon";
import { useReducedMotion } from "../hooks/useReducedMotion";

export function Toggle({ value, onChange, label, disabled = false }: { value: boolean; onChange: (value: boolean) => void; label: string; disabled?: boolean }) {
  return <Pressable accessibilityRole="switch" accessibilityLabel={label} accessibilityState={{ checked: value, disabled }} {...(Platform.OS === "web" ? { "aria-checked": value } : {})} disabled={disabled} onPress={() => onChange(!value)} style={[d.toggleTouch, disabled && { opacity: 0.5 }]}><View style={[d.toggle, { backgroundColor: value ? c.accent : "#DEDEDE", alignItems: value ? "flex-end" : "flex-start" }]}><View style={d.thumb} /></View></Pressable>;
}

export function Sheet({ visible = true, title, subtitle, onClose, onBack, footer, children, busy = false }: { visible?: boolean; title: string; subtitle?: string; onClose: () => void; onBack?: () => void; footer?: React.ReactNode; children: React.ReactNode; busy?: boolean }) {
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  return <Modal visible={visible} transparent animationType={reduced ? "none" : "slide"} onRequestClose={() => { if (!busy) onClose(); }} statusBarTranslucent>
    <View style={d.sheetOverlay}><Pressable style={StyleSheet.absoluteFill} accessibilityLabel="Close sheet" disabled={busy} onPress={onClose} />
      <View accessibilityViewIsModal role="dialog" accessibilityLabel={title} style={[d.sheet, { paddingBottom: Math.max(24, insets.bottom + 12) }]}>
        <View style={d.handle} /><View style={d.sheetHead}>{onBack && <Pressable accessibilityRole="button" accessibilityLabel="Back to editing" disabled={busy} onPress={onBack} style={d.iconButton}><AppIcon name="left" size={20}/></Pressable>}<Text accessibilityRole="header" style={[d.sheetTitle, {flex: 1}]}>{title}</Text><Pressable accessibilityRole="button" accessibilityLabel={"Close " + title} disabled={busy} onPress={onClose} style={d.iconButton}><AppIcon name="close" size={20} color={c.muted} /></Pressable></View>
        <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 2 }}>
          {subtitle && <Text style={d.subtitle}>{subtitle}</Text>}{children}
        </ScrollView>
        {footer && <View style={{paddingTop: 16, borderTopWidth: 1, borderColor: c.line, marginTop: 16}}>{footer}</View>}
      </View>
    </View>
  </Modal>;
}

// The one control for switching between views: grey track, white thumb on the selected option.
export function Segmented<T extends string>({ options, value, onChange, label, role = "tab", disabled = [] }: { options: readonly (readonly [T, string])[]; value: T; onChange: (value: T) => void; label?: (title: string) => string; role?: "tab" | "button"; disabled?: readonly T[] }) {
  return <View accessibilityRole={role === "tab" ? "tablist" : undefined} style={d.segmented}>{options.map(([key, title]) => { const off = disabled.includes(key); return <Pressable key={key} accessibilityRole={role} accessibilityLabel={label ? label(title) : title} accessibilityState={{ selected: value === key, disabled: off }} {...(role === "tab" ? { "aria-selected": value === key } : {})} disabled={off} onPress={() => onChange(key)} style={[d.segment, value === key && d.segmentOn, off && { opacity: 0.4 }]}><Text numberOfLines={1} style={[d.segmentText, value === key && d.segmentTextOn]}>{title}</Text></Pressable>; })}</View>;
}

// The one control for choosing a value: neutral outline, peach-soft when selected.
export function Chip({ title, selected, onPress, label = title, disabled = false }: { title: string; selected: boolean; onPress: () => void; label?: string; disabled?: boolean }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected, disabled }} disabled={disabled} onPress={onPress} style={[d.chip, selected && d.chipOn, disabled && { opacity: 0.5 }]}><Text numberOfLines={1} style={[d.chipText, selected && d.chipTextOn]}>{title}</Text></Pressable>;
}

export const d = StyleSheet.create({
  segmented: { flexDirection: "row", backgroundColor: c.subtle, borderRadius: 12, padding: 4, gap: 4 },
  segment: { flex: 1, minWidth: 0, minHeight: 40, borderRadius: 9, alignItems: "center", justifyContent: "center", paddingHorizontal: 6 },
  segmentOn: { backgroundColor: c.paper, boxShadow: "0px 1px 3px rgba(0,0,0,0.08)" },
  segmentText: { fontFamily: f.regular, fontSize: 13, lineHeight: 18, color: c.secondary },
  segmentTextOn: { fontFamily: f.semibold, color: c.ink },
  chip: { minHeight: 40, paddingHorizontal: 12, borderRadius: 20, borderWidth: 1, borderColor: c.cardEdge, backgroundColor: c.paper, alignItems: "center", justifyContent: "center" },
  chipOn: { backgroundColor: c.accentSoft, borderColor: c.accentTint },
  chipText: { fontFamily: f.regular, fontSize: 13, lineHeight: 18, color: c.ink },
  chipTextOn: { fontFamily: f.semibold },
  row: { flexDirection: "row", alignItems: "center", gap: 12 },
  between: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
  heading: { fontFamily: f.semibold, fontSize: 18, lineHeight: 26, letterSpacing: -0.4, color: c.ink },
  body: { fontFamily: f.regular, fontSize: 13, lineHeight: 20, color: c.secondary },
  small: { fontFamily: f.regular, fontSize: 12, lineHeight: 18, color: c.secondary },
  label: { fontFamily: f.semibold, fontSize: 14, lineHeight: 20, color: c.ink },
  iconButton: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  toggleTouch: { minWidth: 44, minHeight: 44, alignItems: "center", justifyContent: "center" },
  toggle: { width: 39, height: 24, borderRadius: 18, padding: 3, justifyContent: "center" },
  thumb: { width: 18, height: 18, borderRadius: 9, backgroundColor: c.paper, boxShadow: "0px 1px 2px rgba(0,0,0,0.10)" },
  sheetOverlay: { flex: 1, backgroundColor: "#18181866", justifyContent: "flex-end", alignItems: "center" },
  sheet: { width: "100%", maxWidth: 600, maxHeight: "92%", backgroundColor: c.paper, borderTopLeftRadius: 26, borderTopRightRadius: 26, paddingHorizontal: 20, paddingTop: 10 },
  handle: { width: 32, height: 4, borderRadius: 3, backgroundColor: "#D9D9D9", alignSelf: "center", marginBottom: 18 },
  sheetHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12, marginBottom: 8 },
  sheetTitle: { fontFamily: f.semibold, fontSize: 23, lineHeight: 30, letterSpacing: -0.6, color: c.ink },
  subtitle: { fontFamily: f.regular, fontSize: 13, lineHeight: 20, color: c.secondary, marginBottom: 24 },
});
