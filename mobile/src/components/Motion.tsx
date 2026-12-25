import React, { createContext, forwardRef, useContext, useEffect, useState } from "react";
import { Animated, Easing, Platform, Pressable, type PressableProps, type ViewProps } from "react-native";
import { useReducedMotion } from "../hooks/useReducedMotion";

const ReducedMotion = createContext(true);
const AnimatedPressable = Animated.createAnimatedComponent(Pressable);
export const useAppReducedMotion = () => useContext(ReducedMotion);

export function MotionProvider({ children }: { children: React.ReactNode }) {
  const reduced = useReducedMotion();
  return <ReducedMotion.Provider value={reduced}>{children}</ReducedMotion.Provider>;
}

export const MotionPressable = forwardRef<React.ComponentRef<typeof Pressable>, PressableProps>(function MotionPressable(
  { style, onPressIn, onPressOut, children, disabled, accessibilityState, ...props }, ref,
) {
  const reduced = useContext(ReducedMotion);
  const [scale] = useState(() => new Animated.Value(1));
  const [pressed, setPressed] = useState(false);
  useEffect(() => {
    if (reduced || disabled) scale.setValue(1);
    return () => scale.stopAnimation();
  }, [disabled, reduced, scale]);
  const animatePress = (down: boolean) => {
    if (reduced || disabled) return;
    Animated.timing(scale, {
      toValue: down ? 0.97 : 1,
      duration: down ? 90 : 170,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: Platform.OS !== "web",
    }).start();
  };
  return <AnimatedPressable {...props} ref={ref} disabled={disabled} accessibilityState={accessibilityState}
    {...(Platform.OS === "web" && props.accessibilityRole === "button" && accessibilityState?.selected !== undefined ? { "aria-pressed": accessibilityState.selected } : {})}
    onPressIn={event => { setPressed(true); animatePress(true); onPressIn?.(event); }}
    onPressOut={event => { setPressed(false); animatePress(false); onPressOut?.(event); }}
    style={[typeof style === "function" ? style({ pressed }) : style, { transform: [{ scale }] }]}>
    {typeof children === "function" ? children({ pressed }) : children}
  </AnimatedPressable>;
});

export function MotionView({ children, style, ...props }: ViewProps) {
  const reduced = useContext(ReducedMotion);
  const [reveal] = useState(() => new Animated.Value(1));
  useEffect(() => {
    if (reduced) { reveal.setValue(1); return; }
    reveal.setValue(0);
    const animation = Animated.timing(reveal, {
      toValue: 1, duration: 260, easing: Easing.out(Easing.cubic),
      useNativeDriver: Platform.OS !== "web",
    });
    animation.start();
    return () => animation.stop();
  }, [reduced, reveal]);
  return <Animated.View {...props} style={[style, {
    opacity: reveal, transform: [{ translateY: reveal.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) }],
  }]}>{children}</Animated.View>;
}
