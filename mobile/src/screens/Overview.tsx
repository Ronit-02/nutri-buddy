import React, { useState } from "react";
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import {
  ArrowUpRight,
  ChevronRight,
  Droplets,
  Minus,
  Plus,
  Clock3,
  Utensils,
} from "lucide-react-native";
import { colors as c, fonts as f } from "../theme";
import { OverviewHeader } from "../components/OverviewHeader";
import type { OverviewPreferences } from "../storage/model";
import { DayArcCard, WaterGlass, displayAmount } from "../components/NutritionDashboard";
import { Goals, Meal, Nutrients, loggedFiberCoverage } from "../data";
import { dateLabel, dateObject, localDate, weekDates } from "../dates";
import {
  Card,
  IconButton,
  ProgressBar,
  TextLink,
  typography as t,
} from "../components/UI";

type Props = {
  meals: Meal[];
  history: Meal[];
  today: string;
  totals: Nutrients;
  goals: Goals;
  water: number;
  changeWater: (amount: number) => void;
  display: OverviewPreferences;
  onAdd: () => void;
  onMeal: (meal: Meal) => void;
  onDiary: () => void;
  onProgress: () => void;
  onGoals: () => void;
  onSettings: () => void;
};

export function Today(props: Props) {
  const { width } = useWindowDimensions();
  const wide = width >= 1180;
  const coverage = loggedFiberCoverage(props.meals);
  const pending = props.meals.filter(meal => meal.nutritionStatus === "pending").length;
  const display = props.display;
  const main = display.energy || display.nutrients || display.latestMeal || pending > 0;
  return <View style={{ gap: 20 }}>
    <OverviewHeader meals={props.history} today={props.today} showWeek={display.week} onProgress={props.onProgress} />
    <View style={{ flexDirection: wide ? "row" : "column", gap: 23, alignItems: wide ? "flex-start" : "stretch" }}>
      {main && <View style={{ flex: 1, minWidth: 0, gap: 18 }}>
        {pending > 0 && <Pressable accessibilityRole="button" accessibilityLabel="Review meals awaiting nutrition" onPress={props.onDiary} style={s.pendingReview}>
          <Clock3 size={16} color={c.secondary} /><View style={{ flex: 1, gap: 4 }}><Text style={s.pendingText}>Finish {pending === 1 ? "one meal" : `${pending} meals`}</Text><Text style={s.trackingNote}>Nutrition still pending</Text></View><Text style={s.reviewLink}>Review</Text><ChevronRight size={14} color={c.secondary} />
        </Pressable>}
        {(display.energy || display.nutrients) && <DayArcCard totals={props.totals} goals={props.goals} onGoals={props.onGoals} showEnergy={display.energy} showNutrients={display.nutrients} fiberCoverage={coverage} />}
        {display.latestMeal && <LatestMeal meals={props.meals} onMeal={props.onMeal} onDiary={props.onDiary} />}
      </View>}
      {display.hydration && <View style={{ width: wide && main ? 294 : "100%" }}><WaterCard water={props.water} changeWater={props.changeWater} /></View>}
      {!main && !display.hydration && <Card style={{ flex: 1, gap: 10 }}><Text style={t.heading}>Make room for your day</Text><Text style={t.body}>Choose what appears on Overview in Settings.</Text><TextLink title="Customize overview" onPress={props.onSettings} /></Card>}
    </View>
  </View>;
}

