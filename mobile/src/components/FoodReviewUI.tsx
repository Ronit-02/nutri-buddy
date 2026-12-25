import React, { useState } from "react";
import { StyleSheet, Text, TextInput, View } from "react-native";
import { MotionPressable as Pressable } from "./Motion";
import type { StyleProp, TextStyle } from "react-native";
import { ArrowLeft, Bookmark, Search, Trash2, X } from "lucide-react-native";
import type { NutrientKey } from "../nutrition";
import { colors as c, fonts as f } from "../theme";

export function ReviewHeader({ title, onBack, onClose, action }: { title: string; onBack?: () => void; onClose?: () => void; action?: React.ReactNode }) {
  return <View style={u.header}>
    {onBack ? <Pressable accessibilityRole="button" accessibilityLabel={`Back from ${title.toLowerCase()}`} onPress={onBack} style={u.iconButton}>
      <ArrowLeft strokeWidth={1.5} size={21} color={c.ink} />
    </Pressable> : <View style={{ width: 5 }} />}
    <Text accessibilityRole="header" style={u.title}>{title}</Text>
    {action ?? (onClose ? <Pressable accessibilityRole="button" accessibilityLabel={`Close ${title.toLowerCase()}`} onPress={onClose} style={u.iconButton}>
      <X strokeWidth={1.5} size={21} color={c.ink} />
    </Pressable> : <View style={{ width: 5 }} />)}
  </View>;
}

export function DraftAction({ onPress, disabled = false }: { onPress: () => void; disabled?: boolean }) {
  return <Pressable accessibilityRole="button" accessibilityLabel="Save draft" accessibilityHint="Keep this meal in Nutri Buddy to finish later" disabled={disabled} onPress={onPress} style={[u.headerAction, disabled && { opacity: 0.5 }]}>
    <Bookmark strokeWidth={1.5} size={15} color={c.ink} /><Text style={u.headerActionText}>Save draft</Text>
  </Pressable>;
}

export function RemoveFoodAction({ onPress }: { onPress: () => void }) {
  return <Pressable accessibilityRole="button" accessibilityLabel="Remove food" onPress={onPress} style={u.headerAction}>
    <Trash2 strokeWidth={1.5} size={14} color="#984A34" /><Text style={[u.headerActionText, { color: "#984A34" }]}>Remove</Text>
  </Pressable>;
}
export function SearchFoodAction({ onPress }: { onPress: () => void }) {
  return <Pressable accessibilityRole="button" accessibilityLabel="Search foods" onPress={onPress} style={u.headerAction}><Search strokeWidth={1.5} size={15} color={c.ink} /><Text style={u.headerActionText}>Search foods</Text></Pressable>;
}

export function NutritionFields({ values, onChange, focusField, fieldRef, prefix = "", perGram = false, compact = false }: {
  values: Record<NutrientKey, string>; onChange: (key: NutrientKey, text: string) => void; focusField?: NutrientKey;
  fieldRef?: React.Ref<React.ComponentRef<typeof TextInput>>; prefix?: string; perGram?: boolean; compact?: boolean;
}) {
  const items = [["calories", "Calories"], ["protein", "Protein"], ["carbs", "Carbs"], ["fat", "Fat"], ["fiber", "Fiber"]] as const;
  const cell = ([key, label]: typeof items[number]) => <View key={key} style={{ flex: 1, minWidth: 0 }}><ReviewField
    label={label} accessibilityLabel={`${prefix}${label.toLowerCase()}`.replace(/^./, char => char.toUpperCase())}
    value={values[key]} onChange={text => onChange(key, text)} numeric optional={key === "fiber"} compact={compact} small={!compact && !perGram && ["carbs", "fat", "fiber"].includes(key)}
    unit={`${key === "calories" ? "kcal" : "g"}${perGram ? "/g" : ""}`} inputRef={key === focusField ? fieldRef : undefined} /></View>;
  return <View style={{ gap: 12 }}><View style={{ flexDirection: "row", gap: compact ? 9 : 12 }}>{items.slice(0, 2).map(cell)}</View>
    <View style={{ flexDirection: "row", flexWrap: perGram ? "wrap" : "nowrap", gap: compact ? 7 : 10 }}>{items.slice(2).map(item => perGram ? <View key={item[0]} style={{ flexBasis: "45%", flexGrow: 1 }}>{cell(item)}</View> : cell(item))}</View></View>;
}

export function ReviewButton({ title, label = title, onPress, secondary = false, disabled = false, icon }: {
  title: string; label?: string; onPress: () => void; secondary?: boolean; disabled?: boolean; icon?: React.ReactNode;
}) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPress={onPress}
    style={({ pressed }) => [u.button, secondary && u.secondary, disabled && { opacity: 0.5 }, pressed && { opacity: 0.8 }]}>
    {icon}<Text style={[u.buttonText, secondary && { color: c.accentDark }]}>{title}</Text>
  </Pressable>;
}

