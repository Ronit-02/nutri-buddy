import React, { useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { BookOpen, ChevronLeft, ChevronRight } from "lucide-react-native";
import { colors as c, fonts as f } from "../theme";
import { Goals, Meal, totalNutrients } from "../data";
import { dateLabel, dateObject, shiftDate } from "../dates";
import { Button, Card, IconButton, typography as t } from "../components/UI";
import { DateStrip, MacroCards, MealList } from "./Overview";
import { PageHeading } from "../components/PageHeading";

export function Diary({
  meals,
  today,
  goals,
  onMeal,
  onAdd,
  onDateChange,
}: {
  meals: Meal[];
  today: string;
  goals: Goals;
  onMeal: (meal: Meal) => void;
  onAdd: (date?: string) => void;
  onDateChange: (date: string) => void;
}) {
  const [selected, setSelected] = useState(today);
  useEffect(() => { onDateChange(selected); }, [selected, onDateChange]);
  const dailyMeals = meals.filter((meal) => meal.localDate === selected);
  const daily = totalNutrients(dailyMeals);
  return (
    <View style={{ gap: 22 }}>
      <PageHeading title="Food diary" eyebrow="Your daily journal" subtitle="Review your meals and daily intake." />
      <Card style={{ gap: 15 }}>
        <View style={s.between}>
          <IconButton
            label="Previous diary day"
            onPress={() => setSelected(shiftDate(selected, -1))}
          >
            <ChevronLeft size={16} color={c.muted} />
          </IconButton>
          <Text style={t.heading}>{dateObject(selected).toLocaleDateString("en-GB", { month: "long", year: "numeric" })}</Text>
          <IconButton
            label="Next diary day"
            onPress={() => setSelected(shiftDate(selected, 1))}
          >
            <ChevronRight size={16} color={c.muted} />
          </IconButton>
        </View>
        <DateStrip selected={selected} onSelect={setSelected} />
      </Card>
      <View style={[s.between, { paddingHorizontal: 2 }]}>
        <View style={{ gap: 6 }}>
          <Text style={t.small}>
            {selected === today ? "Today's" : dateLabel(selected)} logged energy
          </Text>
          <Text style={s.energy}>
            {daily.calories.toLocaleString()}
            <Text style={s.unit}> kcal</Text>
          </Text>
        </View>
        <Text style={t.small}>
          {dailyMeals.length} meals logged
        </Text>
      </View>
      <MacroCards totals={daily} goals={goals} />
      {dailyMeals.length > 0 || selected === today ? (
        <MealList key={selected} meals={dailyMeals} onMeal={onMeal} onAdd={() => onAdd(selected)} />
      ) : (
        <Card style={{ alignItems: "center", gap: 13, paddingVertical: 36 }}>
          <BookOpen size={27} color={c.muted} />
          <Text style={t.heading}>No meals logged</Text>
          <Text style={t.body}>There are no entries for this day.</Text>
          <Button title="Add a meal" onPress={() => onAdd(selected)} />
          <Button title="Back to today" onPress={() => setSelected(today)} />
        </Card>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  between: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  energy: {
    fontFamily: f.semibold,
    color: c.ink,
    fontSize: 35,
    letterSpacing: -1.3,
  },
  unit: {
    fontFamily: f.regular,
    fontSize: 13,
    color: c.muted,
    letterSpacing: 0,
  },
});
