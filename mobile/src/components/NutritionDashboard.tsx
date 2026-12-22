import React, { forwardRef, useEffect, useId, useState } from "react";
import { Animated, StyleSheet, Text, View } from "react-native";
import Svg, { ClipPath, Defs, Ellipse, G, LinearGradient, Path, Pattern, Rect, Stop } from "react-native-svg";
import { colors as c, fonts as f } from "../theme";
import type { Goals, Nutrients } from "../data";
import { useReducedMotion } from "../hooks/useReducedMotion";
import { Card, TextLink } from "./UI";

// Animated supplies a View-only collapsable flag; SVG web nodes must not receive it.
const MotionRect = forwardRef<Rect, React.ComponentProps<typeof Rect> & { collapsable?: boolean }>(function MotionRect({ collapsable: _collapsable, ...props }, ref) { return <Rect ref={ref} {...props} />; });
const MotionEllipse = forwardRef<Ellipse, React.ComponentProps<typeof Ellipse> & { collapsable?: boolean }>(function MotionEllipse({ collapsable: _collapsable, ...props }, ref) { return <Ellipse ref={ref} {...props} />; });
const MotionGroup = forwardRef<React.ComponentRef<typeof G>, React.ComponentProps<typeof G> & { collapsable?: boolean }>(function MotionGroup({ collapsable: _collapsable, ...props }, ref) { return <G ref={ref} {...props} />; });
const AnimatedRect = Animated.createAnimatedComponent(MotionRect);
const AnimatedEllipse = Animated.createAnimatedComponent(MotionEllipse);
const AnimatedGroup = Animated.createAnimatedComponent(MotionGroup);
const clamp = (value: number) => Math.min(1, Math.max(0, value));
export const displayAmount = (value: number) => value.toLocaleString("en-US", { maximumFractionDigits: 1 });

export function DayArcCard({ totals, goals, onGoals, showEnergy = true, showNutrients = true, fiberCoverage = "complete" }: { totals: Nutrients; goals: Goals; onGoals: () => void; showEnergy?: boolean; showNutrients?: boolean; fiberCoverage?: "complete" | "partial" | "unavailable" }) {
  const ratio = totals.calories / goals.calories;
  const difference = Math.round((totals.calories - goals.calories) * 10) / 10;
  const arcLength = Math.PI * 108;
  return <Card style={s.energyCard} testID="daily-nutrition">
    <View style={s.between}><Text style={s.heading}>{showEnergy ? "Daily energy" : "Nutrients"}</Text>{showEnergy && <View style={s.percent}><Text style={s.percentText}>{Math.round(ratio * 100)}% of goal</Text></View>}</View>
    {showEnergy && <>
    <View style={s.arc} accessible accessibilityRole="image" accessibilityLabel={`${displayAmount(totals.calories)} of ${displayAmount(goals.calories)} calories logged, ${Math.round(ratio * 100)} percent of your goal`}>
      <Svg width="100%" height={158} viewBox="0 0 260 150">
        <Path d="M22 125 A108 108 0 0 1 238 125" fill="none" stroke={c.track} strokeWidth={12} strokeLinecap="round" />
        <Path d="M22 125 A108 108 0 0 1 238 125" fill="none" stroke={c.accent} strokeWidth={12} strokeLinecap="round" strokeOpacity={ratio > 0 ? 1 : 0} strokeDasharray={`${arcLength * clamp(ratio)} ${arcLength}`} />
      </Svg>
      <View style={s.arcCopy}><Text style={s.arcLabel}>Energy logged</Text><Text style={s.arcValue}>{displayAmount(totals.calories)}</Text><Text style={s.arcLabel}>kcal today</Text></View>
    </View>
    <View style={s.between}><Text style={s.tiny}>0 kcal</Text><Text style={s.tiny}>Goal {displayAmount(goals.calories)}</Text></View>
    <View style={s.balance}><Text style={s.balanceLabel}>{difference > 0 ? "Above calorie goal" : difference === 0 ? "Daily goal reached" : "In today’s log"}</Text><Text style={s.balanceValue}>{difference > 0 ? `+${displayAmount(difference)} kcal` : difference === 0 ? `${displayAmount(goals.calories)} kcal logged` : `${displayAmount(-difference)} kcal remaining`}</Text></View>
    </>}
    {showNutrients && <View style={[s.macros, !showEnergy && { borderTopWidth: 0, marginTop: 0 }]} testID="overview-nutrients">
      {([
        ["Protein", totals.protein, goals.protein, c.protein],
        ["Carbs", totals.carbs, goals.carbs, c.carbs],
        ["Fat", totals.fat, goals.fat, c.fat],
      ] as const).map(([label, value, goal, color]) => <NutrientTower key={label} label={label} value={value} goal={goal} color={color} />)}
      <NutrientTower label="Fiber" value={fiberCoverage === "unavailable" ? null : totals.fiber} color="#758B46" coverage={fiberCoverage} />
    </View>}
    <View style={s.energyFooter}><Text style={s.tiny}>Based on logged nutrition</Text><TextLink title="Edit daily goals" onPress={onGoals} /></View>
  </Card>;
}