function LatestMeal({ meals, onMeal, onDiary }: { meals: Meal[]; onMeal: (meal: Meal) => void; onDiary: () => void }) {
  // Resaving an earlier meal can change array order; use its actual logging time.
  const latest = meals.reduce<Meal | undefined>((current, meal) => !current || Date.parse(meal.loggedAt) >= Date.parse(current.loggedAt) ? meal : current, undefined);
  return <View style={{ gap: 10 }} testID="latest-meal">
    <View style={s.between}><Text style={t.heading}>Latest meal</Text><TextLink title="View diary" onPress={onDiary} /></View>
    {latest ? <Pressable accessibilityRole="button" accessibilityLabel={`View ${latest.name}`} onPress={() => onMeal(latest)} style={({ pressed }) => [s.latestMeal, pressed && { backgroundColor: c.subtle }]}>
      {latest.image ? <Image source={latest.image} style={s.latestImage} accessibilityLabel={latest.name} /> : <View style={[s.latestImage, s.noPhoto]}><Utensils size={23} color={c.accent} /></View>}
      <View style={{ flex: 1, minWidth: 0, gap: 6 }}>
        <Text style={s.latestName}>{latest.name}</Text>
        <Text style={s.trackingNote}>{latest.category}{" \u00b7 "}{latest.time}</Text>
        {latest.nutritionStatus === "pending" && <Text style={s.trackingNote}>Nutrition pending</Text>}
      </View>
      <View style={{ alignItems: "flex-end", gap: 5 }}><Text style={s.mealEnergy}>{latest.nutritionStatus === "pending" ? "\u2014" : displayAmount(latest.calories)}</Text><Text style={s.mealEnergyUnit}>{latest.nutritionStatus === "pending" ? "pending" : "kcal"}</Text></View>
      <ChevronRight size={14} color={c.muted} />
    </Pressable> : <Text style={t.small}>Your next meal will appear here.</Text>}
  </View>;
}

export function DateStrip({
  selected = localDate(),
  onSelect,
}: {
  selected?: string;
  onSelect?: (date: string) => void;
}) {
  return (
    <View style={s.weekStrip}>
      {weekDates(selected).map((date) => {
        const value = dateObject(date);
        const day = value.toLocaleDateString("en-GB", { weekday: "narrow" });
        const content = (
          <>
            <Text
              style={[s.dayLabel, date === selected && { color: "#FFFFFFCC" }]}
            >
              {day}
            </Text>
            <Text
              style={[s.dayNumber, date === selected && { color: c.paper }]}
            >
              {value.getDate()}
            </Text>
          </>
        );
        const style = [s.dateCell, date === selected && s.selectedDate];
        return onSelect ? (
          <Pressable
            key={date}
            accessibilityRole="button"
            accessibilityLabel={dateLabel(date)}
            accessibilityState={{ selected: date === selected }}
            onPress={() => onSelect(date)}
            style={style}
          >
            {content}
          </Pressable>
        ) : (
          <View key={date} style={style}>
            {content}
          </View>
        );
      })}
    </View>
  );
}

export function FuelCard({
  totals,
  goals,
  onGoals,
  label = "Logged energy",
}: {
  totals: Nutrients;
  goals: Goals;
  onGoals: () => void;
  label?: string;
}) {
  const over = totals.calories > goals.calories;
  return (
    <Card style={s.energyCard}>
      <View style={s.between}>
        <Text style={t.eyebrow}>{label.toUpperCase()}</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Edit daily goals"
          onPress={onGoals}
          style={s.row}
        >
          <Text style={s.goalLink}>
            Target {goals.calories.toLocaleString()}
          </Text>
          <ArrowUpRight size={12} color={c.muted} />
        </Pressable>
      </View>
      <View style={s.energyAmount}>
        <Text style={s.energyNumber}>{totals.calories.toLocaleString()}</Text>
        <Text style={s.energyUnit}>kcal</Text>
      </View>
      <ProgressBar progress={totals.calories / goals.calories} height={5} />
      <View style={s.between}>
        <Text style={s.remaining}>
          <Text style={{ fontFamily: f.semibold, color: c.ink }}>
            {Math.abs(goals.calories - totals.calories).toLocaleString()}
          </Text>{" "}
          kcal {over ? "above target" : "remaining"}
        </Text>
        <Text style={s.energyPercent}>
          {Math.round((totals.calories / goals.calories) * 100)}% of target
        </Text>
      </View>
    </Card>
  );
}

