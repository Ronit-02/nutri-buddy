import React, { useRef, useState } from "react";
import { Image, Platform, StyleSheet, Text, View } from "react-native";
import * as ImagePicker from "expo-image-picker";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import { studioTheme, card, colors as c, fonts as f, metricColors } from "../theme";
import { caps as studioCaps, softTile, tileValue as studioTileValue, title as studioTitle } from "./studio/studioType";
import { metricLabels, metricUnit, metrics } from "../goals";
import { loggingStats, dateObject } from "../dates";
import { MotionPressable as Pressable } from "../components/Motion";
import { AppIcon } from "../components/AppIcon";
import { useDialogs } from "../components/DialogHost";
import { ReviewButton, ReviewField, u } from "../components/FoodReviewUI";
import { useTracker } from "../context/TrackerContext";
import { formatAmount } from "../format";
import type { Preferences } from "../storage/model";
import { SectionHead } from "../components/SectionHead";

/** Profile, the last tab: who you are, how your logging is going, your daily goals and a way into Settings. */
export function Profile() {
 const { meals, today, goals, preferences, setPreferences, openTargets } = useTracker();
 const { showDialog } = useDialogs();
 const stats = loggingStats(meals, today, goals, preferences);
 // Drafts and sample meals don't count as logged, matching the streak.
 const logged = meals.filter(meal => meal.nutritionStatus !== "pending" && meal.nutritionStatus !== "sample" && !meal.sampleImage && meal.localDate <= today);
 const since = logged.reduce<string | null>((first, meal) => !first || meal.localDate < first ? meal.localDate : first, null);
 const name = preferences.name?.trim() ?? "";
 const shownGoals = metrics.filter(key => preferences.nutrientModes[key] !== "hidden");
 const editName = () => showDialog({ title: name ? "Edit name" : "Add your name", content: <NameEditor preferences={preferences} onSave={setPreferences} /> });
 const editPhoto = () => showDialog({ title: "Profile photo", content: <PhotoEditor preferences={preferences} onSave={setPreferences} /> });
 const avatar = (size: number) => <Pressable accessibilityRole="button" accessibilityLabel={preferences.avatar ? "Change profile photo" : "Add profile photo"} onPress={editPhoto} style={[s.avatar, s.avatarRing, { width: size, height: size, borderRadius: size / 2 }]}>
  {preferences.avatar ? <Image source={{ uri: preferences.avatar }} style={{ width: size - 6, height: size - 6, borderRadius: size / 2 }} accessibilityIgnoresInvertColors /> : name ? <Text style={[s.initial, { fontSize: Math.round(size * 0.4), lineHeight: Math.round(size * 0.48) }]}>{name[0].toUpperCase()}</Text> : <AppIcon name="user" size={Math.round(size * 0.4)} color={c.ink} />}
  <View style={[s.avatarEdit, size < 70 && { width: 22, height: 22, borderRadius: 11, right: -4, bottom: -4 }]}><AppIcon name="camera" size={size < 70 ? 12 : 14} color={c.ink} /></View>
 </Pressable>;
 const nameLine = () => <Pressable accessibilityRole="button" accessibilityLabel={name ? "Edit name" : "Add your name"} onPress={editName} style={s.nameRow}>
  <Text accessibilityRole="header" numberOfLines={1} style={[s.name, !name && s.addName]}>{name || "Add your name"}</Text>
  <AppIcon name="edit" size={15} color={c.secondary} />
 </Pressable>;
 const sinceLine = <Text style={s.since}>{since ? "Logging since " + dateObject(since).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "Log a meal to start your history"}</Text>;
 const statCells = () => ([[stats.logged.current, "Day streak"], [stats.logged.dates.size, "Days logged"], [logged.length, "Meals logged"]] as const).map(([value, label], index) =>
  <View key={label} style={[s.stat, index > 0 && s.statLine]}><Text style={s.statValue}>{formatAmount(value)}</Text><Text style={s.statLabel}>{label}</Text></View>);

 return <View>
  {/* Cover (option 2, chosen on design-preview/profile-header): a peach band with the picture overlapping it, and name, date and stats in the same card. */}
  <View style={[s.card, { overflow: "hidden", marginTop: 4 }]}>
   <View style={s.cover} />
   <View style={s.coverBody}>{avatar(96)}{nameLine()}{sinceLine}</View>
   <View style={[s.stats, s.coverStats]}>{statCells()}</View>
  </View>

  <View style={[s.card, { marginTop: 14, paddingVertical: 6 }]}>
   <View style={{ paddingHorizontal: 16 }}><SectionHead title="Daily goals" onEdit={openTargets} editLabel="Edit daily goals" /></View>
   <View style={s.goals}>{shownGoals.map((key, index) => <View key={key} style={[s.goal, !studioTheme && index > 0 && s.goalLine]}>
    <View style={s.goalKey}><View style={[s.dot, { backgroundColor: metricColors[key] }]} /><Text style={s.goalLabel}>{metricLabels[key]}</Text></View>
    <Text style={s.goalValue}>{formatAmount(goals[key])}<Text style={s.goalUnit}>{" " + metricUnit(key)}</Text></Text>
   </View>)}</View>
  </View>

 </View>;
}

