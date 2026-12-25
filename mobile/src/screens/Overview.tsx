import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { card, colors as c, fonts as f, look, studioTheme } from "../theme";
import { StudioHome } from "./studio/StudioHome";

import { type Goals, type Meal, type Nutrients, loggedFiberCoverage } from "../data";
import { dateLabel, dateObject, loggingStats, weekDates } from "../dates";
import type { OverviewPreferences } from "../storage/model";
import type { GoalSettings } from "../goals";
import { useTracker } from "../context/TrackerContext";
import { DayArcCard, NutrientColumns } from "../components/NutritionDashboard";
import { TrackersSection } from "../components/Trackers";
import { MotionPressable as Pressable } from "../components/Motion";
import { AppIcon } from "../components/AppIcon";
import { mealWindow, useNow } from "../mealtime";

type Props = { meals: Meal[]; history: Meal[]; today: string; totals: Nutrients; goals: Goals; water: number; changeWater: (amount: number) => void; display: OverviewPreferences; goalSettings: GoalSettings; onAdd: () => void; onMeal: (meal: Meal) => void; onDiary: () => void; onProgress: () => void; onGoals: () => void; onSettings: () => void; };
export function Today(props: Props) {
 if (studioTheme) return <StudioHome {...props} />;
 return <TodayCurrent {...props} />;
}
function TodayCurrent(props: Props) {
 const tracker = useTracker(), stats = loggingStats(props.history, props.today, props.goals, props.goalSettings);
 const pending = props.meals.filter(meal => meal.nutritionStatus === "pending").length;
 const welcome = !props.history.length && !tracker.preferences.welcomeDismissed;
 const visible = Object.values(props.goalSettings.nutrientModes).some(mode => mode !== "hidden");
 // First-use guidance is a floating tip over the Add button (AppShell), not a card on this screen.
 // Inside a meal window, a quiet link offers that meal until any entry of that type exists today.
 const now = useNow(), due = mealWindow(now, tracker.preferences.reminderTimes);
 const entries = props.meals.filter(meal => meal.nutritionStatus !== "sample" && !meal.sampleImage);
 const prompt = !welcome && due && !entries.some(meal => meal.category === due) ? due : null;
 const primary = props.goalSettings.primaryGoal;
 const logged = props.meals.some(meal => meal.nutritionStatus !== "pending" && meal.nutritionStatus !== "sample" && !meal.sampleImage);
 // Colour-led looks draw the week and the main goal as one block.
 const joined = look.joined && props.display.week && props.display.energy && primary !== null && props.goalSettings.nutrientModes[primary] !== "hidden" && pending === 0;
 return <View>
  {/* The date, today's count (or the meal that is due) and the week share one compact card. */}
  <View style={[s.weekCard, !props.display.week && s.weekCardBare, joined && s.joined]}>
   <View style={s.greet} testID="greeting">
    <Text numberOfLines={1} style={s.greetText}>{dateObject(props.today).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })}</Text>
    {prompt ? <Pressable accessibilityRole="button" accessibilityLabel={"Log " + prompt.toLowerCase()} onPress={() => tracker.addMeal(props.today, prompt)} style={s.greetAction}><Text style={s.greetLink}>{"Log " + prompt.toLowerCase()}</Text><AppIcon name="right" size={14} color={look.onBlock.ink} /></Pressable>
     : entries.length > 0 && <Text style={s.greetCount}>{entries.length + (entries.length === 1 ? " meal" : " meals")}</Text>}
   </View>
   {props.display.week && <View style={s.week} testID="logging-week">{weekDates(props.today).map(date => {
    const isToday = date === props.today, met = stats.dates.has(date), logged = stats.logged.dates.has(date);
    return <Pressable key={date} accessibilityRole="button" accessibilityLabel={dateLabel(date) + (isToday ? ", today" : "") + (met ? ", goal achieved" : logged ? ", meals logged" : "")} accessibilityState={{ selected: isToday, disabled: date > props.today }} disabled={date > props.today} onPress={() => { tracker.setDiaryDate(date); tracker.navigate("Diary"); }} style={[s.day, isToday && s.dayToday]}>
     <Text style={[s.dayLabel, isToday && s.dayLabelToday]}>{dateObject(date).toLocaleDateString("en-GB", { weekday: "narrow" })}</Text>
     <Text style={[s.dayValue, isToday && s.dayValueToday, date > props.today && s.dayFuture]}>{dateObject(date).getDate()}</Text>
     {/* Green check: goal met. Grey dot: meals logged. */}
     <View style={s.mark}>{met ? <View style={s.metBadge}><AppIcon name="check" size={9} color={c.paper} /></View> : logged ? <View style={s.dayDot} /> : null}</View>
    </Pressable>;
   })}</View>}
  </View>
  {pending > 0 && <Pressable accessibilityRole="button" accessibilityLabel="Review meals awaiting nutrition" onPress={props.onDiary} style={s.pending}><AppIcon name="clock" size={16} /><View style={{ flex: 1 }}><Text style={s.pendingText}>Finish {pending === 1 ? "one meal" : pending + " meals"}</Text><Text style={s.note}>Nutrition still pending</Text></View><AppIcon name="right" size={16} /></Pressable>}
  <DayArcCard joined={joined} totals={props.totals} goals={props.goals} onGoals={props.onGoals} showEnergy={props.display.energy} showNutrients={false} goalSettings={props.goalSettings} fiberCoverage={loggedFiberCoverage(props.meals)} hasLoggedNutrition={logged} />
  {/* The static dashboard (main goal, then nutrients), then Trackers: things counted with + and − through the day. */}
  {props.display.nutrients && <NutrientColumns totals={props.totals} goals={props.goals} goalSettings={props.goalSettings} fiberCoverage={loggedFiberCoverage(props.meals)} hasLoggedNutrition={logged} withoutHero={!props.display.energy} />}
  <TrackersSection water={props.water} showWater={props.display.hydration} changeWater={props.changeWater} byDate={tracker.trackersByDate} today={props.today} preferences={tracker.preferences} setTracker={tracker.setTracker} setPreferences={tracker.setPreferences} notify={tracker.notify} />
  {/* The one edit button on Home: it opens the whole Goals & Home menu (goals, trackers, sections). */}
  <Pressable accessibilityRole="button" accessibilityLabel="Edit goals and Home" onPress={props.onGoals} style={s.editHome}><AppIcon name="sliders" size={17} color={c.secondary} /><Text style={s.editHomeText}>Edit goals & Home</Text></Pressable>
  {!visible && !props.display.hydration && <Pressable accessibilityRole="button" accessibilityLabel="Customize Home" onPress={props.onSettings} style={s.empty}><Text style={s.pendingText}>Make room for your day</Text><Text style={s.note}>Add a goal or tracker in Edit home.</Text></Pressable>}
 </View>;
}
export { WaterCard } from "../components/NutritionDashboard";
const s = StyleSheet.create({
 editHome: { marginTop: 14, minHeight: 48, borderRadius: 24, borderWidth: 1, borderColor: c.line, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },
 editHomeText: { fontFamily: f.semibold, fontSize: 14, lineHeight: 20, color: c.secondary },
 weekCard: { ...card, backgroundColor: look.week, borderRadius: 20, paddingHorizontal: 10, paddingTop: 4, paddingBottom: 10, marginBottom: 16 },
 joined: { borderBottomLeftRadius: 0, borderBottomRightRadius: 0, marginBottom: 0, paddingBottom: 2 },
 weekCardBare: { boxShadow: "none", backgroundColor: "transparent", paddingHorizontal: 0, paddingBottom: 0, marginBottom: 8 },
 greet: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12, minHeight: 44, paddingHorizontal: 6 },
 greetText: { flex: 1, fontFamily: f.semibold, fontSize: 14, lineHeight: 20, color: look.onBlock.ink },
 greetCount: { fontFamily: f.regular, fontSize: 13, lineHeight: 18, color: look.onBlock.muted },
 greetAction: { flexDirection: "row", alignItems: "center", gap: 3, minHeight: 44, paddingLeft: 8 },
 greetLink: { fontFamily: f.semibold, fontSize: 14, lineHeight: 20, color: look.onBlock.ink, borderBottomWidth: 2, borderBottomColor: c.accent },
 week: { flexDirection: "row", gap: 4 }, day: { flex: 1, alignItems: "center", gap: 4, paddingTop: 8, paddingBottom: 6, borderRadius: 14 },
 dayToday: { backgroundColor: look.onBlock.today },
 dayLabel: { fontFamily: f.regular, fontSize: 11, lineHeight: 14, color: c.muted }, dayLabelToday: { color: look.onBlock.ink, fontFamily: f.medium },
 dayValue: { fontFamily: f.medium, fontSize: 15, lineHeight: 20, color: look.onBlock.ink, fontVariant: ["tabular-nums"] }, dayValueToday: { fontFamily: f.bold }, dayFuture: { color: look.onBlock.future, fontFamily: f.regular },
 mark: { height: 14, alignItems: "center", justifyContent: "center" }, dayDot: { width: 5, height: 5, borderRadius: 3, backgroundColor: look.onBlock.dot },
 metBadge: { width: 14, height: 14, borderRadius: 7, backgroundColor: c.positive, alignItems: "center", justifyContent: "center" },
 pending: { flexDirection: "row", alignItems: "center", gap: 10, padding: 14, backgroundColor: c.accentSoft, borderRadius: 14, marginBottom: 16 }, pendingText: { fontFamily: f.medium, fontSize: 13, lineHeight: 20, color: c.ink }, note: { fontFamily: f.regular, fontSize: 12, lineHeight: 18, color: c.secondary }, empty: { gap: 8, padding: 20, ...card, backgroundColor: c.paper, borderRadius: 18 },
});
