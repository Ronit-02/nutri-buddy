import React, { useRef, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { MotionPressable as Pressable } from "./Motion";
import { colors as c, fonts as f } from "../theme";
import { useDialogs } from "./DialogHost";

export function ConfirmAction({ confirmLabel, pendingLabel, onConfirm, errorMessage }: { confirmLabel: string; pendingLabel: string; onConfirm: () => Promise<void>; errorMessage: string }) {
  const { closeDialog, setDismissBlocked } = useDialogs();
  const [busy, setBusy] = useState(false), [error, setError] = useState("");
  const started = useRef(false);
  const confirm = async () => {
    if (started.current) return;
    started.current = true; setBusy(true); setError(""); setDismissBlocked(true);
    try { await onConfirm(); closeDialog(); }
    catch { setError(errorMessage); }
    finally { started.current = false; setBusy(false); setDismissBlocked(false); }
  };
  return <View style={{ gap: 14 }}>
    {Boolean(error) && <Text accessibilityRole="alert" style={s.error}>{error}</Text>}
    <View style={s.actions}>
      <Pressable accessibilityRole="button" accessibilityLabel="Cancel" disabled={busy} onPress={closeDialog} style={[s.button, s.cancel, busy && s.disabled]}><Text style={s.cancelText}>Cancel</Text></Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={busy ? pendingLabel : confirmLabel} accessibilityState={{ busy, disabled: busy }} disabled={busy} onPress={() => { void confirm(); }} style={[s.button, s.remove, busy && s.disabled]}>{busy && <ActivityIndicator size="small" color={c.paper} />}<Text style={s.removeText}>{busy ? pendingLabel : confirmLabel}</Text></Pressable>
    </View>
  </View>;
}
const s = StyleSheet.create({
  actions: { flexDirection: "row", gap: 10, marginTop: 3 }, button: { flex: 1, minHeight: 49, paddingHorizontal: 10, paddingVertical: 12, borderRadius: 9, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6 }, cancel: { borderWidth: 1, borderColor: "#E8E8E5", backgroundColor: c.paper }, remove: { backgroundColor: "#A2453C" }, disabled: { opacity: 0.55 },
  cancelText: { fontFamily: f.semibold, fontSize: 13, color: c.ink }, removeText: { fontFamily: f.semibold, fontSize: 13, color: c.paper, flexShrink: 1, textAlign: "center" }, error: { fontFamily: f.regular, fontSize: 13, lineHeight: 20, color: c.danger },
});
