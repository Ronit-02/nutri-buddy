import { initialGoals, type Goals, type Meal } from "./data";
import { dayGoalAchieved, defaultGoalSettings, type GoalSettings } from "./goals";

export function localDate(date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

// Noon avoids DST transitions when moving between calendar days.
export function dateObject(day: string): Date {
  return new Date(`${day}T12:00:00`);
}

export function shiftDate(day: string, amount: number): string {
  const date = dateObject(day);
  date.setDate(date.getDate() + amount);
  return localDate(date);
}

export function weekDates(day: string): string[] {
  const monday = shiftDate(day, -((dateObject(day).getDay() + 6) % 7));
  return Array.from({ length: 7 }, (_, index) => shiftDate(monday, index));
}

export function dateLabel(day: string): string {
  return dateObject(day).toLocaleDateString("en-GB", {
    day: "numeric", month: "long", year: "numeric",
  });
}

export function clockTime(date = new Date()): string {
  return `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
}

export function savedMealTime(meal: Meal): string {
  if (meal.time24) return meal.time24;
  const match = meal.time.match(/^(\d{1,2}):(\d{2})(?:\s*([ap])\.?m\.?)?$/i);
  if (match) {
    const hour = match[3] ? Number(match[1]) % 12 + (match[3].toLowerCase() === "p" ? 12 : 0) : Number(match[1]);
    if (hour < 24 && Number(match[2]) < 60) return `${String(hour).padStart(2, "0")}:${match[2]}`;
  }
  return clockTime(new Date(meal.loggedAt));
}

export function mealDateTime(day: string, time: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return null;
  const date = new Date(`${day}T${time}:00`);
  return Number.isFinite(date.getTime()) && localDate(date) === day && clockTime(date) === time ? date : null;
}

export function loggingStats(meals: Meal[], today: string, goals: Goals = initialGoals, settings: GoalSettings = defaultGoalSettings) {
  const byDate = new Map<string, Meal[]>();
  for (const meal of meals) {
    if (meal.localDate > today) continue;
    const group = byDate.get(meal.localDate) ?? [];
    group.push(meal); byDate.set(meal.localDate, group);
  }
  const dates = new Set([...byDate].filter(([, entries]) => dayGoalAchieved(entries, goals, settings)).map(([date]) => date));
  // A logged day has at least one meal with finished nutrition; drafts and samples do not count.
  const loggedDates = new Set([...byDate].filter(([, entries]) => entries.some(countsAsLogged)).map(([date]) => date));
  const goal = runs(dates, today), logged = runs(loggedDates, today);
  // Goal-achieved days among the last seven, today included.
  const onTarget = Array.from({ length: 7 }, (_, index) => shiftDate(today, -index)).filter(date => dates.has(date)).length;
  return { current: goal.current, longest: goal.longest, dates, logged: { ...logged, dates: loggedDates }, onTarget };
}

function countsAsLogged(meal: Meal): boolean {
  return meal.nutritionStatus !== "pending" && meal.nutritionStatus !== "sample" && !meal.sampleImage;
}

// Current run ends today, or yesterday while today is still open; longest is the best run ever.
function runs(dates: Set<string>, today: string) {
  let current = 0;
  let day = dates.has(today) ? today : shiftDate(today, -1);
  while (dates.has(day)) {
    current += 1;
    day = shiftDate(day, -1);
  }
  let longest = 0;
  let run = 0;
  let previous = "";
  for (const date of [...dates].sort()) {
    run = previous && shiftDate(previous, 1) === date ? run + 1 : 1;
    longest = Math.max(longest, run);
    previous = date;
  }
  return { current, longest };
}