export function MacroCards({
  totals,
  goals,
}: {
  totals: Nutrients;
  goals: Goals;
}) {
  const { width } = useWindowDimensions();
  return (
    <View style={s.macros}>
      {[
        {
          label: "Protein",
          value: totals.protein,
          goal: goals.protein,
          color: c.accent,
        },
        {
          label: "Carbs",
          value: totals.carbs,
          goal: goals.carbs,
          color: "#567766",
        },
        { label: "Fat", value: totals.fat, goal: goals.fat, color: "#8A9F93" },
      ].map(({ label, value, goal, color }, index) => (
        <View
          key={label}
          style={[
            s.macro,
            index > 0 && s.macroDivider,
            width < 370 && { paddingHorizontal: 11 },
          ]}
        >
          <Text style={s.macroLabel}>{label}</Text>
          <Text style={s.macroNumber}>
            {value}
            <Text style={s.macroUnit}> g</Text>
          </Text>
          <Text style={s.macroGoal}>/ {goal} g</Text>
          <ProgressBar progress={value / goal} color={color} />
        </View>
      ))}
    </View>
  );
}

export function MealList({
  meals,
  onMeal,
  onDiary,
}: {
  meals: Meal[];
  onAdd: () => void;
  onMeal: (meal: Meal) => void;
  onDiary?: () => void;
}) {
  const [filter, setFilter] = useState("All meals");
  const visible =
    filter === "All meals"
      ? meals
      : meals.filter((meal) => meal.category === filter);
  return (
    <View style={{ gap: 12 }}>
      <View style={s.between}>
        <View style={s.row}>
          <Text style={t.heading}>Food log</Text>
          <Text style={t.small}>{meals.length} meals</Text>
        </View>
        {onDiary ? (
          <TextLink title="View diary" onPress={onDiary} />
        ) : null}
      </View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ gap: 7, paddingBottom: 1 }}
      >
        {["All meals", "Breakfast", "Lunch", "Snack", "Dinner"].map(
          (category) => (
            <Pressable
              key={category}
              accessibilityRole="button"
              accessibilityLabel={`Filter ${category}`}
              accessibilityState={{ selected: filter === category }}
              onPress={() => setFilter(category)}
              style={[s.filter, filter === category && s.activeFilter]}
            >
              <Text
                style={[
                  s.filterText,
                  filter === category && {
                    color: c.accent,
                    fontFamily: f.semibold,
                  },
                ]}
              >
                {category}
              </Text>
            </Pressable>
          ),
        )}
      </ScrollView>
      <View style={s.meals}>
        {visible.map((meal, index) => (
          <Pressable
            key={meal.id}
            accessibilityRole="button"
            accessibilityLabel={`View ${meal.name}`}
            onPress={() => onMeal(meal)}
            style={({ pressed }) => [
              s.mealRow,
              index > 0 && { borderTopWidth: 1, borderTopColor: c.line },
              pressed && { backgroundColor: c.subtle },
            ]}
          >
            {meal.image ? <Image
              source={meal.image}
              style={s.mealImage}
              accessibilityLabel={meal.name}
            /> : <View style={[s.mealImage, s.noPhoto]}><Utensils size={23} color={c.accent} /></View>}
            <View style={{ flex: 1, gap: 5, minWidth: 0 }}>
              <Text style={s.mealCategory}>
                {meal.category} · {meal.time}
              </Text>
              <Text style={s.mealName}>{meal.name}</Text>
              <Text style={s.mealMacros}>
                {meal.nutritionStatus === "pending"
                  ? "Draft · Nutrition pending"
                  : `${meal.protein}g protein · ${meal.carbs}g carbs · ${meal.fat}g fat`}
              </Text>
            </View>
            <View style={{ alignItems: "flex-end", gap: 4 }}>
              <Text style={s.mealEnergy}>
                {meal.nutritionStatus === "pending" ? "—" : meal.calories}
              </Text>
              <Text style={s.mealEnergyUnit}>
                {meal.nutritionStatus === "pending" ? "pending" : "kcal"}
              </Text>
            </View>
            <ChevronRight size={14} color={c.muted} />
          </Pressable>
        ))}
        {visible.length === 0 && (
          <View style={s.emptyLog}>
            <Text style={t.heading}>No meals logged</Text>
            <Text style={[t.body, { textAlign: "center" }]}>
              Add a meal to track this category.
            </Text>
          </View>
        )}
      </View>
      {meals.some((meal) => meal.nutritionStatus === "pending") && (
        <Text style={t.small}>
          Meals with nutrition pending are excluded from calorie and macro
          totals.
        </Text>
      )}
    </View>
  );
}

