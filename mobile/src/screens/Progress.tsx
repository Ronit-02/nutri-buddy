import React, { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { colors as c, fonts as f } from "../theme";
import { Meal, totalNutrients, loggedFiberCoverage } from "../data";
import { dateLabel, dateObject, loggingStats, shiftDate } from "../dates";
import { Card, typography as t } from "../components/UI";
import { PageHeading } from "../components/PageHeading";

export function Progress({ meals, today }: { meals: Meal[]; today: string }) {
  const [previous, setPrevious] = useState(false);
  const end = shiftDate(today, previous ? -7 : 0);
  const dates = Array.from({ length: 7 }, (_, index) => shiftDate(end, index - 6));
  const periodMeals = meals.filter((meal) => dates.includes(meal.localDate));
  const totals = totalNutrients(periodMeals);
  const fiberCoverage = loggedFiberCoverage(periodMeals);
  const values = dates.map((date) => totalNutrients(periodMeals.filter((meal) => meal.localDate === date)).calories);
  const streak = loggingStats(meals, today);
  const maximum = Math.max(3000, Math.ceil(Math.max(...values) / 1000) * 1000);
  const average = Math.round(values.reduce((sum, value) => sum + value, 0) / 7);
  return (
    <View style={{ gap: 22 }}>
      <PageHeading title="Nutrition trends" eyebrow="Your logging, over time" subtitle="Review your intake and logging consistency." />
      <View style={s.statPanel}>
        {[
          { label: "Current streak", value: String(streak.current), unit: "days" },
          { label: "Longest streak", value: String(streak.longest), unit: "days" },
          {
            label: "Meals logged",
            value: String(periodMeals.length),
            unit: "this period",
          },
        ].map((item, index) => (
          <View
            key={item.label}
            style={[
              s.stat,
              index > 0 && { borderLeftWidth: 1, borderLeftColor: c.line },
            ]}
          >
            <Text style={s.statLabel}>{item.label}</Text>
            <Text style={s.statNumber}>{item.value}</Text>
            <Text style={s.statUnit}>{item.unit}</Text>
          </View>
        ))}
      </View>
      <Card style={{ gap: 23 }}>
        <View style={[s.between, { flexWrap: "wrap", gap: 15 }]}>
          <View style={{ gap: 5 }}>
            <Text style={t.heading}>Energy intake</Text>
            <Text style={t.small}>
              {dateLabel(dates[0])} – {dateLabel(end)}
            </Text>
          </View>
          <View style={s.segment}>
            {["Last 7 days", "Previous 7 days"].map((label, index) => (
              <Pressable
                key={label}
                accessibilityRole="button"
                accessibilityLabel={label}
                accessibilityState={{ selected: previous === Boolean(index) }}
                onPress={() => setPrevious(Boolean(index))}
                style={[
                  s.segmentItem,
                  previous === Boolean(index) && s.segmentActive,
                ]}
              >
                <Text
                  style={[
                    s.segmentText,
                    previous === Boolean(index) && {
                      color: c.accent,
                      fontFamily: f.medium,
                    },
                  ]}
                >
                  {label}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>
        <View style={{ gap: 5 }}>
          <Text style={s.average}>
            {average.toLocaleString()}
            <Text style={s.averageUnit}> kcal / day</Text>
          </Text>
          <Text style={t.small}>Average logged energy</Text>
        </View>
        <View style={{ height: 212, flexDirection: "row", gap: 13 }}>
          <View style={{ justifyContent: "space-between", paddingBottom: 29 }}>
            {[maximum, Math.round(maximum * 2 / 3), Math.round(maximum / 3), 0].map((value) => (
              <Text key={value} style={s.axis}>
                {value.toLocaleString()}
              </Text>
            ))}
          </View>
          <View style={{ flex: 1 }}>
            <View style={s.grid}>
              {[0, 1, 2, 3].map((index) => (
                <View key={index} style={s.gridLine} />
              ))}
            </View>
            <View style={s.bars}>
              {values.map((value, index) => (
                <View key={index} style={s.barColumn}>
                  <View
                    style={[
                      s.bar,
                      {
                        height: (value / maximum) * 180,
                        backgroundColor: index === 6 ? c.accent : "#C9D9CF",
                      },
                    ]}
                  />
                  <Text
                    style={[
                      s.axis,
                      index === 6 && {
                        color: c.accent,
                        fontFamily: f.semibold,
                      },
                    ]}
                  >
                    {dateObject(dates[index]).toLocaleDateString("en-GB", { weekday: "short" })}
                  </Text>
                </View>
              ))}
            </View>
          </View>
        </View>
        <Text style={s.chartCaption}>
          Saved meals for this period. Photo-only entries are excluded from energy totals.
          Days without logged nutrition contribute zero to the seven-day average.
        </Text>
      </Card>
      <Card style={{ gap: 18 }}>
        <View style={{ gap: 6 }}>
          <Text style={t.heading}>Nutrient detail</Text>
          <Text style={t.body}>Missing values are shown as unavailable.</Text>
        </View>
        <View style={s.tableHeader}>
          <Text style={[s.tableLabel, { flex: 1 }]}>NUTRIENT</Text>
          <Text style={[s.tableLabel, { width: 82, textAlign: "right" }]}>
            LOGGED
          </Text>
          <Text style={[s.tableLabel, { width: 94, textAlign: "right" }]}>
            COVERAGE
          </Text>
        </View>
        {[
          {
            label: "Fiber",
            amount: fiberCoverage === "unavailable" ? "—" : `${totals.fiber} g`,
            coverage: fiberCoverage === "unavailable" ? "Unavailable" : fiberCoverage === "partial" ? "Partial data" : "Available",
          },
          { label: "Calcium", amount: "—", coverage: "Unavailable" },
          { label: "Iron", amount: "—", coverage: "Unavailable" },
        ].map((item) => (
          <View key={item.label} style={s.nutrientRow}>
            <Text style={s.nutrientName}>{item.label}</Text>
            <Text style={s.nutrientAmount}>{item.amount}</Text>
            <Text style={s.nutrientCoverage}>{item.coverage}</Text>
          </View>
        ))}
        <Text style={s.chartCaption}>
          Sample meal nutrients remain illustrative. Missing nutrients and pending photos
          are not included in these totals.
        </Text>
      </Card>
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
  statPanel: {
    backgroundColor: c.paper,
    borderWidth: 1,
    borderColor: c.line,
    borderRadius: 22,
    flexDirection: "row",
    paddingVertical: 18,
  },
  stat: { flex: 1, paddingHorizontal: 15, gap: 7 },
  statLabel: { fontFamily: f.medium, fontSize: 11, color: c.muted },
  statNumber: {
    fontFamily: f.semibold,
    fontSize: 30,
    letterSpacing: -0.8,
    color: c.ink,
  },
  statUnit: { fontFamily: f.regular, fontSize: 10, color: c.muted },
  segment: {
    flexDirection: "row",
    borderWidth: 1,
    borderColor: c.line,
    borderRadius: 6,
    overflow: "hidden",
  },
  segmentItem: { paddingHorizontal: 11, paddingVertical: 10 },
  segmentActive: { backgroundColor: c.accentSoft },
  segmentText: { fontFamily: f.regular, fontSize: 10, color: c.muted },
  average: {
    fontFamily: f.semibold,
    fontSize: 35,
    letterSpacing: -1,
    color: c.ink,
  },
  averageUnit: {
    fontFamily: f.regular,
    fontSize: 13,
    letterSpacing: 0,
    color: c.muted,
  },
  axis: { fontFamily: f.regular, fontSize: 9, color: c.muted },
  grid: {
    ...StyleSheet.absoluteFill,
    bottom: 29,
    justifyContent: "space-between",
  },
  gridLine: { height: 1, backgroundColor: c.line },
  bars: {
    height: "100%",
    flexDirection: "row",
    justifyContent: "space-around",
    gap: 7,
  },
  barColumn: {
    flex: 1,
    alignItems: "center",
    justifyContent: "flex-end",
    height: "100%",
    gap: 12,
  },
  bar: {
    width: "70%",
    maxWidth: 45,
    borderTopLeftRadius: 2,
    borderTopRightRadius: 2,
  },
  chartCaption: {
    fontFamily: f.regular,
    fontSize: 10,
    lineHeight: 17,
    color: c.muted,
  },
  tableHeader: {
    flexDirection: "row",
    alignItems: "center",
    paddingBottom: 11,
    borderBottomWidth: 1,
    borderBottomColor: c.line,
  },
  tableLabel: {
    fontFamily: f.medium,
    fontSize: 8,
    letterSpacing: 0.8,
    color: c.muted,
  },
  nutrientRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: c.line,
  },
  nutrientName: { fontFamily: f.medium, fontSize: 12, color: c.ink, flex: 1 },
  nutrientAmount: {
    fontFamily: f.medium,
    fontSize: 12,
    color: c.ink,
    width: 82,
    textAlign: "right",
  },
  nutrientCoverage: {
    fontFamily: f.regular,
    fontSize: 10,
    color: c.muted,
    width: 94,
    textAlign: "right",
  },
});
