import React, {useState} from 'react';
import {StyleSheet, Text, View} from 'react-native';
import {studioTheme, card, colors as c, fonts as f, look, metricColors} from '../theme';
import {caps as studioCaps, display as studioDisplay} from './studio/studioType';
import type {Meal, Goals} from '../data';
import {dateObject, loggingStats} from '../dates';
import {countedGoals, metrics, metricLabels, metricUnit, targetMet, type GoalSettings, type Metric} from '../goals';
import {progressData, periodOptions} from '../progress';
import {useTracker} from '../context/TrackerContext';
import {formatAmount} from '../format';
import {MotionPressable as Pressable} from '../components/Motion';
import {AppIcon} from '../components/AppIcon';
import {Button} from '../components/UI';
import {Segmented, d} from '../components/DesignSystem';
import { SectionHead } from "../components/SectionHead";

export function Progress({meals, today, goals, goalSettings}: {meals: Meal[]; today: string; goals: Goals; goalSettings: GoalSettings}) {
 const {progressPeriod: period, setProgressPeriod, addMeal} = useTracker();
 const [chosen, setChosen] = useState<string | null>(null), [about, setAbout] = useState(false), [shown, setShown] = useState<Metric | null>(null), [offset, setOffset] = useState(0);
 const data = progressData(meals, today, period, offset);
 const unit_ = period === 'week' ? 'week' : 'month';
 const move = (step: number) => {setOffset(value => Math.min(0, value + step)); setChosen(null);};
 const main = goalSettings.primaryGoal ?? metrics.find(key => goalSettings.nutrientModes[key] === 'goal') ?? metrics.find(key => goalSettings.nutrientModes[key] === 'track') ?? 'calories';
 // Tapping another nutrient's average shows its chart; the main goal stays the default.
 const metric = shown && goalSettings.nutrientModes[shown] !== 'hidden' ? shown : main;
 const chartable = [main, ...metrics.filter(key => key !== main && goalSettings.nutrientModes[key] !== 'hidden')];
 // A day is selected from the start (the latest one), so the readout explains itself without a hint.
 const selected = chosen ?? [...data.series].reverse().find(item => item.dates[0] <= today)?.dates[0] ?? null, setSelected = setChosen;
 const barColor = metricColors[metric], unit = metricUnit(metric), hasGoal = goalSettings.nutrientModes[metric] === 'goal', target = goals[metric];
 const amount = (value: number | null) => value === null ? '\u2014' : formatAmount(value);
 const value = data.average(data.averaged, metric);
 const maximum = Math.max(hasGoal ? target : 0, ...data.series.map(item => data.average(item.entries, metric) ?? 0), 1) * 1.15;
 const stats = loggingStats(meals, today, goals, goalSettings), goalKeys = countedGoals(goalSettings);
 const targetRule = goalKeys.length === 1 ? metricLabels[goalKeys[0]] + ' goal met' : 'All ' + goalKeys.length + ' goals met';
 const selectedItem = data.series.find(item => item.dates[0] === selected);
 const dateLabel = (dates: string[]) => dates.length > 1 ? dateObject(dates[0]).getDate() + '–' + dateObject(dates[dates.length - 1]).getDate() : dateObject(dates[0]).toLocaleDateString('en-GB', {weekday: 'narrow'});
 const dateDescription = (dates: string[]) => dates.map(date => dateObject(date).toLocaleDateString('en-GB', {day: 'numeric', month: 'short'})).filter((_, i) => i === 0 || i === dates.length - 1).join(' – ');
 return <View>
  <Segmented role="button" options={periodOptions} value={period} onChange={key => {setProgressPeriod(key); setOffset(0); setChosen(null);}} />
  {/* Step through weeks or months; the current one is the latest. */}
  <View style={s.navigator}><Pressable accessibilityRole="button" accessibilityLabel={'Previous ' + unit_} onPress={() => move(-1)} style={d.iconButton}><AppIcon name="left" size={18}/></Pressable><View style={{alignItems: 'center', flex: 1}}><Text testID="period-title" style={d.label}>{data.title}</Text><Text style={d.small}>{data.range}</Text></View><Pressable accessibilityRole="button" accessibilityLabel={'Next ' + unit_} accessibilityState={{disabled: offset === 0}} disabled={offset === 0} onPress={() => move(1)} style={[d.iconButton, offset === 0 && {opacity: 0.3}]}><AppIcon name="right" size={18}/></Pressable></View>
  <View style={[s.card, {backgroundColor: look.summary(metric)}]}>
   {/* Which nutrient the chart shows: the main goal first, then every other visible nutrient. */}
   {chartable.length > 1 && <View accessibilityRole="tablist" style={s.chips}>{chartable.map(key => { const on = key === metric;
    return <Pressable key={key} testID={'chart-metric-' + key} accessibilityRole="tab" accessibilityState={{selected: on}} accessibilityLabel={'Show ' + metricLabels[key].toLowerCase() + ' chart'} onPress={() => {setShown(key === main ? null : key); setChosen(null); setAbout(false);}} style={[s.chip, on && s.chipOn]}>
     <Text style={[s.chipText, on && s.chipTextOn]}>{metricLabels[key]}</Text>
    </Pressable>; })}</View>}
   <View style={{zIndex: 2}}>
    <View style={d.between}><View style={[d.row, {gap: 8, flex: 1}]}>{chartable.length > 1 ? <Text style={s.eyebrow}>Daily average</Text> : <><View style={[s.dot, {backgroundColor: barColor}]} /><Text style={s.eyebrow}>{metricLabels[metric] + " · daily average"}</Text></>}</View>{data.entries.length > 0 && <Pressable accessibilityRole="button" accessibilityLabel="About these averages" accessibilityState={{expanded: about}} onPress={() => setAbout(!about)} style={s.info}><AppIcon name="info" size={18} color={about ? c.ink : c.secondary}/></Pressable>}</View>
    {/* A small tooltip floats over the card instead of pushing the chart down; tap it to close. */}
    {about && <Pressable accessibilityRole="button" accessibilityLabel="Close explanation" onPress={() => setAbout(false)} style={s.tip}><Text style={s.tipText}>{'Average per day, counting only the days you logged.' + (hasGoal ? ' Darker bars are closer to your goal; a solid bar means goal met.' : '') + (data.todayExcluded ? ' Today counts once it ends.' : '') + (data.pending ? ' Pending meals are left out until finished.' : '') + (metric === 'fiber' && data.coverage !== 'complete' ? ' Fiber is known for some foods only.' : '')}</Text></Pressable>}
   </View>
   <View style={s.averageRow}><Text testID="period-average" style={s.average}>{amount(value)}<Text style={s.unit}>{value !== null ? '\u00a0' + unit : ''}</Text></Text>{value !== null && hasGoal && <View style={s.sharePill}><Text testID="period-goal-share" style={s.goalShare}>{Math.round(value / target * 100) + '% of goal'}</Text></View>}</View>
   <Text testID="period-coverage" style={d.small}>{!data.entries.length ? 'No entries yet' : ''}{!data.entries.length ? '' : value === null ? 'No known values for this nutrient' : data.days.size + ' of ' + data.count + ' days logged'}{data.pending ? ' · ' + data.pending + ' pending' : ''}</Text>
   {data.entries.length ? <>
    <View style={s.chart}>
     {hasGoal && <View pointerEvents="none" style={[s.target, {bottom: 30 + target / maximum * 136}]}><Text style={s.targetText}>{amount(target)} {unit}</Text></View>}
     <View style={s.bars}>{data.series.map(item => {
      const n = data.average(item.entries, metric), key = item.dates[0], isSelected = selected === key, future = key > today;
      // The closer to the goal, the deeper the colour; a met goal is solid.
      const closeness = !hasGoal || n === null ? 1 : targetMet(n, target, goalSettings.goalRules[metric]) ? 1 : Math.max(0, Math.min(1, n / target));
      const alpha = Math.round((0.16 + 0.78 * Math.pow(closeness, 1.6)) * 255).toString(16).padStart(2, '0');
      return <Pressable key={key} testID={'chart-day-' + key} accessibilityRole="button" accessibilityState={{selected: isSelected, disabled: future}} disabled={future} accessibilityLabel={dateDescription(item.dates) + ': ' + (!item.entries.length ? 'No entries' : n === null ? 'Values unavailable' : amount(n) + ' ' + unit + (item.dates.length > 1 ? ' per day with entries' : ''))} onPress={() => setSelected(key)} style={s.column}>
       {isSelected && n !== null && <Text style={s.barValue}>{amount(n)}</Text>}
       {future ? null : n === null ? <Text style={s.missing}>—</Text> : <View style={[s.bar, {height: Math.max(3, n / maximum * 136), backgroundColor: closeness >= 1 ? barColor : barColor + alpha}]} />}
       <Text style={[s.axis, isSelected && s.axisOn, future && {color: '#B0B0AB'}]}>{dateLabel(item.dates)}</Text>
       {item.dates.includes(today) && item.dates.length === 1 && <View style={s.todayMark} />}
      </Pressable>;
     })}</View>
    </View>
    <Text testID="chart-selection" accessibilityLiveRegion="polite" style={s.selection}>{selectedItem ? (selectedItem.dates.length === 1 && selectedItem.dates[0] === today ? 'Today so far' : dateDescription(selectedItem.dates)) + ' \u00b7 ' + (!selectedItem.entries.length ? 'No entries' : data.average(selectedItem.entries, metric) === null ? 'Values unavailable' : amount(data.average(selectedItem.entries, metric)) + ' ' + unit + (selectedItem.dates.length > 1 ? ' per day with entries' : ' logged') + (hasGoal && targetMet(data.average(selectedItem.entries, metric)!, target, goalSettings.goalRules[metric]) ? ' \u00b7 goal met' : '')) : ''}</Text>
   </> : <View style={s.empty}><AppIcon name="chart" size={30} color={c.secondary}/><Text style={[d.body, {textAlign: 'center'}]}>Log a meal to start seeing your progress.</Text><Button title="Log a meal" onPress={() => addMeal()}/></View>}
  </View>
  <View style={[s.stats, {marginBottom: 16}]}>{[
   {label: 'Logging streak', n: String(stats.logged.current), unit: stats.logged.current === 1 ? ' day' : ' days', testID: 'logged-streak', icon: 'flame' as const,
    caption: stats.logged.current === 0 ? 'Log a meal to start' : stats.logged.longest > stats.logged.current ? 'Best ' + stats.logged.longest + ' days' : stats.logged.dates.has(today) ? 'Including today' : 'Through yesterday'},
   {label: 'On target', n: goalKeys.length ? String(stats.onTarget) : '\u2014', unit: goalKeys.length ? ' of 7 days' : '', testID: 'on-target', icon: 'target' as const,
    caption: goalKeys.length ? targetRule : 'Set a goal first'},
  ].map(item => <View key={item.label} testID={item.testID} style={s.stat}><View style={[d.row, {gap: 6}]}><AppIcon name={item.icon} size={15} color={c.secondary}/><Text style={[s.statLabel, {flex: 1}]}>{item.label}</Text></View><Text testID="streak-value" style={s.statValue}>{item.n}<Text style={s.statUnit}>{item.unit}</Text></Text><Text numberOfLines={1} style={s.statCaption}>{item.caption}</Text></View>)}</View>
  {/* Every nutrient's average for this period next to its goal, at a glance. Switching the chart is done with the chips above. */}
  <View style={[s.card, {paddingTop: 8, paddingBottom: 8}]}><SectionHead title="Daily average vs goal" />
  {chartable.map(key => { const avg = data.average(data.averaged, key), goal = goals[key];
   return <View key={key} testID={'average-' + key} style={s.detail}>
    <View style={s.detailRow}><Text style={[d.body, {flex: 1}]}>{metricLabels[key]}</Text><Text style={d.label}>{avg === null ? '—' : formatAmount(avg)}<Text style={d.small}>{'\u00a0' + metricUnit(key) + (goal ? ' of ' + formatAmount(goal) : '')}{key === 'fiber' && data.coverage === 'partial' ? ' · partial' : ''}</Text></Text></View>
    {avg !== null && goal > 0 && <View style={s.detailTrack}><View style={[s.detailFill, {width: Math.min(100, avg / goal * 100) + '%', backgroundColor: metricColors[key]}]} /></View>}
   </View>; })}
  </View>
 </View>;
}
const s = StyleSheet.create({
 chips: {flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 14}, chip: {minHeight: 34, paddingHorizontal: 12, borderRadius: 17, justifyContent: 'center', borderWidth: 1, borderColor: 'transparent'},
 chipOn: {backgroundColor: '#FFFFFF', borderColor: c.cardEdge}, chipText: {fontFamily: f.medium, fontSize: 13, lineHeight: 18, color: c.secondary}, chipTextOn: {fontFamily: f.semibold, color: c.ink},
 tip: {position: 'absolute', top: 38, right: 0, maxWidth: 260, paddingHorizontal: 14, paddingVertical: 12, borderRadius: 12, backgroundColor: c.ink, boxShadow: '0 6px 20px rgba(36,36,36,0.18)'}, tipText: {fontFamily: f.regular, fontSize: 13, lineHeight: 19, color: '#FFFFFF'},
 navigator: {flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 12, marginBottom: 14},
 info: {width: 44, height: 36, alignItems: 'flex-end', justifyContent: 'center'}, averageRow: {flexDirection: 'row', alignItems: 'center', gap: 12, flexWrap: 'wrap', marginTop: 2}, goalShare: {fontFamily: f.semibold, fontSize: 12, lineHeight: 16, color: c.ink},
 sharePill: {paddingHorizontal: 9, paddingVertical: 4, borderRadius: 10, backgroundColor: c.paper, borderWidth: 1, borderColor: c.cardEdge},
 eyebrow: {fontFamily: f.semibold, fontSize: 12, lineHeight: 16, letterSpacing: 0.8, textTransform: 'uppercase', color: c.secondary, ...(studioTheme ? studioCaps : {})}, dot: {width: 8, height: 8, borderRadius: 4},
 barValue: {fontFamily: f.semibold, fontSize: 12, lineHeight: 16, color: c.ink, marginBottom: 4, fontVariant: ['tabular-nums']}, axisOn: {fontFamily: f.semibold, color: c.ink},
 todayMark: {position: 'absolute', bottom: -34, width: 4, height: 4, borderRadius: 2, backgroundColor: c.ink},
 statLabel: {fontFamily: f.medium, fontSize: 13, lineHeight: 18, color: c.secondary, ...(studioTheme ? studioCaps : {})}, statUnit: {fontFamily: f.regular, fontSize: 13, color: c.secondary, ...(studioTheme ? {letterSpacing: 0} : {})}, statCaption: {fontFamily: f.regular, fontSize: 12, lineHeight: 16, color: c.secondary}, about: {marginTop: 10, padding: 12, borderRadius: 10, backgroundColor: c.paper}, legend: {flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4}, key: {width: 10, height: 10, borderRadius: 3, marginLeft: 4},
 periods: {flexDirection: 'row', gap: 4, marginBottom: 24}, period: {flex: 1, minHeight: 44, justifyContent: 'center', alignItems: 'center', borderRadius: 10, paddingHorizontal: 3}, periodText: {fontFamily: f.regular, fontSize: 12, lineHeight: 18, color: c.secondary, textAlign: 'center'},
 card: {padding: 18, ...card, borderRadius: 20, marginBottom: 16}, average: {fontFamily: f.semibold, fontSize: 44, lineHeight: 52, letterSpacing: -1.2, color: c.ink, fontVariant: ['tabular-nums'], ...(studioTheme ? studioDisplay : {})}, unit: {fontFamily: f.regular, fontSize: 18, color: c.secondary, ...(studioTheme ? {letterSpacing: 0} : {})},
 chart: {height: 196, marginTop: 20, paddingBottom: 34}, target: {position: 'absolute', left: 0, right: 0, borderTopWidth: 1, borderStyle: 'dashed', borderColor: '#929292'}, targetText: {position: 'absolute', right: 0, top: -20, fontFamily: f.regular, fontSize: 11, color: c.secondary, backgroundColor: c.subtle, paddingLeft: 4},
 bars: {flex: 1, flexDirection: 'row', gap: 2, alignItems: 'flex-end'}, column: {flex: 1, height: 150, alignItems: 'center', justifyContent: 'flex-end', minWidth: 0}, bar: {width: studioTheme ? 28 : 24, borderRadius: studioTheme ? 8 : 6}, missing: {fontFamily: f.regular, fontSize: 16, color: c.secondary}, axis: {position: 'absolute', bottom: -27, fontFamily: f.regular, fontSize: 12, color: c.secondary}, selection: {fontFamily: f.regular, fontSize: 13, lineHeight: 18, color: c.ink, textAlign: 'center', paddingTop: 6},
 empty: {alignItems: 'center', paddingTop: 32, paddingBottom: 12, gap: 16}, stats: {flexDirection: 'row', gap: 12, marginBottom: 24}, stat: {flex: 1, minWidth: 0, backgroundColor: look.tracked, padding: 14, borderRadius: 16, ...card}, statValue: {fontFamily: f.semibold, fontSize: 26, lineHeight: 34, marginTop: 6, marginBottom: 2, color: c.ink, fontVariant: ['tabular-nums'], ...(studioTheme ? {fontFamily: f.display, fontSize: 34, lineHeight: 40, letterSpacing: -1} : {})}, detail: {gap: 10, paddingVertical: 14}, detailRow: {flexDirection: 'row', justifyContent: 'space-between', gap: 12}, detailTrack: {height: 4, borderRadius: 3, backgroundColor: c.track, overflow: 'hidden'}, detailFill: {height: 4, borderRadius: 3},
});
