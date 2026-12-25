import React, { useEffect, useState } from "react";
import { Animated, Easing, Platform, StyleSheet, View } from "react-native";
import Svg, { G, Path, Rect, type PathProps } from "react-native-svg";
import { colors as c, fonts as f } from "../theme";
import { useReducedMotion } from "../hooks/useReducedMotion";
import logo from "./logo-mark.json";

const native = Platform.OS !== "web";
// Where the leaf meets the n, in the 100-unit tile: the leaf grows from this point.
const pivot = { x: logo.translate[0] + logo.leafBase[0] * logo.scale, y: logo.translate[1] + logo.leafBase[1] * logo.scale };

function useLoop(enabled: boolean, make: (value: Animated.Value) => Animated.CompositeAnimation) {
  const [value] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!enabled) { value.setValue(0); return; }
    const loop = Animated.loop(make(value));
    loop.start();
    return () => loop.stop();
  }, [enabled, make, value]);
  return value;
}

// The sprout keeps one shared clock, so the startup screen (fonts loading) and the diary-loading screen that replaces it
// continue the same loop instead of restarting it.
// On the web the page itself starts the sprout at first paint (public/index.html) and records when.
const sproutStart = (globalThis as { __nbSproutStart?: number }).__nbSproutStart ?? Date.now(), sproutMs = 2400;
function useSprout(enabled: boolean) {
  const [value] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!enabled) { value.setValue(0); return; }
    let stopped = false, current: Animated.CompositeAnimation | null = null;
    const phase = ((Date.now() - sproutStart) % sproutMs) / sproutMs;
    value.setValue(phase);
    // Finish the current cycle from where the clock is, then loop whole cycles.
    current = Animated.timing(value, { toValue: 1, duration: (1 - phase) * sproutMs, easing: Easing.linear, useNativeDriver: false });
    current.start(({ finished }) => {
      if (!finished || stopped) return;
      value.setValue(0);
      current = Animated.loop(Animated.timing(value, { toValue: 1, duration: sproutMs, easing: Easing.linear, useNativeDriver: false }));
      current.start();
    });
    return () => { stopped = true; current?.stop(); };
  }, [enabled, value]);
  return value;
}
// Sprout, as approved on design-preview/loading-options-v2.html (2.4 s loop): the n draws itself in one stroke,
// the leaf grows out of the shoulder with a slight overshoot, both hold, then fade and the loop repeats.
// SVG stroke properties can't use the native driver, so this runs on the JS driver; it is a short, light loop.
// Animated adds collapsable={false} to what it animates; on web that would reach the SVG element as a DOM attribute.
const StrokePath = React.forwardRef<React.ComponentRef<typeof Path>, PathProps & { collapsable?: boolean }>(function StrokePath({ collapsable: _collapsable, ...props }, ref) {
  return <Path ref={ref} {...props} />;
});
const AnimatedPath = Animated.createAnimatedComponent(StrokePath);
const slide = (v: Animated.Value) => Animated.timing(v, { toValue: 1, duration: 1150, easing: Easing.inOut(Easing.cubic), useNativeDriver: native });

/** The logo drawing itself: the n is written in one stroke, then the leaf sprouts. Still when reduced motion is on. */
export function LoadingMark({ size = 60, animate = true }: { size?: number; animate?: boolean }) {
  const reduced = useReducedMotion(), moving = animate && !reduced;
  const t = useSprout(moving);
  const k = size / 100, dx = pivot.x * k - size / 2, dy = pivot.y * k - size / 2;
  const dash = logo.nLength + 2;   // a little extra so the round caps are fully covered before drawing
  const drawn = t.interpolate({ inputRange: [0, 0.45], outputRange: [dash, 0], extrapolate: "clamp", easing: Easing.bezier(0.6, 0, 0.3, 1) });
  const grow = t.interpolate({ inputRange: [0.4, 0.62], outputRange: [0, 1], extrapolate: "clamp", easing: Easing.bezier(0.3, 1.4, 0.5, 1) });
  // Fade in over the first moments so the round pen tip never sits alone as a dot, and fade out at the end.
  const fade = t.interpolate({ inputRange: [0, 0.12, 0.86, 1], outputRange: [0, 1, 1, 0] });
  return (
    <View style={{ width: size, height: size }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Svg width={size} height={size} viewBox="0 0 100 100" style={StyleSheet.absoluteFill}>
        <Rect width="100" height="100" rx={logo.tileRadius} fill={c.accent} />
      </Svg>
      <Animated.View style={[StyleSheet.absoluteFill, moving && { opacity: fade }]}>
        <Svg width={size} height={size} viewBox="0 0 100 100" style={StyleSheet.absoluteFill}>
          <G transform={logo.transform}>
            <AnimatedPath d={logo.n} fill="none" stroke={c.ink} strokeWidth={logo.stroke} strokeLinecap="round" strokeLinejoin="round"
              strokeDasharray={[dash, dash]} strokeDashoffset={moving ? drawn : 0} />
          </G>
        </Svg>
        {/* The leaf grows from where it meets the n: move that point to the centre, scale, move back. */}
        <Animated.View style={[StyleSheet.absoluteFill, moving && { transform: [{ translateX: dx }, { translateY: dy }, { scale: grow }, { translateX: -dx }, { translateY: -dy }] }]}>
          <Svg width={size} height={size} viewBox="0 0 100 100">
            <G transform={logo.transform}><Path d={logo.leaf} fill={c.ink} /></G>
          </Svg>
        </Animated.View>
      </Animated.View>
    </View>
  );
}

/** Three dots pulsing in turn, for small inline waits. */
export function LoadingDots({ label }: { label: string }) {
  const reduced = useReducedMotion();
  const v = useLoop(!reduced, slide);
  return (
    <View accessible accessibilityRole="progressbar" accessibilityLabel={label} style={s.dots}>
      {[0, 1, 2].map(i => <Animated.View key={i} style={[s.dot, reduced ? null : { opacity: v.interpolate({ inputRange: [0, i / 3, i / 3 + 0.2, Math.min(1, i / 3 + 0.45), 1], outputRange: [0.25, 0.25, 1, 0.25, 0.25], extrapolate: "clamp" }) }]} />)}
    </View>
  );
}

/**
 * Full-screen loading state: the sprouting mark and a short message. The mark shows at once (the startup screen in App.tsx
 * shows the same mark in the same place while fonts load, so the hand-over is seamless); the message fades in after a
 * moment so quick loads don't flash text. Without a message, its line is kept empty so the mark doesn't move.
 */
export function LoadingScreen({ message }: { message?: string }) {
  const reduced = useReducedMotion();
  const [appear] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const fade = Animated.timing(appear, { toValue: 1, duration: reduced ? 0 : 260, delay: 150, useNativeDriver: native });
    fade.start();
    return () => fade.stop();
  }, [appear, reduced]);
  return (
    <View testID="loading-screen" accessible accessibilityRole="progressbar" accessibilityLabel={message ?? "Opening Nutri Buddy"} accessibilityLiveRegion="polite" style={s.screen}>
      <LoadingMark />
      {message ? <Animated.Text style={[s.message, { opacity: appear }]}>{message}</Animated.Text> : <View style={{ height: 20 }} />}
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, alignItems: "center", justifyContent: "center", gap: 22, padding: 28, backgroundColor: c.paper },
  message: { fontFamily: f.medium, fontSize: 14, lineHeight: 20, color: c.secondary },
  dots: { flexDirection: "row", gap: 6, alignItems: "center", justifyContent: "center", minHeight: 24 },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: c.ink },
});