function NameEditor({ preferences, onSave }: { preferences: Preferences; onSave: (value: Preferences) => Promise<void> }) {
 const [value, setValue] = useState(preferences.name ?? ""), [saving, setSaving] = useState(false), [error, setError] = useState("");
 const started = useRef(false);
 const { closeDialog, setDismissBlocked } = useDialogs();
 const save = async () => {
  if (started.current) return;
  started.current = true; setSaving(true); setDismissBlocked(true); setError("");
  try { const { name: _old, ...rest } = preferences, trimmed = value.trim(); await onSave(trimmed ? { ...rest, name: trimmed } : rest); closeDialog(); }
  catch (failure) { setError(failure instanceof Error ? failure.message : "Your name couldn’t be saved. Please try again."); }
  finally { started.current = false; setSaving(false); setDismissBlocked(false); }
 };
 return <View style={{ gap: 16 }}>
  <ReviewField label="Name" value={value} onChange={setValue} placeholder="Your first name" maxLength={40} />
  <Text style={u.small}>Shown on your profile. It stays on this device.</Text>
  {Boolean(error) && <Text accessibilityRole="alert" style={u.error}>{error}</Text>}
  <View style={{ flexDirection: "row", gap: 10 }}>
   <View style={{ flex: 1 }}><ReviewButton title="Cancel" label="Cancel name editing" secondary disabled={saving} onPress={closeDialog} /></View>
   <View style={{ flex: 1 }}><ReviewButton title={saving ? "Saving…" : "Save"} label="Save name" disabled={saving} onPress={() => { void save(); }} /></View>
  </View>
 </View>;
}

/** Take, choose or remove the profile photo. It is cropped to a square and kept small (256 px) inside the saved settings. */
function PhotoEditor({ preferences, onSave }: { preferences: Preferences; onSave: (value: Preferences) => Promise<void> }) {
 const [busy, setBusy] = useState(false), [error, setError] = useState("");
 const { closeDialog, setDismissBlocked } = useDialogs();
 const store = async (avatar: string | undefined) => { const { avatar: _old, ...rest } = preferences; await onSave(avatar ? { ...rest, avatar } : rest); };
 const pick = async (source: "camera" | "library") => {
  if (busy) return;
  setError("");
  try {
   if (source === "camera" && Platform.OS !== "web") {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) { setError("Allow camera access to take a photo, or choose one instead."); return; }
   }
   const options: ImagePicker.ImagePickerOptions = { mediaTypes: ["images"], allowsEditing: Platform.OS !== "web", aspect: [1, 1], quality: 0.9, exif: false };
   const result = await (source === "camera" ? ImagePicker.launchCameraAsync({ ...options, cameraType: ImagePicker.CameraType.front }) : ImagePicker.launchImageLibraryAsync(options));
   if (result.canceled || !result.assets[0]?.uri) return;
   setBusy(true); setDismissBlocked(true);
   const asset = result.assets[0], side = Math.min(asset.width, asset.height);
   const context = ImageManipulator.manipulate(asset.uri);
   if (side > 0 && asset.width !== asset.height) context.crop({ originX: Math.round((asset.width - side) / 2), originY: Math.round((asset.height - side) / 2), width: side, height: side });
   context.resize({ width: 256, height: 256 });
   const saved = await (await context.renderAsync()).saveAsync({ format: SaveFormat.JPEG, compress: 0.8, base64: true });
   if (!saved.base64) throw new Error("This photo couldn’t be used. Try another one.");
   await store("data:image/jpeg;base64," + saved.base64);
   closeDialog();
  } catch (failure) { setError(failure instanceof Error && failure.message ? failure.message : "This photo couldn’t be used. Try another one."); }
  finally { setBusy(false); setDismissBlocked(false); }
 };
 const remove = async () => { if (busy) return; setBusy(true); try { await store(undefined); closeDialog(); } catch { setError("The photo couldn’t be removed. Please try again."); } finally { setBusy(false); } };
 return <View style={{ gap: 10 }}>
  <ReviewButton title="Take photo" disabled={busy} onPress={() => { void pick("camera"); }} icon={<AppIcon name="camera" size={18} />} />
  <ReviewButton title="Choose photo" secondary disabled={busy} onPress={() => { void pick("library"); }} icon={<AppIcon name="image" size={18} />} />
  {Boolean(preferences.avatar) && <ReviewButton title="Remove photo" secondary disabled={busy} onPress={() => { void remove(); }} icon={<AppIcon name="close" size={18} />} />}
  <Text style={u.small}>Shown on your profile. It stays on this device.</Text>
  {Boolean(error) && <Text accessibilityRole="alert" style={u.error}>{error}</Text>}
 </View>;
}

