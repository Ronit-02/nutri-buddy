import React, { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import Svg, { Rect } from "react-native-svg";
import { card, cardFill, colors as c, look, metricColors, fonts as f } from "../theme";
import type { Goals, Nutrients } from "../data";
import { defaultGoalSettings, goalDescription, metricLabels, metrics, metricUnit, targetMet, type GoalSettings } from "../goals";
import { MotionPressable as Pressable } from "./Motion";
import { AppIcon } from "./AppIcon";
import { formatAmount } from "../format";
import { glassMl, waterGoalGlasses, waterGoalMl } from "../trackers";

const clamp = (value: number) => Math.max(0, Math.min(1, value));
export const displayAmount = formatAmount;

export function DayArcCard({ totals, goals, onGoals, showEnergy = true, showNutrients = true, fiberCoverage = "complete", goalSettings = defaultGoalSettings, hasLoggedNutrition, children, waterFirst = true, joined = false }: {
 totals: Nutrients; goals: Goals; onGoals: () => void; showEnergy?: boolean; showNutrients?: boolean; fiberCoverage?: "complete" | "partial" | "unavailable"; goalSettings?: GoalSettings; hasLoggedNutrition?: boolean; children?: React.ReactNode; waterFirst?: boolean; joined?: boolean;
}) {
 const [width, setWidth] = useState(0);
 const modes = goalSettings.nutrientModes;
 const hero = goalSettings.primaryGoal;
 const hasHero = showEnergy && hero !== null && modes[hero] !== "hidden";
 const hasNutrition = hasLoggedNutrition ?? Object.values(totals).some(value => value > 0);
 const supporting = metrics.filter(key => modes[key] !== "hidden" && (!hasHero || key !== hero));
 // Goals get cards with progress bars; track-only metrics share one compact card (a whole card per number was mostly empty).
 const goalCards = supporting.filter(key => modes[key] === "goal"), tracked = supporting.filter(key => modes[key] === "track");
 const trackedHalf = goalCards.length % 2 === 1, cell = width ? (width - 16) / 2 : "47%";
 const active = metrics.filter(key => modes[key] === "goal");
 const completeCount = active.filter(key => hasNutrition && (key !== "fiber" || fiberCoverage === "complete") && targetMet(totals[key], goals[key], goalSettings.goalRules[key])).length;
 const hasSummary = showEnergy && !hero && active.length > 0;
 const known = hero !== "fiber" || fiberCoverage !== "unavailable";
 const complete = hero !== "fiber" || fiberCoverage === "complete";
 const value = hero ? totals[hero] : 0, target = hero ? goals[hero] : 1;
 const isGoal = hero !== null && modes[hero] === "goal";
 const met = hasNutrition && hero !== null && isGoal && complete && targetMet(value, target, goalSettings.goalRules[hero]);
 let remaining = "Start logging";
 if (hero && hasNutrition) {
  const rule = goalSettings.goalRules[hero];
  remaining = !complete ? "Partial data" : !isGoal ? "Track only" : met ? "Goal achieved" : rule.kind === "atLeast" ? displayAmount(Math.max(0, target - value)) + " " + metricUnit(hero) + " remaining" : rule.kind === "atMost" ? "Above your limit" : value < target ? "Below target range" : "Above target range";
 }
 return <View testID="daily-nutrition">
  {hasHero && hero && <View style={[s.hero, { backgroundColor: look.hero(hero) }, joined && s.heroJoined]}>
   {/* The main goal is named like the nutrient cards below (plain text, not a caps heading), only bigger and bolder. */}
   <Text style={[s.heroName, { color: look.onBlock.ink }]} numberOfLines={1}>{metricLabels[hero]}</Text>
   <View style={s.arcWrap} accessible accessibilityRole="image" accessibilityLabel={metricLabels[hero] + ": " + (known ? displayAmount(value) + " " + metricUnit(hero) : "unavailable") + (isGoal ? ", " + goalDescription(hero, goals, goalSettings) : ", track only") + (!complete ? ", incomplete data" : "")}>
    <Svg width="100%" height={120} viewBox="0 28 280 148">{Array.from({ length: 13 }, (_, i) => { const angle = 180 + i * 15, radians = angle * Math.PI / 180; return <Rect key={i} x={-7} y={-11} width={14} height={22} rx={5} fill={isGoal && known && i < Math.round(13 * clamp(value / target)) ? metricColors[hero] : look.onBlock.track} transform={"translate(" + (140 + 106 * Math.cos(radians)) + " " + (157 + 106 * Math.sin(radians)) + ") rotate(" + (angle + 90) + ")"} />; })}</Svg>
    <View style={s.arcCopy}><Text style={[s.arcValue, { color: look.onBlock.ink }]} adjustsFontSizeToFit numberOfLines={1}>{known ? displayAmount(value) : "\u2014"}<Text style={[s.arcUnit, { color: look.onBlock.muted }]}> {metricUnit(hero)}</Text></Text></View>
   </View>
   <View style={s.heroFooter}><Text style={[s.caption, s.onBlock]}>{isGoal ? (goalSettings.goalRules[hero].kind === "atLeast" ? ("Target ") + displayAmount(target) + " " + metricUnit(hero) : goalDescription(hero, goals, goalSettings)) : "Tracking today"}</Text><View style={s.completion}>{met && <AppIcon name="check" size={12} color={look.onBlock.ink} />}<Text style={[s.caption, s.onBlock, met && { color: look.onBlock.ink, fontFamily: f.semibold }]}>{remaining}</Text></View></View>
  </View>}
  {hasSummary && <View style={s.summary}><Text style={s.heroTitle}>Daily goals</Text><Text style={s.caption}>{completeCount} of {active.length} goals achieved</Text><Pressable accessibilityRole="button" accessibilityLabel="Edit daily goals" onPress={onGoals}><Text style={s.caption}>Edit daily goals</Text></Pressable></View>}
  {waterFirst && children && <View style={{marginTop:16}}>{children}</View>}
  {(showNutrients && supporting.length > 0 || !waterFirst && children) && <View onLayout={event => setWidth(event.nativeEvent.layout.width)} style={[s.grid, !hasHero && !hasSummary && { marginTop: 0 }]} testID="overview-nutrients">
   {showNutrients && goalCards.map(key => {
    const mode = modes[key], rule = goalSettings.goalRules[key], unit = metricUnit(key);
    const known = key !== "fiber" || fiberCoverage !== "unavailable", complete = key !== "fiber" || fiberCoverage === "complete";
    const met = hasNutrition && complete && mode === "goal" && targetMet(totals[key], goals[key], rule);
    const targetLabel = rule.kind === "atMost" ? "Max " + displayAmount(goals[key]) + " " + unit : rule.kind === "range" ? goalDescription(key, goals, goalSettings) : "of " + displayAmount(goals[key]) + " " + unit;
    // Track-only cards show context instead of jargon: a macro's share of today's energy, or its reference target.
    const energyShare = key === "protein" || key === "carbs" || key === "fat" ? Math.round(totals[key] * (key === "fat" ? 9 : 4) / Math.max(totals.calories, 1) * 100) : null;
    const trackLabel = !hasNutrition ? "Nothing logged yet" : energyShare !== null ? (totals.calories > 0 ? Math.min(energyShare, 100) + "% of energy" : "No energy logged") : "Target " + displayAmount(goals[key]) + " " + unit;
    const description = metricLabels[key] + ": " + (known ? displayAmount(totals[key]) + " " + unit : "not provided") + (mode === "goal" ? ", " + goalDescription(key, goals, goalSettings) : ", " + trackLabel.toLowerCase()) + (!complete && known ? ", partial data" : "") + (met ? ", goal achieved" : "");
    const left = rule.kind === "atLeast" && hasNutrition && complete && known && !met ? displayAmount(Math.max(0, goals[key] - totals[key])) + " " + unit + " to go" : null;
    return <View key={key} testID={"nutrient-" + metricLabels[key].toLowerCase()} style={[s.metric, { width: cell, backgroundColor: look.tile(key) }]} accessible accessibilityRole="image" accessibilityLabel={description}>
     <View style={s.metricName}><View style={[s.dot, { backgroundColor: metricColors[key] }]} /><Text style={[s.metricLabel, { flex: 1 }]}>{metricLabels[key]}</Text>{met && <View style={s.metBadge}><AppIcon name="check" size={9} color={c.paper} /></View>}</View>
     <Text style={s.metricValue} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>{known ? displayAmount(totals[key]) : "\u2014"}{known && <Text style={s.metricUnit}>{"\u00a0/ " + displayAmount(goals[key]) + " " + unit}</Text>}</Text>
     <View style={s.metricFooter}>{mode === "goal" && <View testID={"goal-progress-" + key} style={[s.track, { backgroundColor: look.tileTrack }]}><View style={[s.fill, { backgroundColor: metricColors[key], width: (complete && known ? clamp(totals[key] / goals[key]) * 100 : 0) + "%" }]} /></View>}<Text style={s.caption}>{!known ? "Not provided" : !complete ? "Partial data" : met ? "Goal met" : left ?? targetLabel}</Text></View>
    </View>;
   })}
   {showNutrients && tracked.length > 0 && <View testID="tracked-card" style={[s.metric, s.tracked, { width: trackedHalf ? cell : "100%", backgroundColor: look.tracked }]}>
    <Text style={s.metricLabel}>Also tracked</Text>
    <View style={trackedHalf ? s.trackList : s.trackRow}>{tracked.map(key => {
     const unit = metricUnit(key), known = key !== "fiber" || fiberCoverage !== "unavailable", complete = key !== "fiber" || fiberCoverage === "complete";
     return <View key={key} testID={"nutrient-" + metricLabels[key].toLowerCase()} style={trackedHalf ? s.trackLine : s.trackCell} accessible accessibilityRole="image" accessibilityLabel={metricLabels[key] + ": " + (known ? displayAmount(totals[key]) + " " + unit : "not provided") + (!complete && known ? ", partial data" : "")}>
      <View style={s.trackName}><View style={[s.dot, { backgroundColor: metricColors[key] }]} /><Text style={s.trackLabel}>{metricLabels[key]}</Text></View>
      <Text style={s.trackValue} numberOfLines={1}>{known ? displayAmount(totals[key]) : "\u2014"}<Text style={s.metricUnit}>{"\u00a0" + unit}{!complete && known ? " · partial" : ""}</Text></Text>
     </View>;
    })}</View>
   </View>}{!waterFirst && children}
  </View>}
 </View>;
}

/**
 * Home's static dashboard under the main goal: every other goal and tracked nutrient in a three-column row
 * (more wrap onto a new row). Goals show progress toward their target; tracked ones show the amount only.
 */
export function NutrientColumns({ totals, goals, goalSettings = defaultGoalSettings, fiberCoverage = "complete", hasLoggedNutrition, withoutHero = false, onEdit }: {
 totals: Nutrients; goals: Goals; goalSettings?: GoalSettings; fiberCoverage?: "complete" | "partial" | "unavailable"; hasLoggedNutrition?: boolean; withoutHero?: boolean; onEdit?: () => void;
}) {
 const modes = goalSettings.nutrientModes, hero = goalSettings.primaryGoal;
 const hasNutrition = hasLoggedNutrition ?? Object.values(totals).some(value => value > 0);
 const shown = metrics.filter(key => modes[key] !== "hidden" && (withoutHero || key !== hero));
 // Goals first, then track-only nutrients, so progress bars line up on the left.
 const keys = [...shown.filter(key => modes[key] === "goal"), ...shown.filter(key => modes[key] === "track")];
 const [rowWidth, setRowWidth] = useState(0), cell = rowWidth ? (rowWidth - 20) / 3 : "31%";
 if (!keys.length) return null;
 const columns = <View style={s.columns} onLayout={event => setRowWidth(event.nativeEvent.layout.width)}>{keys.map(key => {
   const mode = modes[key], rule = goalSettings.goalRules[key], unit = metricUnit(key), goal = mode === "goal";
   const known = key !== "fiber" || fiberCoverage !== "unavailable", complete = key !== "fiber" || fiberCoverage === "complete";
   const met = hasNutrition && complete && goal && targetMet(totals[key], goals[key], rule);
   const description = metricLabels[key] + ": " + (known ? displayAmount(totals[key]) + " " + unit : "not provided") + (goal ? ", " + goalDescription(key, goals, goalSettings) : "") + (!complete && known ? ", partial data" : "") + (met ? ", goal achieved" : "");
   const caption = !known ? "Not provided" : !complete ? "Partial data" : goal ? (rule.kind === "atMost" ? "Max " : "of ") + displayAmount(goals[key]) : "Tracking";
   return <View key={key} testID={"nutrient-" + metricLabels[key].toLowerCase()} style={[s.column, { width: cell, backgroundColor: look.tile(key) }]} accessible accessibilityRole="image" accessibilityLabel={description}>
    <View style={s.metricName}><Text style={[s.metricLabel, { flex: 1 }]} numberOfLines={1}>{metricLabels[key]}</Text>{met && <View style={s.metBadge}><AppIcon name="check" size={9} color={c.paper} /></View>}</View>
    <Text style={s.columnValue} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>{known ? displayAmount(totals[key]) : "\u2014"}<Text style={s.metricUnit}>{" " + unit}</Text></Text>
    {goal && <View testID={"goal-progress-" + key} style={[s.track, { backgroundColor: look.tileTrack }]}><View style={[s.fill, { backgroundColor: metricColors[key], width: (complete && known ? clamp(totals[key] / goals[key]) * 100 : 0) + "%" }]} /></View>}
    <Text style={s.caption} numberOfLines={1}>{caption}</Text>
   </View>;
  })}</View>;
 return <View testID="overview-nutrients">{columns}</View>;
}

export function WaterCard({ glasses, onChange }: { glasses: number; onChange: (amount: number) => void }) {
 return <View testID="water-card" style={[s.metric, s.water, { backgroundColor: look.tile("water") }]}>
  <View style={s.waterHead}><Text style={s.waterTitle}>Water</Text></View>
  <View style={s.waterBody}><AppIcon name="drop" size={22} color={c.secondary} /><View style={{ flex: 1, minWidth: 0 }}><Text style={s.waterValue} accessibilityLiveRegion="polite">{(glasses * glassMl / 1000).toLocaleString("en-US", { maximumFractionDigits: 2 })} L<Text style={s.metricUnit}>{" / " + waterGoalMl / 1000 + " L"}</Text></Text><View testID="water-progress" style={s.waterLevel} accessible accessibilityRole="progressbar" accessibilityLabel={displayAmount(glasses * glassMl) + " ml logged toward a " + displayAmount(waterGoalMl) + " ml water goal" + (glasses > waterGoalGlasses ? ", " + displayAmount((glasses - waterGoalGlasses) * glassMl) + " ml above goal" : "")} accessibilityValue={{ min: 0, max: waterGoalGlasses, now: Math.min(waterGoalGlasses, glasses), text: glasses + " glasses logged" }}>{Array.from({ length: waterGoalGlasses }, (_, index) => <View key={index} style={[s.waterSegment, { backgroundColor: look.tileTrack }, index < glasses && { backgroundColor: c.water }]} />)}</View></View>
   <View style={s.waterControls}><Pressable accessibilityRole="button" accessibilityLabel="Remove a glass of water" accessibilityState={{ disabled: glasses === 0 }} disabled={glasses === 0} onPress={() => onChange(-1)} style={[s.waterButton, glasses === 0 && { borderColor: c.line }]}><AppIcon name="minus" size={18} color={glasses === 0 ? "#B0B0AB" : c.ink} /></Pressable><Pressable accessibilityRole="button" accessibilityLabel="Add a glass of water" onPress={() => onChange(1)} style={[s.waterButton, { backgroundColor: c.accentSoft, borderColor: c.accentSoft }]}><AppIcon name="plus" size={18} /></Pressable></View>
  </View>
  <Text style={[s.caption, { marginTop: -8 }]}>{glasses} of {waterGoalGlasses} glasses · {glassMl} ml each</Text>
 </View>;
}
const s = StyleSheet.create({
 columns: { flexDirection: "row", flexWrap: "wrap", gap: 10, marginTop: 14 },
 column: { minWidth: 0, ...card, borderRadius: 16, padding: 12, gap: 6 },
 columnValue: { fontFamily: f.semibold, fontSize: 18, lineHeight: 24, color: c.ink, fontVariant: ["tabular-nums"] },
 heroJoined: { borderTopLeftRadius: 0, borderTopRightRadius: 0, paddingTop: 2 }, onBlock: { color: look.onBlock.muted },
 hero: { backgroundColor: cardFill, borderRadius: 20, ...card, paddingHorizontal: 18, paddingTop: 12, paddingBottom: 18 },
 heroTitle: { fontFamily: f.semibold, fontSize: 16, lineHeight: 22, letterSpacing: -0.25, color: c.ink },
 tag: { backgroundColor: look.onBlock.tag, borderWidth: 1, borderColor: look.tagEdge, paddingHorizontal: 7, paddingVertical: 2, borderRadius: 6 }, tagText: { fontFamily: f.regular, fontSize: 12, lineHeight: 16, color: look.onBlock.tagInk },
 arcWrap: { width: "100%", maxWidth: 228, height: 120, marginBottom: 2, alignSelf: "center" }, arcCopy: { position: "absolute", top: 54, left: 0, right: 0, alignItems: "center" },
 arcValue: { fontFamily: f.semibold, fontSize: 36, lineHeight: 44, letterSpacing: -1.5, color: c.ink, fontVariant: ["tabular-nums"] }, arcUnit: { fontFamily: f.regular, fontSize: 18, lineHeight: 22, letterSpacing: 0, color: c.secondary },
 heroFooter: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8, paddingTop: 4, flexWrap: "wrap" }, completion: { flexDirection: "row", alignItems: "center", gap: 4 },
 caption: { fontFamily: f.regular, fontSize: 12, lineHeight: 18, color: c.secondary },
 summary: { backgroundColor: cardFill, ...card, borderRadius: 20, padding: 18, gap: 10 },
 grid: { flexDirection: "row", flexWrap: "wrap", gap: 16, marginTop: 16 },
 metric: { minHeight: 128, borderRadius: 18, ...card, padding: 16, backgroundColor: c.paper, gap: 8 },
 heroName: { fontFamily: f.semibold, fontSize: 17, lineHeight: 22, letterSpacing: -0.2, marginTop: 4, marginBottom: 6 },
 metricName: { flexDirection: "row", alignItems: "center", gap: 7 },
 metricLabel: { fontFamily: f.medium, fontSize: 13, lineHeight: 18, color: c.ink },
 metBadge: { width: 16, height: 16, borderRadius: 8, backgroundColor: c.positive, alignItems: "center", justifyContent: "center" },
 metricValue: { fontFamily: f.semibold, fontSize: 24, lineHeight: 30, letterSpacing: -0.5, color: c.ink, fontVariant: ["tabular-nums"] }, metricUnit: { fontFamily: f.regular, fontSize: 12, lineHeight: 16, letterSpacing: 0, color: c.secondary },
 metricFooter: { marginTop: "auto", gap: 8 }, track: { height: 6, backgroundColor: c.track, borderRadius: 3, overflow: "hidden", width: "100%" }, fill: { height: 6, borderRadius: 3 },
 water: { width: "100%", justifyContent: "space-between", gap: 20 }, waterHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
 waterTitle: { fontFamily: f.semibold, fontSize: 16, lineHeight: 22, color: c.ink }, waterMeta: { fontFamily: f.regular, fontSize: 12, lineHeight: 16, color: c.secondary },
 waterBody: { flexDirection: "row", alignItems: "center", gap: 12 }, waterValue: { fontFamily: f.semibold, fontSize: 22, lineHeight: 28, letterSpacing: -0.4, color: c.ink, fontVariant: ["tabular-nums"] },
 waterLevel: { flexDirection: "row", gap: 3, maxWidth: 164, marginTop: 10 }, waterSegment: { flex: 1, minWidth: 0, height: 4, borderRadius: 3, backgroundColor: c.track },
 waterControls: { flexDirection: "row", alignItems: "center", gap: 8 },
 tracked: { minHeight: 0, gap: 12 }, trackList: { gap: 12 }, trackRow: { flexDirection: "row", gap: 12 },
 trackLine: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }, trackCell: { flex: 1, minWidth: 0, gap: 4 }, trackRight: { alignItems: "flex-end" },
 trackName: { flexDirection: "row", alignItems: "center", gap: 7 }, dot: { width: 8, height: 8, borderRadius: 4 },
 trackLabel: { fontFamily: f.regular, fontSize: 13, lineHeight: 18, color: c.secondary },
 trackValue: { fontFamily: f.semibold, fontSize: 18, lineHeight: 23, color: c.ink, fontVariant: ["tabular-nums"] }, trackShare: { fontFamily: f.regular, fontSize: 11, lineHeight: 15, color: c.secondary },
 welcome: { marginTop: 14, paddingTop: 14, borderTopWidth: 1, borderTopColor: c.cardEdge, gap: 12 }, welcomeText: { fontFamily: f.regular, fontSize: 13, lineHeight: 19, color: c.ink },
 welcomeActions: { flexDirection: "row", alignItems: "center", gap: 16 }, welcomeButton: { minHeight: 44, paddingHorizontal: 16, borderRadius: 12, backgroundColor: c.accent, flexDirection: "row", alignItems: "center", gap: 6 },
 welcomeButtonText: { fontFamily: f.semibold, fontSize: 14, color: c.ink }, welcomeLink: { minHeight: 44, justifyContent: "center" }, welcomeLinkText: { fontFamily: f.semibold, fontSize: 14, color: c.ink, textDecorationLine: "underline" }, waterButton: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, borderColor: c.line, alignItems: "center", justifyContent: "center" },
});
