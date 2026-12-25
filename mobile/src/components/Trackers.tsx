import React, { useEffect, useRef, useState } from "react";
import { Platform, StyleSheet, Text, View } from "react-native";
import Svg, { Circle, Path } from "react-native-svg";
import { GlassWater, Moon, Scale } from "lucide-react-native";
import { studioTheme, card, colors as c, fonts as f } from "../theme";
import { caps as studioCaps } from "../screens/studio/studioType";
import { shiftDate } from "../dates";
import { formatAmount } from "../format";
import { defaultTrackers, extraTrackers, glassMl, latestWeight, trackerGoal, trackerSpecs, waterGoalGlasses, waterGoalMl, weightGoalTolerance, type ExtraTracker, type TrackerDay } from "../trackers";
import type { Preferences } from "../storage/model";
import { AppIcon } from "./AppIcon";
import { MotionPressable as Pressable, useAppReducedMotion } from "./Motion";
import { Toggle, d } from "./DesignSystem";
import { useDialogs } from "./DialogHost";
import { ReviewButton, ReviewField, u } from "./FoodReviewUI";

// Home's trackers: a card per tracker, no section heading. Each row: icon, name and a short note on the left, one value pill on the
// right that is also its control, and a 24 px strip below. Water: − value + and ten 200 ml segments. Weight and sleep:
// the pill logs or edits today's value; the strip shows the week against a dotted goal line (goals editable when logging).

type Id = "water" | ExtraTracker;
const icons = { water: GlassWater, weight: Scale, sleep: Moon };
const tones: Record<Id, string> = { water: c.water, weight: "#7A5A48", sleep: "#5D6BB0" };
const amount = (value: number, digits: number) => value.toLocaleString("en-GB", { maximumFractionDigits: digits });
const slop = { top: 8, bottom: 8, left: 4, right: 4 };
// Drawings are decoration (the row has its own label): hidden from assistive tech, with the prop each platform understands.
const svgHidden = Platform.OS === "web" ? { "aria-hidden": true } : { accessibilityElementsHidden: true, importantForAccessibility: "no-hide-descendants" as const };

type Props = { water: number; showWater: boolean; changeWater: (amount: number) => void; byDate: Record<string, TrackerDay>; today: string;
  preferences: Preferences; setTracker: (id: ExtraTracker, value: number | null) => Promise<void>; setPreferences: (preferences: Preferences) => Promise<void>; notify: (message: string) => void };

export function TrackersSection({ water, showWater, changeWater, byDate, today, preferences, setTracker, setPreferences, notify }: Props) {
  const { showDialog } = useDialogs();
  const enabled = preferences.trackers ?? defaultTrackers;
  const log = (id: ExtraTracker, current: number | null) => showDialog({
    title: id === "weight" ? "Log weight" : "Log sleep", description: id === "weight" ? "Your weight today and your goal, in kilograms." : "Hours slept last night, and your goal.",
    content: <ValueEditor id={id} initial={current} goal={trackerGoal(preferences.trackerGoals, id)}
      onSave={value => setTracker(id, value).catch(error => { notify(trackerSpecs[id].label + " couldn’t be saved. Please try again."); throw error; })}
      onSaveGoal={goal => setPreferences({ ...preferences, trackerGoals: { ...preferences.trackerGoals, [id]: goal } })} />,
  });
  const edit = useEditTrackers(preferences, setPreferences);
  const week = Array.from({ length: 7 }, (_, i) => shiftDate(today, i - 6));
  const rows: React.ReactNode[] = [];
  if (showWater) rows.push(<WaterRow key="water" glasses={water} changeWater={changeWater} />);
  for (const id of extraTrackers.filter(key => enabled.includes(key))) rows.push(<GoalRow key={id} id={id} byDate={byDate} today={today} week={week} goal={trackerGoal(preferences.trackerGoals, id)} onLog={log} />);

  // One card per tracker and no heading, like the nutrient cards above (chosen 25 Dec over one card with a heading).
  if (rows.length) return <View testID="trackers" style={{ marginTop: 2 }}>{rows.map((row, index) => <View key={index} style={[s.card, { marginTop: 12 }]}>{row}</View>)}</View>;
  return <View testID="trackers" style={[s.card, { marginTop: 14, paddingTop: 4 }]}>
    <Pressable accessibilityRole="button" accessibilityLabel="Choose trackers" onPress={edit} style={s.empty}><Text style={d.label}>Count water, weight and sleep</Text><Text style={d.small}>Choose trackers to show here.</Text></Pressable>
  </View>;
}

