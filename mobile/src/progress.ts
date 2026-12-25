import type { Meal, Goals } from './data';
import { loggedFiberCoverage, totalNutrients } from './data';
import { dateObject, localDate, shiftDate, weekDates } from './dates';
export type ProgressPeriod = 'week' | 'month';
export const periodOptions = [['week', 'Week'], ['month', 'Month']] as const;
/** Calendar weeks (Monday to Sunday, like Home's week strip) and calendar months; offset 0 is the current one, -1 the one before. */
export function progressData(meals: Meal[], today: string, period: ProgressPeriod, offset = 0) {
  const now = dateObject(today);
  const first = period === 'month' ? localDate(new Date(now.getFullYear(), now.getMonth() + offset, 1)) : shiftDate(weekDates(today)[0], offset * 7);
  const end = period === 'month' ? localDate(new Date(now.getFullYear(), now.getMonth() + offset + 1, 0)) : shiftDate(first, 6);
  // The current period counts only the days so far.
  const last = end > today ? today : end;
  const length = Math.round((dateObject(end).getTime() - dateObject(first).getTime()) / 86400000) + 1;
  const count = Math.round((dateObject(last).getTime() - dateObject(first).getTime()) / 86400000) + 1;
  const dates = Array.from({length}, (_, i) => shiftDate(first, i));
  const entries = meals.filter(m => m.localDate >= first && m.localDate <= last && m.nutritionStatus !== 'pending' && m.nutritionStatus !== 'sample' && !m.sampleImage);
  const days = new Set(entries.map(m => m.localDate));
  // Today is still in progress: leave it out of averages unless it is the only day with entries.
  const todayExcluded = days.has(today) && days.size > 1;
  const averaged = todayExcluded ? entries.filter(m => m.localDate !== today) : entries;
  const pending = meals.filter(m => m.localDate >= first && m.localDate <= last && m.nutritionStatus === 'pending').length;
  const groups = period === 'month' ? Array.from({length: Math.ceil(count / 7)}, (_, i) => dates.slice(i * 7, Math.min((i + 1) * 7, count))) : dates.map(date => [date]);
  const average = (items: Meal[], key: keyof Goals) => {
    const usable = key === 'fiber' ? items.filter(m => loggedFiberCoverage([m]) !== 'unavailable') : items;
    const n = new Set(usable.map(m => m.localDate)).size;
    return n ? totalNutrients(usable)[key] / n : null;
  };
  const series = groups.map(group => {
    const items = entries.filter(m => group.includes(m.localDate));
    return {dates: group, entries: items, days: new Set(items.map(m => m.localDate)).size, coverage: loggedFiberCoverage(items)};
  });
  const format = (date: string) => dateObject(date).toLocaleDateString('en-GB', {day: 'numeric', month: 'short', ...(first.slice(0,4) !== end.slice(0,4) ? {year: 'numeric'} : {})});
  return {entries, averaged, todayExcluded, days, pending, count, series, average, coverage: loggedFiberCoverage(entries), range: format(first) + ' – ' + format(end), title: periodTitle(period, offset, first, today)};
}

/** "This week", "Last week", "14 – 20 Dec"; "This month", "November", "November 2025". */
function periodTitle(period: ProgressPeriod, offset: number, first: string, today: string): string {
  if (offset === 0) return period === 'week' ? 'This week' : 'This month';
  if (offset === -1) return period === 'week' ? 'Last week' : dateObject(first).toLocaleDateString('en-GB', {month: 'long'});
  if (period === 'month') return dateObject(first).toLocaleDateString('en-GB', {month: 'long', ...(first.slice(0, 4) !== today.slice(0, 4) ? {year: 'numeric'} : {})});
  const end = shiftDate(first, 6), sameMonth = first.slice(0, 7) === end.slice(0, 7);
  return dateObject(first).toLocaleDateString('en-GB', sameMonth ? {day: 'numeric'} : {day: 'numeric', month: 'short'}) + ' – ' + dateObject(end).toLocaleDateString('en-GB', {day: 'numeric', month: 'short'});
}