const surface = c.paper;
const s = StyleSheet.create({
 avatar: { backgroundColor: c.accentSoft, alignItems: "center", justifyContent: "center" },
 initial: { fontFamily: f.semibold, fontSize: 34, lineHeight: 40, color: c.ink },
 avatarEdit: { position: "absolute", right: -2, bottom: -2, width: 28, height: 28, borderRadius: 14, backgroundColor: c.paper, alignItems: "center", justifyContent: "center", boxShadow: "0 1px 3px rgba(36,36,36,0.16)" },
 nameRow: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 10, minHeight: 44, paddingHorizontal: 8 },
 avatarRing: { borderWidth: 3, borderColor: c.paper },
 cover: { height: 84, backgroundColor: c.accentSoft },
 coverBody: { alignItems: "center", marginTop: -48, paddingHorizontal: 16 },
 coverStats: { borderTopWidth: 1, borderTopColor: c.line, marginTop: 14, marginHorizontal: 16 },
 name: { fontFamily: f.semibold, fontSize: 22, lineHeight: 28, letterSpacing: -0.4, color: c.ink, maxWidth: 280, ...(studioTheme ? { ...studioTitle, fontSize: 28, lineHeight: 34 } : {}) },
 addName: { fontSize: 18, color: c.secondary },
 since: { fontFamily: f.regular, fontSize: 13, lineHeight: 18, color: c.secondary, marginTop: 4 },
 card: { borderRadius: 18, backgroundColor: surface, ...card },
 stats: { flexDirection: "row", paddingVertical: 16 },
 stat: { flex: 1, minWidth: 0, alignItems: "center", gap: 2 },
 statLine: { borderLeftWidth: 1, borderLeftColor: c.line },
 statValue: { fontFamily: f.semibold, fontSize: 24, lineHeight: 30, letterSpacing: -0.6, color: c.ink, fontVariant: ["tabular-nums"], ...(studioTheme ? { fontFamily: f.display, fontSize: 32, lineHeight: 38, letterSpacing: -1.2 } : {}) },
 statLabel: { fontFamily: f.regular, fontSize: 12, lineHeight: 16, color: c.secondary, ...(studioTheme ? { ...studioCaps, fontSize: 11 } : {}) },
 goals: { paddingHorizontal: 16, paddingBottom: 6, ...(studioTheme ? { flexDirection: "row", flexWrap: "wrap", gap: 8, paddingHorizontal: 12, paddingBottom: 12 } : {}) },
 goal: studioTheme ? { ...softTile, flexBasis: "45%", flexGrow: 1, alignItems: "flex-start", paddingHorizontal: 12, paddingVertical: 12 } : { flexDirection: "row", alignItems: "center", justifyContent: "space-between", minHeight: 48 },
 goalLine: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.line },
 goalKey: { flexDirection: "row", alignItems: "center", gap: 8 },
 dot: { width: 7, height: 7, borderRadius: 4 },
 goalLabel: { fontFamily: f.regular, fontSize: studioTheme ? 12 : 15, lineHeight: studioTheme ? 16 : 21, color: studioTheme ? c.secondary : c.ink, ...(studioTheme ? { ...studioCaps, fontSize: 11 } : {}) },
 goalValue: { fontFamily: f.semibold, fontSize: studioTheme ? 18 : 15, lineHeight: studioTheme ? 24 : 21, color: c.ink, fontVariant: ["tabular-nums"], ...(studioTheme ? studioTileValue : {}) },
 goalUnit: { fontFamily: f.regular, fontSize: 13, color: c.secondary },
});