export function ReviewField({ label, accessibilityLabel = label, value, onChange, unit, placeholder = "0", numeric = false, optional = false, inputRef, multiline = false, maxLength, compact = false, small = false, hideLabel = false, inputStyle, disabled = false }: {
  label: string; accessibilityLabel?: string; value: string; onChange: (text: string) => void;
  unit?: string; placeholder?: string; numeric?: boolean; optional?: boolean; multiline?: boolean; maxLength?: number;
  inputRef?: React.Ref<React.ComponentRef<typeof TextInput>>;
  compact?: boolean;
  small?: boolean;
  hideLabel?: boolean;
  inputStyle?: StyleProp<TextStyle>; disabled?: boolean;
}) {
  const [focused, setFocused] = useState(false);
  return <View style={{ gap: 7, minWidth: 0 }}>
    {!hideLabel && <View style={[u.between, { gap: 3, flexWrap: "wrap" }]}><Text style={[u.label, compact && { fontSize: 12 }]}>{label}</Text>{optional && <Text style={[u.optional, compact && { fontSize: 12 }]}>Optional</Text>}</View>}
    <View style={[u.inputBox, focused && { borderColor: c.ink }]}>
      <TextInput editable={!disabled} ref={inputRef} accessibilityLabel={accessibilityLabel} value={value} onChangeText={onChange}
        placeholder={placeholder} placeholderTextColor="#686868" inputMode={numeric ? "decimal" : "text"}
        keyboardType={numeric ? "decimal-pad" : "default"} maxLength={maxLength ?? (numeric ? 12 : 100)}
        onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
        style={[u.input, numeric && u.numericInput, small && { fontSize: 18, paddingHorizontal: 8 }, compact && { fontSize: 16, paddingHorizontal: 7 }, multiline && { minHeight: 64, textAlignVertical: "top" }, inputStyle]} underlineColorAndroid="transparent" multiline={multiline} />
      {unit && <Text style={[u.unit, small && { fontSize: 12, paddingRight: 8 }, compact && { fontSize: 12, paddingRight: 6 }]}>{unit}</Text>}
    </View>
  </View>;
}

export const u = StyleSheet.create({
  page: { flex: 1, backgroundColor: c.paper },
  header: { flexDirection: "row", alignItems: "center", gap: 5, paddingHorizontal: 12, paddingVertical: 9, minHeight: 66 },
  iconButton: { width: 44, height: 44, alignItems: "center", justifyContent: "center", borderRadius: 10 },
  title: { flex: 1, fontFamily: f.semibold, fontSize: 22, lineHeight: 28, letterSpacing: -0.5, color: c.ink },
  headerAction: { minHeight: 44, paddingHorizontal: 6, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 5 },
  headerActionText: { fontFamily: f.semibold, fontSize: 12, color: c.ink },
  body: { fontFamily: f.regular, fontSize: 14, lineHeight: 21, color: "#686868" },
  small: { fontFamily: f.regular, fontSize: 12, lineHeight: 18, color: "#686868" },
  label: { fontFamily: f.semibold, fontSize: 12, lineHeight: 18, color: "#686868" },
  optional: { fontFamily: f.regular, fontSize: 12, color: "#686868" },
  between: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 9 },
  inputBox: { minHeight: 52, borderWidth: 1, borderColor: c.line, borderRadius: 9, backgroundColor: c.subtle, flexDirection: "row", alignItems: "center" },
  input: { flex: 1, minWidth: 0, fontFamily: f.regular, color: c.ink, fontSize: 16, paddingHorizontal: 12, paddingVertical: 13, outlineWidth: 0 },
  numericInput: { fontFamily: f.medium, fontSize: 21 },
  unit: { fontFamily: f.regular, fontSize: 12, color: "#686868", paddingRight: 12 },
  button: { minHeight: 49, borderRadius: 10, backgroundColor: c.accent, paddingVertical: 12, paddingHorizontal: 13, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },
  secondary: { borderWidth: 1, borderColor: c.line, backgroundColor: c.paper },
  buttonText: { fontFamily: f.semibold, fontSize: 14, lineHeight: 20, textAlign: "center", color: c.ink, flexShrink: 1 },
  footer: { borderTopWidth: 1, borderTopColor: c.line, padding: 18, paddingTop: 13, backgroundColor: c.paper },
  error: { fontFamily: f.medium, color: "#9B352B", fontSize: 13, lineHeight: 19 },
});
