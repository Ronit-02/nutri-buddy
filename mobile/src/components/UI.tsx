import React from "react";
import {
  StyleProp,
  StyleSheet,
  Text,
  TextStyle,
  View,
  ViewStyle,
} from "react-native";
import { ArrowUpRight, ChevronRight } from "lucide-react-native";
import Svg, { Circle } from "react-native-svg";
import { card, colors as c, fonts as f } from "../theme";
import { MotionPressable as Pressable } from "./Motion";

export function Label({
  children,
  style,
}: {
  children: React.ReactNode;
  style?: StyleProp<TextStyle>;
}) {
  return <Text style={[s.label, style]}>{children}</Text>;
}

export function Card({
  children,
  style,
  testID,
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}) {
  return <View style={[s.card, style]} testID={testID}>{children}</View>;
}

export function Button({
  title,
  onPress,
  icon,
  secondary = false,
  style,
  disabled = false,
  accessibilityLabel,
}: {
  title: string;
  onPress: () => void;
  icon?: React.ReactNode;
  secondary?: boolean;
  style?: StyleProp<ViewStyle>;
  disabled?: boolean;
  accessibilityLabel?: string;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        s.button,
        secondary && s.buttonSecondary,
        style,
        pressed && { opacity: 0.82 },
        disabled && { opacity: 0.5 },
      ]}
    >
      {icon}
      <Text style={[s.buttonText, secondary && { color: c.ink }]}>{title}</Text>
    </Pressable>
  );
}

export function IconButton({
  label,
  onPress,
  children,
  style,
  disabled = false,
}: {
  label: string;
  onPress: () => void;
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      accessibilityState={{ disabled }}
      onPress={onPress}
      style={({ pressed }) => [
        s.iconButton,
        style,
        pressed && { backgroundColor: c.accentSoft },
        disabled && { opacity: 0.35 },
      ]}
    >
      {children}
    </Pressable>
  );
}

export function TextLink({
  title,
  onPress,
  arrow = false,
}: {
  title: string;
  onPress: () => void;
  arrow?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      onPress={onPress}
      style={({ pressed }) => [s.link, pressed && { opacity: 0.6 }]}
    >
      <Text style={s.linkText}>{title}</Text>
      {arrow ? (
        <ArrowUpRight size={15} color={c.ink} />
      ) : (
        <ChevronRight strokeWidth={1.5} size={15} color={c.ink} />
      )}
    </Pressable>
  );
}

export function ProgressBar({
  progress,
  color = c.progress,
  background = c.track,
  height = 4,
}: {
  progress: number;
  color?: string;
  background?: string;
  height?: number;
}) {
  return (
    <View
      style={{
        backgroundColor: background,
        height,
        borderRadius: 2,
        overflow: "hidden",
        width: "100%",
      }}
    >
      <View
        style={{
          width: `${Math.min(100, Math.max(0, progress * 100))}%`,
          height,
          backgroundColor: color,
          borderRadius: 2,
        }}
      />
    </View>
  );
}

export function CalorieRing({
  progress,
  size = 180,
  children,
}: {
  progress: number;
  size?: number;
  children?: React.ReactNode;
}) {
  const radius = (size - 15) / 2;
  const circumference = 2 * Math.PI * radius;
  return (
    <View
      style={{
        width: size,
        height: size,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke="#FFFFFF"
          strokeOpacity={0.7}
          strokeWidth="10"
          fill="none"
        />
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={c.ink}
          strokeWidth="10"
          fill="none"
          strokeDasharray={`${circumference * Math.min(1, progress)} ${circumference}`}
          strokeLinecap="round"
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </Svg>
      {children}
    </View>
  );
}

export const typography = StyleSheet.create({
  title: {
    fontFamily: f.semibold,
    fontSize: 28,
    letterSpacing: -0.9,
    color: c.ink,
  },
  heading: {
    fontFamily: f.semibold,
    fontSize: 16,
    letterSpacing: -0.3,
    color: c.ink,
  },
  body: { fontFamily: f.regular, fontSize: 14, lineHeight: 22, color: c.muted },
  small: { fontFamily: f.medium, fontSize: 12, color: c.muted, lineHeight: 18 },
  eyebrow: {
    fontFamily: f.semibold,
    fontSize: 12,
    letterSpacing: 1.1,
    color: c.muted,
  },
});

const s = StyleSheet.create({
  label: { fontFamily: f.medium, color: c.muted, fontSize: 13 },
  card: {
    padding: 20,
    borderRadius: 22,
    backgroundColor: c.paper,
    ...card,
  },
  button: {
    minHeight: 48,
    backgroundColor: c.accent,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    gap: 9,
    paddingHorizontal: 19,
    paddingVertical: 13,
  },
  buttonSecondary: {
    backgroundColor: c.paper,
    borderWidth: 1,
    borderColor: c.line,
  },
  buttonText: {
    fontFamily: f.semibold,
    color: c.ink,
    fontSize: 13,
    flexShrink: 1,
  },
  iconButton: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: c.line,
    backgroundColor: c.paper,
  },
  link: {
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingVertical: 9,
  },
  linkText: { fontFamily: f.medium, fontSize: 12, color: c.ink },
});