export function WaterCard({ water, changeWater }: { water: number; changeWater: (amount: number) => void }) {
  return <Card style={{ backgroundColor: c.waterBackground, borderColor: c.waterLine, padding: 18, gap: 8 }}>
    <View style={s.between}><Text style={[t.heading, { fontSize: 15, color: "#315E65" }]}>Hydration</Text><Droplets size={18} color={c.water} /></View>
    <View style={[s.between, { gap: 6 }]}>
      <View style={{ flex: 1, minWidth: 0, gap: 9 }}>
        <Text style={s.visualWaterAmount}>{(water * 0.25).toFixed(2).replace(/0$/, "")}<Text style={s.visualWaterUnit}> / 2 L</Text></Text>
        <Text style={s.waterCaption}>{water <= 8 ? `${water} of 8 glasses` : `${water} glasses logged`}</Text>
        {water >= 8 ? <View style={{ gap: 5, alignItems: "flex-start" }}><View style={s.waterGoalChip}><Text style={s.waterGoalText}>Goal reached</Text></View>{water > 8 && <Text style={s.waterCaption}>+{displayAmount((water - 8) * 250)} ml above goal</Text>}</View> : <Text style={s.waterCaption}>Your daily water log</Text>}
      </View>
      <WaterGlass glasses={water} />
    </View>
    <View style={[s.row, { gap: 8 }]}>
      <IconButton label="Remove a glass of water" disabled={water === 0} onPress={() => changeWater(-1)} style={{ backgroundColor: "#F6FBFA", borderColor: "#B9D3D6" }}><Minus size={16} color={c.water} /></IconButton>
      <Pressable accessibilityRole="button" accessibilityLabel="Add a glass" onPress={() => changeWater(1)} style={s.visualAddWater}><Plus size={16} color="#FFFFFF" /><Text style={s.visualAddWaterText}>Add a glass</Text><Text style={s.waterButtonUnit}>250 ml</Text></Pressable>
    </View>
  </Card>;
}