/**
 * Water (chosen 2026-12-25): ten 200 ml glasses toward 2 L, changed one at a time with the − value + stepper.
 * Progress is ten rounded segments, the same shape language as the main-goal arc and the nutrient bars;
 * each segment fills as its glass is added.
 */
function WaterRow({ glasses, changeWater }: { glasses: number; changeWater: (amount: number) => void }) {
  const tone = tones.water, total = waterGoalGlasses, met = glasses >= total, left = total - glasses;
  const note = met ? "Goal reached · " + glasses + " of " + total + " glasses" : glasses === 0 ? "0 of " + total + " glasses" : left + (left === 1 ? " more glass" : " more glasses") + " to go";
  const label = formatAmount(glasses * glassMl) + " ml logged toward a " + formatAmount(waterGoalMl) + " ml water goal" + (glasses > total ? ", " + formatAmount((glasses - total) * glassMl) + " ml above goal" : "");
  const stepper = <View style={s.stepper}>
    <Pressable accessibilityRole="button" accessibilityLabel="Remove a glass of water" accessibilityState={{ disabled: glasses === 0 }} disabled={glasses === 0} onPress={() => changeWater(-1)} hitSlop={slop} style={s.stepButton}><AppIcon name="minus" size={12} color={glasses ? c.ink : "#C4C4BF"} /></Pressable>
    <Text style={s.stepValue}>{amount(glasses * glassMl / 1000, 2)}<Text style={s.unit}> L</Text></Text>
    <Pressable accessibilityRole="button" accessibilityLabel="Add a glass of water" onPress={() => changeWater(1)} hitSlop={slop} style={s.stepButton}><AppIcon name="plus" size={12} color={c.ink} /></Pressable>
  </View>;
  return <View testID="water-card" style={s.row}>
    <Head id="water" note={note} met={met} value={stepper} />
    <View style={s.segments} testID="water-progress" accessible accessibilityRole="progressbar" accessibilityLabel={label} accessibilityValue={{ min: 0, max: total, now: Math.min(total, glasses), text: glasses + " glasses logged" }}>
      {Array.from({ length: total }, (_, i) => <Segment key={i} full={i < glasses} tone={tone} />)}
    </View>
  </View>;
}

