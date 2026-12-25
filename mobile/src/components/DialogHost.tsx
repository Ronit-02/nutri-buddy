import React, { createContext, forwardRef, useCallback, useContext, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from "react";
import { BackHandler, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from "react-native";
import { MotionPressable as Pressable, MotionView } from "./Motion";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors as c, fonts as f } from "../theme";
import { AppIcon } from "./AppIcon";

type DialogSpec = { title: string; description?: string; kind?: "dialog" | "alertdialog"; content: React.ReactNode; initialFocusLabel?: string; onDismiss?: () => void };
type ActiveDialog = DialogSpec & { id: number };
type DialogControls = { showDialog: (spec: DialogSpec) => void; closeDialog: () => void; setDismissBlocked: (blocked: boolean) => void };
export type DialogHostHandle = { dismiss: () => boolean };
const DialogContext = createContext<DialogControls | null>(null);
export function useDialogs() { const value = useContext(DialogContext); if (!value) throw new Error("A dialog host is required."); return value; }

// Hosts overlays in the current native window, including an existing meal modal.
// This avoids stacking native Modal presentations or inserting tasks into a form.
export const DialogHost = forwardRef<DialogHostHandle, { children: React.ReactNode }>(function DialogHost({ children }, ref) {
  const [active, setActive] = useState<ActiveDialog | null>(null);
  const current = useRef<ActiveDialog | null>(null), blocked = useRef(false), nextId = useRef(0);
  const consumeEscapeRelease = useRef(false);
  const background = useRef<React.ComponentRef<typeof View>>(null);
  const closeDialog = useCallback(() => {
    const previous = current.current; current.current = null; blocked.current = false; setActive(null); previous?.onDismiss?.();
  }, []);
  const dismiss = useCallback(() => {
    if (!current.current) return false;
    if (!blocked.current) closeDialog();
    return true;
  }, [closeDialog]);
  const dismissFromKeyboard = useCallback(() => { consumeEscapeRelease.current = true; return dismiss(); }, [dismiss]);
  useEffect(() => {
    if (Platform.OS !== "web") return;
    // RN Web's parent Modal closes on keyup. Keep one Escape from dismissing both layers.
    const keyup = (event: KeyboardEvent) => {
      if (event.key === "Escape" && consumeEscapeRelease.current) {
        consumeEscapeRelease.current = false; event.preventDefault(); event.stopImmediatePropagation();
      }
    };
    document.addEventListener("keyup", keyup, true);
    return () => document.removeEventListener("keyup", keyup, true);
  }, []);
  const showDialog = useCallback((spec: DialogSpec) => {
    if (current.current) return;
    const next = { ...spec, id: nextId.current++ }; current.current = next; blocked.current = false; setActive(next);
  }, []);
  const setDismissBlocked = useCallback((value: boolean) => { blocked.current = value; }, []);
  useImperativeHandle(ref, () => ({ dismiss }), [dismiss]);
  useEffect(() => {
    if (!active || Platform.OS !== "android") return;
    const subscription = BackHandler.addEventListener("hardwareBackPress", dismiss);
    return () => subscription.remove();
  }, [active, dismiss]);
  const controls = useMemo(() => ({ showDialog, closeDialog, setDismissBlocked }), [showDialog, closeDialog, setDismissBlocked]);
  return <DialogContext.Provider value={controls}><View style={s.host}>
    <View ref={background} style={s.host} pointerEvents={active ? "none" : "auto"}
      {...(Platform.OS !== "web" ? { accessibilityElementsHidden: Boolean(active), importantForAccessibility: active ? "no-hide-descendants" as const : "auto" as const } : {})}>{children}</View>
    {active && <DialogLayer key={active.id} spec={active} background={background} onDismiss={dismiss} onEscape={dismissFromKeyboard} />}
  </View></DialogContext.Provider>;
});

function DialogLayer({ spec, background, onDismiss, onEscape }: { spec: ActiveDialog; background: React.RefObject<React.ComponentRef<typeof View> | null>; onDismiss: () => boolean; onEscape: () => boolean }) {
  const content = useRef<React.ComponentRef<typeof View>>(null), insets = useSafeAreaInsets();
  const descriptionId = `dialog-description-${spec.id}`;
  useLayoutEffect(() => {
    if (Platform.OS !== "web") return;
    const card = content.current as unknown as HTMLElement, behind = background.current as unknown as HTMLElement;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const focusable = () => [...card.querySelectorAll<HTMLElement>('button,input,textarea,select,a[href],[tabindex]:not([tabindex="-1"])')]
      .filter(element => !element.hasAttribute("disabled") && element.getAttribute("aria-disabled") !== "true" && element.getClientRects().length > 0);
    const first = spec.initialFocusLabel ? card.querySelector<HTMLElement>(`[aria-label="${CSS.escape(spec.initialFocusLabel)}"]`) : focusable()[0];
    (first ?? card).focus({ preventScroll: true });
    behind.setAttribute("inert", ""); behind.setAttribute("aria-hidden", "true");
    const keydown = (event: KeyboardEvent) => {
      if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); onEscape(); return; }
      if (event.key !== "Tab") return;
      const targets = focusable(), index = targets.indexOf(document.activeElement as HTMLElement);
      if (!targets.length) { event.preventDefault(); card.focus(); }
      else if (event.shiftKey && index <= 0) { event.preventDefault(); targets[targets.length - 1].focus(); }
      else if (!event.shiftKey && (index === -1 || index === targets.length - 1)) { event.preventDefault(); targets[0].focus(); }
    };
    const keepFocusInside = (event: FocusEvent) => { if (!card.contains(event.target as Node)) (focusable()[0] ?? card).focus({ preventScroll: true }); };
    document.addEventListener("keydown", keydown, true); document.addEventListener("focusin", keepFocusInside, true);
    return () => {
      document.removeEventListener("keydown", keydown, true); document.removeEventListener("focusin", keepFocusInside, true);
      behind.removeAttribute("inert"); behind.removeAttribute("aria-hidden");
      if (previous?.isConnected) previous.focus({ preventScroll: true });
    };
  }, [background, onEscape, spec.initialFocusLabel]);
  return <KeyboardAvoidingView style={[s.overlay, { paddingTop: Math.max(24, insets.top + 12) }]} behavior={Platform.OS === "ios" ? "padding" : Platform.OS === "android" ? "height" : undefined}>
    <Pressable accessibilityRole="button" accessibilityLabel={`Dismiss ${spec.title.toLowerCase()}`} onPress={onDismiss} style={StyleSheet.absoluteFill} />
    <View ref={content} style={s.card} accessibilityViewIsModal
      {...(Platform.OS === "web" ? { role: spec.kind ?? "dialog", "aria-modal": true, "aria-label": spec.title, "aria-describedby": spec.description ? descriptionId : undefined, tabIndex: -1 } : {})}>
      <MotionView style={{ flexShrink: 1 }}><ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentContainerStyle={[s.content, { paddingBottom: Math.max(24, insets.bottom + 12) }]}>
        <View style={s.header}><Text accessibilityRole="header" style={[s.title, { flex: 1 }]}>{spec.title}</Text><Pressable accessibilityRole="button" accessibilityLabel={"Close " + spec.title} onPress={onDismiss} style={s.close}><AppIcon name="close" size={20} color={c.muted} /></Pressable></View>
        {spec.description && <Text nativeID={descriptionId} style={s.description}>{spec.description}</Text>}
        {spec.content}
      </ScrollView></MotionView>
    </View>
  </KeyboardAvoidingView>;
}
const s = StyleSheet.create({
  host: { flex: 1, minHeight: 0 }, overlay: { ...StyleSheet.absoluteFill, zIndex: 100, backgroundColor: "#18181866", alignItems: "center", justifyContent: "flex-end" },
  card: { width: "100%", maxWidth: 600, maxHeight: "100%", borderTopLeftRadius: 26, borderTopRightRadius: 26, backgroundColor: c.paper, overflow: "hidden" }, content: { padding: 20, gap: 16 },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 }, close: { width: 40, height: 40, alignItems: "center", justifyContent: "center" },
  title: { fontFamily: f.semibold, fontSize: 23, lineHeight: 30, letterSpacing: -0.5, color: c.ink }, description: { fontFamily: f.regular, fontSize: 14, lineHeight: 22, color: c.secondary },
});
