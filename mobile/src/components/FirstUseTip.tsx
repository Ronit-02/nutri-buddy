import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { colors as c, fonts as f } from "../theme";
import { MotionPressable as Pressable, MotionView } from "./Motion";
import { AppIcon } from "./AppIcon";

// First use: one floating tip pointing at the Add button, over the screen instead of inside a card.
// It goes away after the first meal or when dismissed.
export function FirstUseTip({ bottom, onLog, onDismiss }: { bottom: number; onLog: () => void; onDismiss: () => void }) {
  return <MotionView testID="welcome-card" style={[s.wrap, { bottom }]} pointerEvents="box-none">
    <View style={s.bubble}>
      <Pressable accessibilityRole="button" accessibilityLabel="Log your first meal" onPress={onLog} style={s.copy}>
        <Text style={s.title}>Log your first meal</Text>
        <Text style={s.body}>Tap + to snap a photo or find a food.</Text>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="Dismiss getting started" onPress={onDismiss} style={s.close}><AppIcon name="close" size={16} color={c.paper} /></Pressable>
    </View>
    <View style={s.arrow} />
  </MotionView>;
}

const s = StyleSheet.create({
  wrap: { position: "absolute", left: 20, right: 20, alignItems: "center" },
  bubble: { maxWidth: 320, flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: c.ink, borderRadius: 16, paddingLeft: 16, paddingVertical: 6 },
  copy: { flexShrink: 1, gap: 2, paddingVertical: 6 },
  title: { fontFamily: f.semibold, fontSize: 15, lineHeight: 21, color: c.paper },
  body: { fontFamily: f.regular, fontSize: 13, lineHeight: 18, color: "#D6D6D2" },
  close: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  arrow: { width: 14, height: 14, backgroundColor: c.ink, transform: [{ rotate: "45deg" }], marginTop: -7, borderRadius: 2 },
});
