import React from "react";
import Svg, { G, Path, Rect } from "react-native-svg";
import { colors as c } from "../theme";
import logo from "./logo-mark.json";

// The Nutri Buddy mark (option B as approved): a monoline n with a leaf off its shoulder.
// Geometry lives in logo-mark.json, shared with Loading.tsx and scripts/render-logo.cjs so every use matches.
export function LogoGlyph({ color = c.ink, leaf = true, small = false }: { color?: string; leaf?: boolean; small?: boolean }) {
  return (
    <G transform={small ? logo.transformSmall : logo.transform}>
      <Path d={logo.n} fill="none" stroke={color} strokeWidth={logo.stroke} strokeLinecap="round" strokeLinejoin="round" />
      {leaf && <Path d={logo.leaf} fill={color} />}
    </G>
  );
}

export function BrandMark({ size = 28 }: { size?: number; inverse?: boolean }) {
  // Small sizes use the tighter padding and rounder tile from the approved header preview.
  const small = size <= 40;
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100" accessibilityLabel="Nutri Buddy logo">
      <Rect width="100" height="100" rx={small ? logo.tileRadiusSmall : logo.tileRadius} fill={c.accent} />
      <LogoGlyph small={small} />
    </Svg>
  );
}