/** 0 or 1, eased over a few hundred ms when it changes (only the segment that changed animates); instant with reduced motion. */
function useLevel(full: boolean) {
  const reduced = useAppReducedMotion(), [level, setLevel] = useState(full ? 1 : 0), shown = useRef(level);
  useEffect(() => {
    const target = full ? 1 : 0, from = shown.current;
    if (reduced || from === target) { shown.current = target; setLevel(target); return; }
    const duration = full ? 420 : 260, start = Date.now();
    let frame = 0;
    const step = () => {
      const t = Math.min(1, (Date.now() - start) / duration), eased = 1 - Math.pow(1 - t, 3);
      shown.current = from + (target - from) * eased; setLevel(shown.current);
      if (t < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [full, reduced]);
  return level;
}

/** One glass: a rounded segment that fills from the left. */
function Segment({ full, tone }: { full: boolean; tone: string }) {
  const level = useLevel(full);
  return <View style={s.segment}><View style={{ width: level * 100 + "%", height: "100%", borderRadius: 4, backgroundColor: tone }} /></View>;
}

/**
 * Weight and sleep: the value pill logs or edits today's value; below, the week against a dotted goal line.
 * Weight is on goal within half a kilo; sleep when it reaches the goal.
 */
function GoalRow({ id, byDate, today, week, goal, onLog }: { id: ExtraTracker; byDate: Record<string, TrackerDay>; today: string; week: string[]; goal: number; onLog: (id: ExtraTracker, current: number | null) => void }) {
  const spec = trackerSpecs[id], entry = byDate[today] ?? {};
  const value = id === "weight" ? entry.weight ?? latestWeight(byDate, today)?.value ?? null : entry.sleep ?? null;
  const gap = value === null ? 0 : Math.round((value - goal) * 10) / 10;
  const met = value !== null && (id === "weight" ? Math.abs(gap) <= weightGoalTolerance : value >= goal);
  const goalText = amount(goal, spec.digits) + " " + spec.unit;
  const note = value === null ? (id === "weight" ? "Goal " + goalText + " · log your weight" : "Goal " + goalText + " · log last night")
    : id === "weight" ? (met ? "At your goal of " + goalText : amount(Math.abs(gap), 1) + " kg " + (gap > 0 ? "above" : "below") + " goal")
    : met ? "Goal reached" : amount(-gap, 1) + " h short of " + goalText;
  const chip = value === null ? "Log" : id === "weight" && entry.weight === undefined ? "Update" : "Edit";
  const a11y = chip + " " + spec.label.toLowerCase();
  return <View testID={id + "-card"} style={s.row}>
    <Head id={id} note={note} met={met} value={value === null
      ? <Pressable accessibilityRole="button" accessibilityLabel={a11y} onPress={() => onLog(id, value)} hitSlop={slop} style={s.valuePill}><AppIcon name="plus" size={12} color={c.ink} /><Text style={s.pillText}>Log</Text></Pressable>
      : <Pressable accessibilityRole="button" accessibilityLabel={a11y} onPress={() => onLog(id, value)} hitSlop={slop} style={s.valuePill}><Text style={s.pillText}>{amount(value, spec.digits)}<Text style={s.unit}>{" " + spec.unit}</Text></Text><AppIcon name="edit" size={12} color={c.secondary} /></Pressable>} />
    <GoalStrip values={week.map(day => byDate[day]?.[id] ?? null)} goal={goal} label={goalText + " goal"} tone={tones[id]} step={id === "weight" ? 1 : 1.5} />
  </View>;
}

function Head({ id, note, met, value }: { id: Id; note: string; met: boolean; value: React.ReactNode }) {
  const Icon = icons[id], tone = tones[id], label = id === "water" ? "Water" : trackerSpecs[id].label;
  return <View style={s.top}>
    <View style={[s.icon, { backgroundColor: tone + "18" }]}><Icon size={18} color={tone} strokeWidth={1.9} />{met && <View style={s.metBadge}><AppIcon name="check" size={9} color={c.paper} /></View>}</View>
    <View style={{ flex: 1, minWidth: 0 }}><Text style={s.name}>{label}</Text><Text style={[s.note, met && s.noteMet]} numberOfLines={1} accessibilityLiveRegion="polite">{note}</Text></View>
    {value}
  </View>;
}

/**
 * The last seven days against the goal: a dotted line at the goal with its label at the right, each logged day a dot
 * above or below it, joined into a line once there are two. The scale always includes the goal, with a little room
 * either side (`step`), so a day close to the goal sits close to the line.
 */
function GoalStrip({ values, goal, label, tone, step }: { values: (number | null)[]; goal: number; label: string; tone: string; step: number }) {
  const [width, setWidth] = useState(0), h = 24, labelWidth = 70;
  const logged = values.map((v, i) => [i, v] as const).filter((p): p is readonly [number, number] => p[1] !== null);
  const list = [goal, ...logged.map(p => p[1])], lo = Math.min(...list) - step, hi = Math.max(...list) + step;
  const plot = Math.max(0, width - labelWidth), x = (i: number) => 4 + i / 6 * (plot - 12), y = (v: number) => h - 3 - (v - lo) / (hi - lo) * (h - 6);
  const goalY = y(goal);
  return <View onLayout={event => setWidth(event.nativeEvent.layout.width)} style={s.strip}>
    {width > 0 && <>
      <Svg width={width} height={h} style={StyleSheet.absoluteFill} {...svgHidden}>
        <Path d={"M4 " + goalY + " H" + (plot - 4)} stroke="#C9C9C4" strokeWidth={2} strokeDasharray="0.1 5" strokeLinecap="round" />
        {logged.length > 1 && <Path d={"M" + logged.map(([i, v]) => x(i) + " " + y(v)).join(" L")} stroke={tone} strokeWidth={2} fill="none" strokeLinecap="round" strokeLinejoin="round" />}
        {logged.map(([i, v], k) => <Circle key={i} cx={x(i)} cy={y(v)} r={k === logged.length - 1 ? 3.6 : 2.4} fill={tone} />)}
      </Svg>
      <Text numberOfLines={1} style={[s.goalLabel, { top: Math.max(0, Math.min(h - 16, goalY - 8)), width: labelWidth - 4 }]}>{label}</Text>
    </>}
  </View>;
}

/** Typed entry for weight and sleep, with the goal underneath. Either can be saved on its own. */
function ValueEditor({ id, initial, goal, onSave, onSaveGoal }: { id: ExtraTracker; initial: number | null; goal: number; onSave: (value: number | null) => Promise<void>; onSaveGoal: (goal: number) => Promise<void> }) {
  const spec = trackerSpecs[id];
  const [text, setText] = useState(initial === null ? "" : String(initial)), [goalText, setGoalText] = useState(String(goal));
  const [error, setError] = useState(""), [saving, setSaving] = useState(false);
  const started = useRef(false), { closeDialog, setDismissBlocked } = useDialogs();
  const parse = (raw: string) => Number(raw.replace(",", "."));
  const valid = (v: number) => Number.isFinite(v) && v > 0 && v >= spec.min && v <= spec.max;
  const goalValue = parse(goalText), goalChanged = goalText.trim() !== "" && goalValue !== goal;
  const save = async (clear = false) => {
    if (started.current) return;
    const value = clear || !text.trim() ? null : parse(text);
    if (value !== null && !valid(value)) { setError("Enter " + spec.label.toLowerCase() + " from " + spec.min + " to " + spec.max + " " + spec.unit + "."); return; }
    if (goalChanged && !valid(goalValue)) { setError("Enter a goal from " + spec.min + " to " + spec.max + " " + spec.unit + "."); return; }
    started.current = true; setSaving(true); setDismissBlocked(true); setError("");
    try {
      if (clear || value !== null) await onSave(value);
      if (goalChanged) await onSaveGoal(Math.round(goalValue / spec.step) * spec.step);
      closeDialog();
    } catch { setError("This couldn’t be saved. Please try again."); }
    finally { started.current = false; setSaving(false); setDismissBlocked(false); }
  };
  return <View style={{ gap: 14 }}>
    <ReviewField label={id === "weight" ? "Weight today" : "Last night"} accessibilityLabel={spec.label} value={text} onChange={setText} numeric unit={spec.unit} placeholder={id === "weight" ? "e.g. 72.4" : "e.g. 7.5"} maxLength={5} disabled={saving} />
    <ReviewField label="Goal" accessibilityLabel={spec.label + " goal"} value={goalText} onChange={setGoalText} numeric unit={spec.unit} maxLength={5} disabled={saving} />
    {Boolean(error) && <Text accessibilityRole="alert" style={u.error}>{error}</Text>}
    <View style={{ flexDirection: "row", gap: 10 }}>
      <View style={{ flex: 1 }}><ReviewButton title={initial === null ? "Cancel" : "Clear today"} label={initial === null ? "Cancel" : "Clear today’s " + spec.label.toLowerCase()} secondary disabled={saving} onPress={() => { if (initial === null) closeDialog(); else void save(true); }} /></View>
      <View style={{ flex: 1 }}><ReviewButton title={saving ? "Saving…" : "Save"} label={"Save " + spec.label.toLowerCase()} disabled={saving || (!text.trim() && !goalChanged)} onPress={() => { void save(); }} /></View>
    </View>
  </View>;
}

/** Edit: which trackers appear on Home. Water is the same switch as in Goals & Home. */
/** Opens the dialog that chooses which trackers Home shows. */
export function useEditTrackers(preferences: Preferences, setPreferences: (value: Preferences) => Promise<void>) {
  const { showDialog } = useDialogs();
  return () => showDialog({ title: "Trackers", description: "Choose what to count on Home.", content: <TrackerPicker preferences={preferences} onSave={setPreferences} /> });
}

function TrackerPicker({ preferences, onSave }: { preferences: Preferences; onSave: (value: Preferences) => Promise<void> }) {
  const [water, setWater] = useState(preferences.overview.hydration), [chosen, setChosen] = useState<ExtraTracker[]>(preferences.trackers ?? defaultTrackers);
  const [saving, setSaving] = useState(false), [error, setError] = useState("");
  const { closeDialog, setDismissBlocked } = useDialogs();
  const rows: [Id, string, string][] = [["water", "Water", "Glasses of " + glassMl + " ml toward 2 L"],
    ["weight", "Weight", "Goal " + amount(trackerGoal(preferences.trackerGoals, "weight"), 1) + " kg · change it when logging"],
    ["sleep", "Sleep", "Goal " + amount(trackerGoal(preferences.trackerGoals, "sleep"), 1) + " h a night · change it when logging"]];
  const save = async () => {
    setSaving(true); setDismissBlocked(true); setError("");
    try { await onSave({ ...preferences, overview: { ...preferences.overview, hydration: water }, trackers: chosen }); closeDialog(); }
    catch { setError("Your trackers couldn’t be saved. Please try again."); }
    finally { setSaving(false); setDismissBlocked(false); }
  };
  return <View style={{ gap: 6 }}>
    {rows.map(([id, label, hint]) => { const Icon = icons[id], on = id === "water" ? water : chosen.includes(id); return <View key={id} style={s.pickRow}>
      <View style={[s.icon, { backgroundColor: tones[id] + "18" }]}><Icon size={18} color={tones[id]} strokeWidth={1.9} /></View>
      <View style={{ flex: 1, minWidth: 0 }}><Text style={d.label}>{label}</Text><Text style={d.small}>{hint}</Text></View>
      <Toggle label={"Show " + label.toLowerCase()} value={on} disabled={saving} onChange={value => id === "water" ? setWater(value) : setChosen(previous => extraTrackers.filter(key => key === id ? value : previous.includes(key)))} />
    </View>; })}
    {Boolean(error) && <Text accessibilityRole="alert" style={u.error}>{error}</Text>}
    <View style={{ flexDirection: "row", gap: 10, marginTop: 10 }}>
      <View style={{ flex: 1 }}><ReviewButton title="Cancel" label="Cancel tracker editing" secondary disabled={saving} onPress={closeDialog} /></View>
      <View style={{ flex: 1 }}><ReviewButton title={saving ? "Saving…" : "Save"} label="Save trackers" disabled={saving} onPress={() => { void save(); }} /></View>
    </View>
  </View>;
}

const s = StyleSheet.create({
  card: { ...card, backgroundColor: c.paper, borderRadius: studioTheme ? 22 : 20, paddingHorizontal: 16 },
  // Every row: heading, then a 24 px strip for its progress or week, the same height and gap for all three.
  row: { paddingVertical: 14, gap: 10 },
  strip: { height: 24, justifyContent: "center" },
  goalLabel: { position: "absolute", right: 0, textAlign: "right", fontFamily: f.medium, fontSize: 11, lineHeight: 16, color: c.secondary },
  top: { flexDirection: "row", alignItems: "center", gap: 12 },
  icon: { width: 38, height: 38, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  metBadge: { position: "absolute", right: -4, bottom: -4, width: 16, height: 16, borderRadius: 8, backgroundColor: c.positive, borderWidth: 2, borderColor: c.paper, alignItems: "center", justifyContent: "center" },
  name: { fontFamily: f.semibold, fontSize: 15, lineHeight: 20, color: c.ink, ...(studioTheme ? { ...studioCaps, color: c.ink, fontFamily: f.semibold } : {}) },
  note: { fontFamily: f.regular, fontSize: 12, lineHeight: 16, color: c.secondary },
  noteMet: { color: c.positive, fontFamily: f.medium },
  unit: { fontFamily: f.regular, fontSize: 12, color: c.secondary },
  segments: { flexDirection: "row", alignItems: "center", gap: 4, height: 24 },
  valuePill: { flexDirection: "row", alignItems: "center", gap: 5, height: 30, paddingHorizontal: 12, borderRadius: 15, backgroundColor: c.subtle },
  pillText: { fontFamily: f.semibold, fontSize: 14, lineHeight: 18, color: c.ink, fontVariant: ["tabular-nums"], ...(studioTheme ? { fontFamily: f.display, fontSize: 15 } : {}) },
  segment: { flex: 1, height: 8, borderRadius: 4, backgroundColor: c.track, overflow: "hidden" },
  stepper: { flexDirection: "row", alignItems: "center", gap: 2, padding: 2, height: 30, borderRadius: 15, backgroundColor: c.subtle },
  stepButton: { width: 26, height: 26, borderRadius: 13, alignItems: "center", justifyContent: "center", backgroundColor: c.paper },
  stepValue: { minWidth: 46, textAlign: "center", fontFamily: f.semibold, fontSize: 14, lineHeight: 18, color: c.ink, fontVariant: ["tabular-nums"], ...(studioTheme ? { fontFamily: f.display, fontSize: 15 } : {}) },
  empty: { padding: 18, gap: 4 },
  pickRow: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 60 },
});