function NutrientTower({ label, value, goal, color, coverage = "complete" }: { label: string; value: number | null; goal?: number; color: string; coverage?: "complete" | "partial" | "unavailable" }) {
  const id = useId().replace(/:/g, "");
  const reduced = useReducedMotion();
  const known = value !== null;
  const ratio = known && coverage === "complete" && goal !== undefined && goal > 0 ? value / goal : null;
  const fill = ratio === null ? 0 : clamp(ratio);
  const extra = ratio === null ? null : Math.round((value! - goal!) * 10) / 10;
  const [level] = useState(() => new Animated.Value(fill));
  useEffect(() => {
    level.stopAnimation();
    if (reduced || ratio === null) { level.setValue(fill); return; }
    const animation = Animated.timing(level, { toValue: fill, duration: 420, useNativeDriver: false });
    animation.start();
    return () => animation.stop();
  }, [fill, level, ratio, reduced]);
  let status: string;
  if (!known) status = "Not provided";
  else if (coverage === "partial") status = "Some missing";
  else if (ratio === null) status = "Amount logged";
  else if (extra! > 0) status = `+${displayAmount(extra!)} g above`;
  else if (extra === 0) status = "Goal met";
  else status = `${Math.round(ratio * 100)}% of goal`;
  const description = `${label}: ${known ? `${displayAmount(value)} grams${coverage === "partial" ? " known, some values missing" : " logged"}` : "not provided"}${goal === undefined ? ", no goal set" : `, goal ${displayAmount(goal)} grams`}${extra !== null && extra > 0 ? `, ${displayAmount(extra)} grams above your goal` : ""}`;
  const y = level.interpolate({ inputRange: [0, 1], outputRange: [112, 2] });
  return <View style={s.macro} accessible accessibilityRole="image" accessibilityLabel={description} testID={`nutrient-${label.toLowerCase()}`}>
    <Text style={s.macroLabel}>{label}</Text>
    <Text style={s.macroValue} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>{known ? displayAmount(value) : "\u2014"}{known && <Text style={s.unit}> g</Text>}</Text>
    <View style={s.tower}>
      <Svg width={42} height={112} viewBox="0 0 44 114">
        <Defs>
          <ClipPath id={`tower-${id}`}><Rect x={2} y={2} width={40} height={110} rx={20} /></ClipPath>
          <LinearGradient id={`tower-liquid-${id}`} x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor={color} stopOpacity={0.7} /><Stop offset="1" stopColor={color} /></LinearGradient>
          <Pattern id={`tower-unknown-${id}`} width={7} height={7} patternUnits="userSpaceOnUse" patternTransform="rotate(35)"><Path d="M0 0V7" stroke="#D8E1CC" strokeWidth={2} /></Pattern>
        </Defs>
        <Rect x={1} y={1} width={42} height={112} rx={21} fill="#F2F4EB" stroke="#CDD7C4" strokeWidth={1} />
        <G clipPath={`url(#tower-${id})`}>
          {ratio === null ? <Rect x={2} y={2} width={40} height={110} fill={`url(#tower-unknown-${id})`} /> : <G opacity={ratio > 0 ? 1 : 0}>
            <AnimatedRect x={2} y={y} width={40} height={110} fill={`url(#tower-liquid-${id})`} />
            <AnimatedEllipse cx={22} cy={y} rx={21} ry={3} fill="#FFFFFF" fillOpacity={0.25} />
          </G>}
          {[31, 54, 77, 100].map(mark => <Path key={mark} d={`M35 ${mark}H40`} stroke="#FFFFFF" strokeOpacity={0.7} strokeWidth={1} />)}
        </G>
        <Rect x={6} y={6} width={32} height={102} rx={16} fill="none" stroke="#FFFFFF" strokeOpacity={0.58} strokeWidth={1} />
      </Svg>
    </View>
    <Text style={s.goal}>{goal === undefined ? "No goal set" : `Goal ${displayAmount(goal)} g`}</Text>
    <View style={[s.surplus, extra !== null && extra >= 0 && s.surplusMet]}><Text style={[s.surplusText, extra !== null && extra >= 0 && { color: c.accentDark }]}>{status}</Text></View>
  </View>;
}

