import React from "react";
import Svg, { Path, Rect } from "react-native-svg";
import { colors } from "../theme";

export function BrandMark({ size = 32, inverse = false }: { size?: number; inverse?: boolean }) {
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      accessibilityLabel="Nutri Buddy logo"
    >
      <Rect x="1" y="1" width="34" height="34" rx="10" fill={inverse ? "transparent" : colors.accentSoft} />
      <Path
        d="M8 28V8L24 28V8M21 9C21 4 26 3 30 4C29 9 26 11 21 9Z"
        fill="none"
        stroke={inverse ? colors.onDeep : colors.accent}
        strokeWidth="1.7"
        strokeLinejoin="round"
        strokeLinecap="square"
      />
    </Svg>
  );
}
