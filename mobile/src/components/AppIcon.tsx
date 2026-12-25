import React from "react";
import { Platform } from "react-native";
import { SvgXml } from "react-native-svg";
import glyphs from "./phosphor-glyphs.json";
import { colors } from "../theme";

export type IconName = keyof typeof glyphs;
export function AppIcon({ name, size = 22, color = colors.ink }: { name: IconName; size?: number; color?: string }) {
  return <SvgXml xml={'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" fill="' + color + '">' + glyphs[name] + '</svg>'} width={size} height={size} {...(Platform.OS === "web" ? { "aria-hidden": true } : { accessibilityElementsHidden: true, importantForAccessibility: "no-hide-descendants" as const })} />;
}