export function WaterGlass({ glasses }: { glasses: number }) {
  const reduced = useReducedMotion();
  const id = useId().replace(/:/g, "");
  const [level] = useState(() => new Animated.Value(clamp(glasses / 8)));
  const [spill] = useState(() => new Animated.Value(glasses > 8 ? 1 : 0));
  const overflowing = glasses > 8;
  useEffect(() => {
    level.stopAnimation();
    if (reduced) { level.setValue(clamp(glasses / 8)); return; }
    const animation = Animated.timing(level, { toValue: clamp(glasses / 8), duration: 480, useNativeDriver: false });
    animation.start();
    return () => animation.stop();
  }, [glasses, reduced, level]);
  useEffect(() => {
    spill.stopAnimation();
    if (!overflowing || reduced) { spill.setValue(overflowing ? 1 : 0); return; }
    spill.setValue(0);
    const animation = Animated.timing(spill, { toValue: 1, duration: 650, useNativeDriver: false });
    animation.start();
    return () => animation.stop();
  }, [overflowing, reduced, spill]);
  const y = level.interpolate({ inputRange: [0, 1], outputRange: [138, 15] });
  return <View style={s.glass} testID="water-glass" accessible accessibilityRole="image" accessibilityLabel={`${displayAmount(glasses * 250)} ml logged toward a 2,000 ml water goal${overflowing ? `, ${displayAmount((glasses - 8) * 250)} ml above goal` : ""}`}>
    <Svg width={128} height={164} viewBox="0 0 132 164">
      <Defs>
        <ClipPath id={`glass-${id}`}><Path d="M21 15H94L90 116Q88 138 58 138Q28 138 26 116Z" /></ClipPath>
        <LinearGradient id={`liquid-${id}`} x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor="#8DBBC2" /><Stop offset="1" stopColor={c.water} /></LinearGradient>
        <LinearGradient id={`sheen-${id}`} x1="0" y1="0" x2="1" y2="0"><Stop offset="0" stopColor="#FFFFFF" stopOpacity={0.8} /><Stop offset=".35" stopColor="#FFFFFF" stopOpacity={0.1} /><Stop offset="1" stopColor="#FFFFFF" stopOpacity={0.4} /></LinearGradient>
      </Defs>
      <Path d="M18 12H98L94 117Q92 143 58 143Q24 143 22 117Z" fill="#F7FCFC" stroke="#A8C6CB" strokeWidth={2} />
      <G clipPath={`url(#glass-${id})`}>
        <AnimatedRect x={20} y={y} width={78} height={level.interpolate({ inputRange: [0, 1], outputRange: [0, 123] })} fill={`url(#liquid-${id})`} fillOpacity={0.85} />
        {glasses > 0 && <AnimatedEllipse cx={58} cy={y} rx={39} ry={4} fill="#B2D3D6" fillOpacity={0.8} />}
        <Path d="M28 20L32 114Q34 131 54 132" fill="none" stroke={`url(#sheen-${id})`} strokeWidth={3} strokeLinecap="round" />
      </G>
      <Path d="M25 21H91L87 115Q86 133 58 133Q31 133 30 115Z" fill="none" stroke="#FFFFFF" strokeWidth={1} strokeOpacity={0.45} />
      <Ellipse cx={58} cy={12} rx={40} ry={4} fill="#FFFFFF" fillOpacity={0.2} stroke="#B0CDD1" strokeWidth={1.5} />
      {[35, 57, 79, 101].map(mark => <Path key={mark} d={`M80 ${mark}H87`} stroke="#8BAEB5" strokeOpacity={0.55} strokeWidth={1} />)}
      {overflowing && <AnimatedGroup opacity={spill} id={`hydration-spill-${id}`}>
        <Path d="M86 10C94 7 104 10 104 19C103 30 99 38 102 49C105 60 103 70 101 81L98 81C99 69 101 62 98 51C95 39 101 28 100 20C100 15 94 14 87 15Z" fill={c.water} fillOpacity={0.63} />
        <Path d="M91 11C100 10 103 14 102 20C101 29 99 37 100 43" fill="none" stroke="#D4EBED" strokeWidth={1.3} strokeLinecap="round" />
        <Path d="M100 89C101 93 104 96 103 100C102 104 97 103 97 99C97 95 99 92 100 89Z" fill={c.water} fillOpacity={0.64} />
        <Ellipse cx={103} cy={148} rx={22} ry={4} fill={c.water} fillOpacity={0.2} />
        <Ellipse cx={105} cy={147} rx={11} ry={2} fill="none" stroke={c.water} strokeWidth={0.8} strokeOpacity={0.23} />
        {reduced ? <Ellipse cx={102} cy={126} rx={2} ry={3} fill={c.water} fillOpacity={0.55} /> : <AnimatedEllipse cx={102} cy={spill.interpolate({ inputRange: [0, 1], outputRange: [108, 145] })} rx={2} ry={3.5} fill={c.water} opacity={spill.interpolate({ inputRange: [0, 0.25, 0.8, 1], outputRange: [0, 0.65, 0.65, 0] })} />}
      </AnimatedGroup>}
    </Svg>
  </View>;
}