const s = StyleSheet.create({
  latestMeal: { minHeight: 102, padding: 14, flexDirection: "row", alignItems: "center", gap: 12, borderWidth: 1, borderColor: c.line, borderRadius: 20, backgroundColor: c.paper },
  latestImage: { width: 62, height: 67, borderRadius: 12 },
  latestName: { fontFamily: f.semibold, fontSize: 14, lineHeight: 21, color: c.ink },
  trackingNote: { fontFamily: f.regular, fontSize: 10, lineHeight: 17, color: c.muted },
  pendingReview: { minHeight: 48, flexDirection: "row", alignItems: "center", gap: 9, padding: 12, backgroundColor: c.accentSoft, borderRadius: 12 },
  pendingText: { flex: 1, fontFamily: f.medium, fontSize: 12, color: c.secondary },
  reviewLink: { fontFamily: f.medium, fontSize: 11, color: c.accent },
  visualWaterAmount: { fontFamily: f.semibold, fontSize: 32, letterSpacing: -1, color: "#2F626C" },
  visualWaterUnit: { fontFamily: f.regular, fontSize: 12, letterSpacing: 0, color: "#567977" },
  waterCaption: { fontFamily: f.regular, fontSize: 10, lineHeight: 17, color: "#567977" },
  waterGoalChip: { paddingVertical: 4, paddingHorizontal: 7, backgroundColor: "#E1EEE7", borderRadius: 7 },
  waterGoalText: { fontFamily: f.medium, fontSize: 10, color: "#456B60" },
  visualAddWater: { minHeight: 44, flex: 1, minWidth: 0, backgroundColor: "#396F79", borderRadius: 12, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6 },
  visualAddWaterText: { fontFamily: f.semibold, fontSize: 12, color: "#FFFFFF" },
  waterButtonUnit: { fontFamily: f.regular, fontSize: 10, color: "#DFEDEF" },
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  between: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  weekStrip: { flexDirection: "row", justifyContent: "space-between", gap: 7 },
  dateCell: {
    flex: 1,
    maxWidth: 65,
    minHeight: 46,
    paddingVertical: 9,
    borderRadius: 6,
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
  },
  selectedDate: { backgroundColor: c.accent },
  dayLabel: { fontFamily: f.medium, fontSize: 10, color: c.muted },
  dayNumber: { fontFamily: f.semibold, fontSize: 13, color: c.ink },
  energyCard: { gap: 12, padding: 18 },
  goalLink: {
    fontFamily: f.medium,
    fontSize: 11,
    color: c.muted,
    paddingVertical: 4,
  },
  energyAmount: {
    flexDirection: "row",
    alignItems: "baseline",
    gap: 8,
    paddingVertical: 1,
  },
  energyNumber: {
    fontFamily: f.semibold,
    fontSize: 42,
    letterSpacing: -1.8,
    color: c.ink,
    fontVariant: ["tabular-nums"],
  },
  energyUnit: { fontFamily: f.regular, fontSize: 13, color: c.muted },
  remaining: { fontFamily: f.regular, color: c.muted, fontSize: 11 },
  energyPercent: { fontFamily: f.regular, color: c.muted, fontSize: 10 },
  macros: {
    backgroundColor: c.paper,
    borderWidth: 1,
    borderColor: c.line,
    borderRadius: 10,
    flexDirection: "row",
    paddingVertical: 14,
  },
  macro: { flex: 1, paddingHorizontal: 17, gap: 4, minWidth: 0 },
  macroDivider: { borderLeftWidth: 1, borderLeftColor: c.line },
  macroLabel: { fontFamily: f.medium, fontSize: 12, color: c.muted },
  macroNumber: {
    fontFamily: f.semibold,
    fontSize: 25,
    letterSpacing: -0.8,
    color: c.ink,
    fontVariant: ["tabular-nums"],
  },
  macroUnit: { fontFamily: f.regular, fontSize: 12, letterSpacing: 0 },
  macroGoal: {
    fontFamily: f.regular,
    color: c.muted,
    fontSize: 10,
    marginBottom: 5,
  },
  filter: {
    borderWidth: 1,
    borderColor: c.line,
    borderRadius: 5,
    paddingHorizontal: 12,
    paddingVertical: 9,
    minHeight: 36,
    justifyContent: "center",
  },
  activeFilter: { borderColor: "#BDD2C5", backgroundColor: c.accentSoft },
  filterText: { fontFamily: f.regular, fontSize: 11, color: c.muted },
  meals: {
    gap: 10,
  },
  mealRow: {
    paddingHorizontal: 13,
    paddingVertical: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 11,
    minHeight: 94,
    borderWidth: 1, borderColor: c.line, borderRadius: 17, backgroundColor: c.paper,
  },
  mealImage: { width: 58, height: 63, borderRadius: 11 },
  noPhoto: { alignItems: "center", justifyContent: "center", backgroundColor: c.accentSoft },
  mealCategory: { fontFamily: f.regular, fontSize: 10, color: c.muted },
  mealName: {
    fontFamily: f.medium,
    color: c.ink,
    fontSize: 13,
    letterSpacing: -0.15,
  },
  mealMacros: {
    fontFamily: f.regular,
    color: c.muted,
    fontSize: 10,
    lineHeight: 15,
  },
  mealEnergy: {
    fontFamily: f.semibold,
    color: c.ink,
    fontSize: 16,
    fontVariant: ["tabular-nums"],
  },
  mealEnergyUnit: { fontFamily: f.regular, color: c.muted, fontSize: 10 },
  emptyLog: { alignItems: "center", padding: 26, gap: 10 },
});