const s = StyleSheet.create({
  between: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 },
  energyCard: { padding: 19, borderRadius: 24 },
  heading: { fontFamily: f.semibold, fontSize: 14, color: c.ink },
  percent: { backgroundColor: c.accentSoft, borderRadius: 15, paddingHorizontal: 9, paddingVertical: 5 },
  percentText: { fontFamily: f.medium, fontSize: 10, color: c.accentDark },
  arc: { height: 158, maxWidth: 310, width: "100%", alignSelf: "center", marginTop: 15, position: "relative" },
  arcCopy: { position: "absolute", left: 0, right: 0, bottom: 11, alignItems: "center", gap: 3 },
  arcLabel: { fontFamily: f.regular, fontSize: 10, color: c.muted },
  arcValue: { fontFamily: f.semibold, fontSize: 44, lineHeight: 51, letterSpacing: -1.8, color: c.ink, fontVariant: ["tabular-nums"] },
  tiny: { fontFamily: f.regular, fontSize: 10, lineHeight: 17, color: c.muted },
  balance: { backgroundColor: c.accentSoft, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 12, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8, flexWrap: "wrap", marginTop: 15 },
  balanceLabel: { fontFamily: f.regular, fontSize: 11, color: c.muted },
  balanceValue: { fontFamily: f.semibold, fontSize: 11, color: c.ink },
  macros: { flexDirection: "row", gap: 8, borderTopWidth: 1, borderTopColor: c.line, paddingTop: 17, marginTop: 17 },
  macro: { flex: 1, minWidth: 0, alignItems: "center" },
  macroLabel: { fontFamily: f.medium, fontSize: 11, color: c.muted, marginBottom: 7 },
  macroValue: { alignSelf: "stretch", textAlign: "center", minHeight: 30, fontFamily: f.semibold, fontSize: 23, letterSpacing: -0.7, color: c.ink },
  unit: { fontFamily: f.regular, fontSize: 11, letterSpacing: 0, color: c.muted },
  tower: { width: 42, height: 112, marginTop: 13, marginBottom: 10 },
  goal: { minHeight: 28, lineHeight: 14, fontFamily: f.regular, fontSize: 10, color: c.muted, textAlign: "center" },
  surplus: { minHeight: 36, marginTop: 2, paddingHorizontal: 5, paddingVertical: 4, borderRadius: 7, justifyContent: "center", maxWidth: "100%" },
  surplusMet: { backgroundColor: c.accentSoft },
  surplusText: { fontFamily: f.medium, fontSize: 9, lineHeight: 14, color: c.muted, textAlign: "center" },
  energyFooter: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap", marginTop: 9 },
  glass: { width: 128, height: 164, flexShrink: 0 },
});
